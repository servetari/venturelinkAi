import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import tr from '@/locales/tr.json';
import en from '@/locales/en.json';

const STORAGE_KEY = 'venturelink.lang';

function pickInitialLang(): 'tr' | 'en' {
  if (typeof window === 'undefined') return 'tr';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === 'tr' || stored === 'en') return stored;
  return 'tr';
}

void i18n.use(initReactI18next).init({
  resources: {
    tr: { translation: tr },
    en: { translation: en },
  },
  lng: pickInitialLang(),
  fallbackLng: 'tr',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function setLanguage(lng: 'tr' | 'en') {
  void i18n.changeLanguage(lng);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, lng);
    document.documentElement.lang = lng;
  }
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = i18n.language;
}

export default i18n;
