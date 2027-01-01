"""Canonical language registry for English + all 22 scheduled Indian languages."""

SUPPORTED_LANGUAGES = [
    {'code': 'en-IN', 'short_code': 'en', 'name': 'English', 'native_name': 'English', 'rtl': False},
    {'code': 'te-IN', 'short_code': 'te', 'name': 'Telugu', 'native_name': 'తెలుగు', 'rtl': False},
    {'code': 'hi-IN', 'short_code': 'hi', 'name': 'Hindi', 'native_name': 'हिन्दी', 'rtl': False},
    {'code': 'ta-IN', 'short_code': 'ta', 'name': 'Tamil', 'native_name': 'தமிழ்', 'rtl': False},
    {'code': 'kn-IN', 'short_code': 'kn', 'name': 'Kannada', 'native_name': 'ಕನ್ನಡ', 'rtl': False},
    {'code': 'ml-IN', 'short_code': 'ml', 'name': 'Malayalam', 'native_name': 'മലയാളം', 'rtl': False},
    {'code': 'bn-IN', 'short_code': 'bn', 'name': 'Bengali', 'native_name': 'বাংলা', 'rtl': False},
    {'code': 'gu-IN', 'short_code': 'gu', 'name': 'Gujarati', 'native_name': 'ગુજરાતી', 'rtl': False},
    {'code': 'mr-IN', 'short_code': 'mr', 'name': 'Marathi', 'native_name': 'मराठी', 'rtl': False},
    {'code': 'pa-IN', 'short_code': 'pa', 'name': 'Punjabi', 'native_name': 'ਪੰਜਾਬੀ', 'rtl': False},
    {'code': 'od-IN', 'short_code': 'or', 'name': 'Odia', 'native_name': 'ଓଡ଼ିଆ', 'rtl': False},
    {'code': 'as-IN', 'short_code': 'as', 'name': 'Assamese', 'native_name': 'অসমীয়া', 'rtl': False},
    {'code': 'ur-IN', 'short_code': 'ur', 'name': 'Urdu', 'native_name': 'اردو', 'rtl': True},
    {'code': 'sa-IN', 'short_code': 'sa', 'name': 'Sanskrit', 'native_name': 'संस्कृतम्', 'rtl': False},
    {'code': 'ne-IN', 'short_code': 'ne', 'name': 'Nepali', 'native_name': 'नेपाली', 'rtl': False},
    {'code': 'kok-IN', 'short_code': 'kok', 'name': 'Konkani', 'native_name': 'कोंकणी', 'rtl': False},
    {'code': 'ks-IN', 'short_code': 'ks', 'name': 'Kashmiri', 'native_name': 'کٲشُر', 'rtl': True},
    {'code': 'sd-IN', 'short_code': 'sd', 'name': 'Sindhi', 'native_name': 'سنڌي', 'rtl': True},
    {'code': 'mai-IN', 'short_code': 'mai', 'name': 'Maithili', 'native_name': 'मैथिली', 'rtl': False},
    {'code': 'sat-IN', 'short_code': 'sat', 'name': 'Santali', 'native_name': 'ᱥᱟᱱᱛᱟᱲᱤ', 'rtl': False},
    {'code': 'mni-IN', 'short_code': 'mni', 'name': 'Manipuri', 'native_name': 'মৈতৈলোন্', 'rtl': False},
    {'code': 'brx-IN', 'short_code': 'brx', 'name': 'Bodo', 'native_name': 'बर’', 'rtl': False},
    {'code': 'doi-IN', 'short_code': 'doi', 'name': 'Dogri', 'native_name': 'डोगरी', 'rtl': False},
]

BY_SARVAM_CODE = {lang['code']: lang for lang in SUPPORTED_LANGUAGES}
BY_SHORT_CODE = {lang['short_code']: lang for lang in SUPPORTED_LANGUAGES}
SARVAM_CODE_CHOICES = [(lang['code'], lang['name']) for lang in SUPPORTED_LANGUAGES]


def normalize_to_sarvam_code(raw_code):
    """Accept either Sarvam BCP-47 code (e.g. 'te-IN', 'od-IN') or short code ('te', 'or')."""
    if not raw_code:
        return None
    cleaned = str(raw_code).strip()
    if cleaned in BY_SARVAM_CODE:
        return cleaned
    lower = cleaned.lower()
    if lower in BY_SHORT_CODE:
        return BY_SHORT_CODE[lower]['code']
    for code in BY_SARVAM_CODE:
        if code.lower() == lower:
            return code
    return None


def get_language_meta(raw_code):
    code = normalize_to_sarvam_code(raw_code)
    return BY_SARVAM_CODE.get(code) if code else None
