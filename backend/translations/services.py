import hashlib
import json
import time
import urllib.error
import urllib.request

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .constants import normalize_to_sarvam_code
from .models import TranslationCache, TranslationUsageMetric

SARVAM_TRANSLATE_URL = 'https://api.sarvam.ai/translate'
DEFAULT_MAX_CHUNK_CHARS = 1800
MAX_RETRIES = 2


class TranslationError(Exception):
    """Base error safe to expose to API clients (never contains API keys)."""

    status_code = 502

    def __init__(self, message, status_code=None):
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code


class TranslationConfigError(TranslationError):
    status_code = 503


class TranslationQuotaError(TranslationError):
    status_code = 503


class TranslationRateLimitError(TranslationError):
    status_code = 429


class TranslationTimeoutError(TranslationError):
    status_code = 504


def _hash_text(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()


def _record_metric(target_language, *, cache_hit=0, api_call=0, api_error=0, chars=0):
    today = timezone.now().date()
    try:
        metric, _ = TranslationUsageMetric.objects.get_or_create(
            date=today,
            target_language=target_language,
        )
        TranslationUsageMetric.objects.filter(pk=metric.pk).update(
            cache_hits=F('cache_hits') + cache_hit,
            api_calls=F('api_calls') + api_call,
            api_errors=F('api_errors') + api_error,
            characters_translated=F('characters_translated') + chars,
        )
    except Exception:
        # Metrics must never break user translation requests
        pass


def chunk_text(text, max_chars=DEFAULT_MAX_CHUNK_CHARS):
    """Split long text cleanly on paragraph/sentence/word boundaries without truncation."""
    if len(text) <= max_chars:
        return [text]

    chunks = []
    remaining = text
    while len(remaining) > max_chars:
        window = remaining[:max_chars]
        split_at = -1
        for sep in ('\n\n', '\n', '. ', '। ', ' ', ''):
            if sep:
                idx = window.rfind(sep)
                if idx > max_chars // 3:
                    split_at = idx + len(sep)
                    break
        if split_at <= 0:
            split_at = max_chars
        chunks.append(remaining[:split_at].strip())
        remaining = remaining[split_at:].strip()
    if remaining:
        chunks.append(remaining)
    return [c for c in chunks if c]


def _call_sarvam_single(chunk, source_lang, target_lang):
    api_key = getattr(settings, 'SARVAM_API_KEY', '').strip()
    if not api_key:
        raise TranslationConfigError(
            'Translation service is not configured on the server.',
            status_code=503,
        )

    model = getattr(settings, 'SARVAM_TRANSLATE_MODEL', 'sarvam-translate:v1')
    mode = getattr(settings, 'SARVAM_TRANSLATE_MODE', 'formal')
    timeout = float(getattr(settings, 'SARVAM_TRANSLATE_TIMEOUT', 15))

    payload = {
        'input': chunk,
        'source_language_code': source_lang,
        'target_language_code': target_lang,
        'model': model,
        'mode': mode,
    }
    body = json.dumps(payload).encode('utf-8')
    headers = {
        'api-subscription-key': api_key,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }

    last_error = None
    for attempt in range(MAX_RETRIES + 1):
        req = urllib.request.Request(SARVAM_TRANSLATE_URL, data=body, headers=headers, method='POST')
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode('utf-8')
                data = json.loads(raw)
                translated = data.get('translated_text')
                if not isinstance(translated, str) or not translated.strip():
                    raise TranslationError('Translation provider returned an invalid response.', status_code=502)
                return translated
        except urllib.error.HTTPError as exc:
            status = exc.code
            if status in (401, 403):
                raise TranslationConfigError(
                    'Translation provider authentication failed.',
                    status_code=502,
                )
            if status == 402:
                raise TranslationQuotaError(
                    'Translation provider credits are unavailable right now. Original content is shown instead.',
                    status_code=503,
                )
            if status == 429:
                last_error = TranslationRateLimitError(
                    'Translation rate limit reached. Please try again shortly.',
                    status_code=429,
                )
                if attempt < MAX_RETRIES:
                    time.sleep(0.4 * (2 ** attempt))
                    continue
                raise last_error
            if 500 <= status < 600:
                last_error = TranslationError(
                    'Translation provider is temporarily unavailable.',
                    status_code=502,
                )
                if attempt < MAX_RETRIES:
                    time.sleep(0.4 * (2 ** attempt))
                    continue
                raise last_error
            raise TranslationError(
                'Translation request was rejected by the provider.',
                status_code=502,
            )
        except TimeoutError:
            last_error = TranslationTimeoutError(
                'Translation request timed out. Please try again.',
                status_code=504,
            )
            if attempt < MAX_RETRIES:
                time.sleep(0.4 * (2 ** attempt))
                continue
            raise last_error
        except urllib.error.URLError as exc:
            if 'timed out' in str(exc.reason).lower():
                last_error = TranslationTimeoutError(
                    'Translation request timed out. Please try again.',
                    status_code=504,
                )
            else:
                last_error = TranslationError(
                    'Unable to reach translation provider right now.',
                    status_code=502,
                )
            if attempt < MAX_RETRIES:
                time.sleep(0.4 * (2 ** attempt))
                continue
            raise last_error
        except json.JSONDecodeError:
            raise TranslationError('Translation provider returned malformed JSON.', status_code=502)

    raise last_error or TranslationError('Translation failed.', status_code=502)


def translate_text(
    text,
    source_language,
    target_language,
    *,
    resource_type=TranslationCache.ResourceType.GENERAL,
    resource_id=0,
    field_name='',
):
    """
    Translate text using PostgreSQL cache first, then Sarvam AI (sarvam-translate:v1).
    Returns dict: {translated_text, source_language, target_language, cached, skipped, model_id, mode}.
    """
    if text is None:
        text = ''
    cleaned = str(text).strip()

    src = normalize_to_sarvam_code(source_language)
    tgt = normalize_to_sarvam_code(target_language)
    if not src or not tgt:
        raise TranslationError('Unsupported source or target language code.', status_code=400)

    model_id = getattr(settings, 'SARVAM_TRANSLATE_MODEL', 'sarvam-translate:v1')
    mode = getattr(settings, 'SARVAM_TRANSLATE_MODE', 'formal')

    if not cleaned or src == tgt:
        return {
            'translated_text': cleaned,
            'source_language': src,
            'target_language': tgt,
            'cached': False,
            'skipped': True,
            'model_id': model_id,
            'mode': mode,
        }

    text_hash = _hash_text(cleaned)
    cached_row = TranslationCache.objects.filter(
        source_text_hash=text_hash,
        source_language=src,
        target_language=tgt,
        model_id=model_id,
        mode=mode,
        resource_type=resource_type,
        resource_id=resource_id,
    ).first()
    if cached_row:
        _record_metric(tgt, cache_hit=1)
        return {
            'translated_text': cached_row.translated_text,
            'source_language': src,
            'target_language': tgt,
            'cached': True,
            'skipped': False,
            'model_id': model_id,
            'mode': mode,
        }

    chunks = chunk_text(cleaned, DEFAULT_MAX_CHUNK_CHARS)
    translated_parts = []
    try:
        for ch in chunks:
            translated_parts.append(_call_sarvam_single(ch, src, tgt))
    except TranslationError:
        _record_metric(tgt, api_error=1)
        raise

    combined = ' '.join(part.strip() for part in translated_parts if part.strip())
    _record_metric(tgt, api_call=len(chunks), chars=len(cleaned))

    try:
        with transaction.atomic():
            TranslationCache.objects.create(
                source_text_hash=text_hash,
                source_language=src,
                target_language=tgt,
                translated_text=combined,
                model_id=model_id,
                mode=mode,
                resource_type=resource_type,
                resource_id=resource_id,
                field_name=field_name,
            )
    except IntegrityError:
        # Concurrent request populated cache first — return the cached row safely
        existing = TranslationCache.objects.filter(
            source_text_hash=text_hash,
            source_language=src,
            target_language=tgt,
            model_id=model_id,
            mode=mode,
            resource_type=resource_type,
            resource_id=resource_id,
        ).first()
        if existing:
            combined = existing.translated_text

    return {
        'translated_text': combined,
        'source_language': src,
        'target_language': tgt,
        'cached': False,
        'skipped': False,
        'model_id': model_id,
        'mode': mode,
    }


def invalidate_product_translations(product_id):
    """Remove outdated cached translations whenever a product's translatable fields change."""
    TranslationCache.objects.filter(
        resource_type=TranslationCache.ResourceType.PRODUCT,
        resource_id=product_id,
    ).delete()
