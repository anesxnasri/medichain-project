import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const LanguageSwitcher = () => {
  const { i18n } = useTranslation();

  useEffect(() => {
    const isArabic = i18n.language === 'ar';
    document.documentElement.dir = isArabic ? 'rtl' : 'ltr';
    document.documentElement.lang = isArabic ? 'ar' : 'en';
  }, [i18n.language]);

  const toggleLanguage = () => {
    const nextLanguage = i18n.language === 'en' ? 'ar' : 'en';
    i18n.changeLanguage(nextLanguage);
  };

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-slate-200 px-3 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
      aria-label="Toggle language"
    >
      {i18n.language === 'ar' ? 'EN' : 'ع'}
    </button>
  );
};

export default LanguageSwitcher;