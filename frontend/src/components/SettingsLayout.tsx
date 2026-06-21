import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@/components/ui/button"
import { AppearanceSettings } from "./AppearanceSettings"
import { LanguageSettings } from "./LanguageSettings"
import { WhitelistSettings } from "./WhitelistSettings"
import { VectorClientSettings, type VectorNodeOption } from "./VectorClientSettings"
import { DocumentationSettings } from "./DocumentationSettings"

type SettingsSection = "language" | "appearance" | "whitelist" | "vector" | "docs"

interface SettingsLayoutProps {
  nodes?: VectorNodeOption[]
}

export function SettingsLayout({ nodes = [] }: SettingsLayoutProps) {
  const { t } = useTranslation()
  const [activeSection, setActiveSection] = useState<SettingsSection>("whitelist")

  const sections: { id: SettingsSection; label: string }[] = [
    { id: "language", label: t('settingsLayout.language') },
    { id: "appearance", label: t('settingsLayout.appearance') },
    { id: "whitelist", label: t('settingsLayout.whitelist') },
    { id: "vector", label: t('settingsLayout.vectorAgent') },
    { id: "docs",   label: t('settingsLayout.documentation') },
  ]

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
      {/* Sidebar - Navigation menu */}
      <aside className="md:col-span-1">
        <nav className="flex flex-col gap-2">
          {sections.map((section) => (
            <Button
              key={section.id}
              variant={activeSection === section.id ? "default" : "ghost"}
              className="justify-start"
              onClick={() => setActiveSection(section.id)}
            >
              {section.label}
            </Button>
          ))}
        </nav>
      </aside>

      {/* Main content area */}
      <main className="md:col-span-3">
        {activeSection === "language" && <LanguageSettings />}

        {activeSection === "appearance" && <AppearanceSettings />}

        {activeSection === "whitelist" && <WhitelistSettings />}

        {activeSection === "vector" && <VectorClientSettings nodes={nodes} />}

        {activeSection === "docs" && <DocumentationSettings />}
      </main>
    </div>
  )
}
