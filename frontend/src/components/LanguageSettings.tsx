import { useTranslation } from 'react-i18next'
import { Globe } from 'lucide-react'

interface LanguageOption {
  code: 'en' | 'es' | 'pt'
  label: string
  nativeLabel: string
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'es', label: 'Español', nativeLabel: 'Español' },
  { code: 'pt', label: 'Português', nativeLabel: 'Português' },
]

export function LanguageSettings() {
  const { t, i18n } = useTranslation()
  const currentLanguage = i18n.language

  const handleLanguageChange = (languageCode: 'en' | 'es' | 'pt') => {
    i18n.changeLanguage(languageCode)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Globe className="w-5 h-5 text-gray-700 dark:text-gray-300" />
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            {t('languageSettings.title')}
          </h2>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {t('languageSettings.description')}
        </p>
      </div>

      {/* Language Options Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {LANGUAGE_OPTIONS.map((option) => {
          const isActive = currentLanguage === option.code
          return (
            <button
              key={option.code}
              onClick={() => handleLanguageChange(option.code)}
              aria-pressed={isActive}
              role="radio"
              aria-label={`Select ${option.label} language`}
              className={`
                relative p-4 rounded-lg transition-all duration-200
                ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-900/30 border-2 border-blue-500 ring-2 ring-blue-400 ring-offset-2 dark:ring-offset-gray-950'
                    : 'bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                }
              `}
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <p className="font-medium text-gray-900 dark:text-white">
                    {option.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {option.nativeLabel}
                  </p>
                </div>
                {isActive && (
                  <div className="w-3 h-3 rounded-full bg-blue-500 flex-shrink-0" />
                )}
              </div>
            </button>
          )
        })}
      </div>

      {/* Info Text */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <p className="text-sm text-blue-900 dark:text-blue-200">
          {t('languageSettings.title')} {currentLanguage === 'en' ? 'English' : currentLanguage === 'es' ? 'Español' : currentLanguage === 'pt' ? 'Português' : 'English'}
        </p>
      </div>
    </div>
  )
}

