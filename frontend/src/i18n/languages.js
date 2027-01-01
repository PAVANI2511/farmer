export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', short_code: 'en', name: 'English', native_name: 'English', rtl: false },
  { code: 'te-IN', short_code: 'te', name: 'Telugu', native_name: 'తెలుగు', rtl: false },
  { code: 'hi-IN', short_code: 'hi', name: 'Hindi', native_name: 'हिन्दी', rtl: false },
  { code: 'ta-IN', short_code: 'ta', name: 'Tamil', native_name: 'தமிழ்', rtl: false },
  { code: 'kn-IN', short_code: 'kn', name: 'Kannada', native_name: 'ಕನ್ನಡ', rtl: false },
  { code: 'ml-IN', short_code: 'ml', name: 'Malayalam', native_name: 'മലയാളം', rtl: false },
  { code: 'bn-IN', short_code: 'bn', name: 'Bengali', native_name: 'বাংলা', rtl: false },
  { code: 'gu-IN', short_code: 'gu', name: 'Gujarati', native_name: 'ગુજરાતી', rtl: false },
  { code: 'mr-IN', short_code: 'mr', name: 'Marathi', native_name: 'मराठी', rtl: false },
  { code: 'pa-IN', short_code: 'pa', name: 'Punjabi', native_name: 'ਪੰਜਾਬੀ', rtl: false },
  { code: 'od-IN', short_code: 'or', name: 'Odia', native_name: 'ଓଡ଼ିଆ', rtl: false },
  { code: 'as-IN', short_code: 'as', name: 'Assamese', native_name: 'অসমীয়া', rtl: false },
  { code: 'ur-IN', short_code: 'ur', name: 'Urdu', native_name: 'اردو', rtl: true },
  { code: 'sa-IN', short_code: 'sa', name: 'Sanskrit', native_name: 'संस्कृतम्', rtl: false },
  { code: 'ne-IN', short_code: 'ne', name: 'Nepali', native_name: 'नेपाली', rtl: false },
  { code: 'kok-IN', short_code: 'kok', name: 'Konkani', native_name: 'कोंकणी', rtl: false },
  { code: 'ks-IN', short_code: 'ks', name: 'Kashmiri', native_name: 'کٲشُر', rtl: true },
  { code: 'sd-IN', short_code: 'sd', name: 'Sindhi', native_name: 'سنڌي', rtl: true },
  { code: 'mai-IN', short_code: 'mai', name: 'Maithili', native_name: 'मैथिली', rtl: false },
  { code: 'sat-IN', short_code: 'sat', name: 'Santali', native_name: 'ᱥᱟᱱᱛᱟᱲᱤ', rtl: false },
  { code: 'mni-IN', short_code: 'mni', name: 'Manipuri', native_name: 'মৈতৈলোন্', rtl: false },
  { code: 'brx-IN', short_code: 'brx', name: 'Bodo', native_name: 'बर’', rtl: false },
  { code: 'doi-IN', short_code: 'doi', name: 'Dogri', native_name: 'डोगरी', rtl: false },
];

export const DEFAULT_LANGUAGE = 'en-IN';

export function normalizeLanguageCode(raw) {
  if (!raw) return DEFAULT_LANGUAGE;
  const cleaned = String(raw).trim();
  const exact = SUPPORTED_LANGUAGES.find(
    (l) => l.code === cleaned || l.short_code === cleaned || l.code.toLowerCase() === cleaned.toLowerCase()
  );
  return exact ? exact.code : DEFAULT_LANGUAGE;
}

export function getLanguageMeta(code) {
  const norm = normalizeLanguageCode(code);
  return SUPPORTED_LANGUAGES.find((l) => l.code === norm) || SUPPORTED_LANGUAGES[0];
}
