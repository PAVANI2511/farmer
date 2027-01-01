import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  normalizeLanguageCode,
} from '../i18n/languages';
import { EN_MESSAGES } from '../i18n/resources/en';
import { INDIC_MESSAGES } from '../i18n/resources/indic';
import { updateLanguagePreference } from '../services/translationService';

const STORAGE_KEY = 'fm_language';
const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [language, setLanguageState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return normalizeLanguageCode(saved || DEFAULT_LANGUAGE);
    } catch {
      return DEFAULT_LANGUAGE;
    }
  });

  // Restore user's PostgreSQL language preference after login
  useEffect(() => {
    if (isAuthenticated && user?.preferred_language) {
      const userLang = normalizeLanguageCode(user.preferred_language);
      setLanguageState(userLang);
      try {
        window.localStorage.setItem(STORAGE_KEY, userLang);
      } catch {
        // Ignore storage restrictions
      }
    }
  }, [isAuthenticated, user?.id, user?.preferred_language]);

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  // Apply HTML lang + dir (RTL for Urdu, Kashmiri, Sindhi)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = languageMeta.code;
      document.documentElement.dir = languageMeta.rtl ? 'rtl' : 'ltr';
    }
  }, [languageMeta]);

  const setLanguage = useCallback(
    async (rawCode) => {
      const next = normalizeLanguageCode(rawCode);
      setLanguageState(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      if (isAuthenticated) {
        try {
          await updateLanguagePreference(next);
        } catch {
          // Non-blocking: UI already switched cleanly
        }
      }
    },
    [isAuthenticated]
  );

  const t = useCallback(
    (key, fallbackOrVars = '', varsArg = null) => {
      const langDict = INDIC_MESSAGES[language];
      const fallback = typeof fallbackOrVars === 'string' ? fallbackOrVars : '';
      const vars =
        typeof fallbackOrVars === 'object' && fallbackOrVars !== null
          ? fallbackOrVars
          : varsArg;
      let template =
        (langDict && langDict[key]) || EN_MESSAGES[key] || fallback || key;
      if (vars && typeof template === 'string') {
        template = template.replace(/\{\{(\w+)\}\}/g, (_, name) =>
          vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : ''
        );
      }
      return template;
    },
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      languageMeta,
      isRtl: Boolean(languageMeta.rtl),
      languages: SUPPORTED_LANGUAGES,
      setLanguage,
      t,
    }),
    [language, languageMeta, setLanguage, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
