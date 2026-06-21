import { useState, useEffect, useCallback, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Sun, Moon, Monitor } from "lucide-react"

type ThemeMode = "light" | "dark" | "system"

interface UseThemeReturn {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
}

function useTheme(): UseThemeReturn {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("tailyze-theme")
    return (saved as ThemeMode) || "system"
  })

  const applyTheme = useCallback((mode: ThemeMode) => {
    const html = document.documentElement

    if (mode === "dark") {
      html.classList.remove("light")
      html.classList.add("dark")
    } else if (mode === "light") {
      html.classList.remove("dark")
      html.classList.add("light")
    } else if (mode === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
      if (prefersDark) {
        html.classList.remove("light")
        html.classList.add("dark")
      } else {
        html.classList.remove("dark")
        html.classList.add("light")
      }
    }
  }, [])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem("tailyze-theme", theme)
  }, [theme, applyTheme])

  useEffect(() => {
    if (theme !== "system") return

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)")
    const handleChange = () => {
      applyTheme("system")
    }

    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [theme, applyTheme])

  return { theme, setTheme: setThemeState }
}

export function AppearanceSettings() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()

  const themeOptions: Array<{ mode: ThemeMode; label: string; icon: ReactNode }> = [
    {
      mode: "light",
      label: t('appearanceSettings.light'),
      icon: <Sun className="w-6 h-6" />,
    },
    {
      mode: "dark",
      label: t('appearanceSettings.dark'),
      icon: <Moon className="w-6 h-6" />,
    },
    {
      mode: "system",
      label: t('appearanceSettings.system'),
      icon: <Monitor className="w-6 h-6" />,
    },
  ]

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">
          {t('appearanceSettings.title')}
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          {t('appearanceSettings.description')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {themeOptions.map(({ mode, label, icon }) => (
          <button
            key={mode}
            onClick={() => setTheme(mode)}
            aria-pressed={theme === mode}
            role="radio"
            className={`flex flex-col items-center justify-center p-6 rounded-lg border-2 transition-all duration-200 ${
              theme === mode
                ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30 ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-900"
                : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-300 dark:hover:border-gray-600"
            }`}
          >
            <div
              className={`mb-3 transition-colors ${
                theme === mode
                  ? "text-blue-600 dark:text-blue-400"
                  : "text-gray-600 dark:text-gray-400"
              }`}
            >
              {icon}
            </div>
            <span
              className={`text-sm font-medium ${
                theme === mode
                  ? "text-gray-900 dark:text-white"
                  : "text-gray-700 dark:text-gray-300"
              }`}
            >
              {label}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}




