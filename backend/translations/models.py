from django.db import models


class TranslationCache(models.Model):
    """Persistent PostgreSQL cache for Sarvam AI translations (avoids duplicate paid calls)."""

    class ResourceType(models.TextChoices):
        GENERAL = 'GENERAL', 'General Text'
        PRODUCT = 'PRODUCT', 'Product Listing'
        NEGOTIATION_MESSAGE = 'NEGOTIATION_MESSAGE', 'Negotiation Message'
        ORDER_NOTE = 'ORDER_NOTE', 'Order Note / Reason'

    source_text_hash = models.CharField(max_length=64)
    source_language = models.CharField(max_length=12)
    target_language = models.CharField(max_length=12)
    translated_text = models.TextField()
    model_id = models.CharField(max_length=40, default='sarvam-translate:v1')
    mode = models.CharField(max_length=20, default='formal')

    # Scopes private resource translations so unauthorized users never collide/share
    resource_type = models.CharField(
        max_length=30,
        choices=ResourceType.choices,
        default=ResourceType.GENERAL,
    )
    resource_id = models.BigIntegerField(default=0)
    field_name = models.CharField(max_length=40, blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'translations_cache'
        verbose_name = 'Translation Cache Entry'
        verbose_name_plural = 'Translation Cache Entries'
        indexes = [
            models.Index(fields=['resource_type', 'resource_id', 'target_language'], name='tr_cache_res_tgt_idx'),
            models.Index(fields=['target_language', 'source_text_hash'], name='tr_cache_tgt_hash_idx'),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=[
                    'source_text_hash',
                    'source_language',
                    'target_language',
                    'model_id',
                    'mode',
                    'resource_type',
                    'resource_id',
                ],
                name='uniq_translation_cache_entry',
            ),
        ]

    def __str__(self):
        return f'{self.source_language}->{self.target_language} [{self.resource_type}:{self.resource_id}]'


class TranslationUsageMetric(models.Model):
    """Non-sensitive daily aggregate metrics (zero private text or API secrets stored)."""

    date = models.DateField()
    target_language = models.CharField(max_length=12)
    cache_hits = models.PositiveIntegerField(default=0)
    api_calls = models.PositiveIntegerField(default=0)
    api_errors = models.PositiveIntegerField(default=0)
    characters_translated = models.PositiveBigIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'translations_usage_metric'
        verbose_name = 'Translation Usage Metric'
        verbose_name_plural = 'Translation Usage Metrics'
        constraints = [
            models.UniqueConstraint(
                fields=['date', 'target_language'],
                name='uniq_tr_usage_date_lang',
            ),
        ]

    def __str__(self):
        return f'{self.date} {self.target_language}: hits={self.cache_hits} calls={self.api_calls}'
