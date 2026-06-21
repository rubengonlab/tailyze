import { useState, useMemo } from "react"
import { useTranslation } from "react-i18next"
import ReactMarkdown from "react-markdown"
import { BookOpen, FileText, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

// Static load at compile time — no fetch or network requests
const rawDocs = import.meta.glob("../docs/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

interface DocEntry {
  key: string   // full path (glob key)
  slug: string  // filename without extension
  title: string // formatted display name
  content: string
}

function formatTitle(filename: string): string {
  return filename
    .replace(/\.md$/, "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const docs: DocEntry[] = Object.entries(rawDocs)
  .map(([key, content]) => {
    const filename = key.replace(/^.*\//, "")
    const slug = filename.replace(/\.md$/, "")
    return { key, slug, title: formatTitle(filename), content }
  })
  .sort((a, b) => a.title.localeCompare(b.title))

export function DocumentationSettings() {
  const { t } = useTranslation()
  const [selectedSlug, setSelectedSlug] = useState<string>(docs[0]?.slug ?? "")

  const activeDoc = useMemo(
    () => docs.find((d) => d.slug === selectedSlug),
    [selectedSlug]
  )

  if (docs.length === 0) {
    return (
      <section className="space-y-4">
        <header className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">
            {t("documentationSettings.title")}
          </h2>
        </header>
        <p className="text-muted-foreground text-sm">
          {t("documentationSettings.empty")}
        </p>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-muted-foreground" />
          {t("documentationSettings.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("documentationSettings.description")}
        </p>
      </header>

      <div className="flex gap-4 min-h-[520px]">
        {/* Sidebar — document list */}
        <nav
          aria-label={t("documentationSettings.navLabel")}
          className="w-52 shrink-0 flex flex-col gap-1"
        >
          {docs.map((doc) => {
            const isActive = doc.slug === selectedSlug
            return (
              <button
                key={doc.slug}
                type="button"
                onClick={() => setSelectedSlug(doc.slug)}
                className={cn(
                  "group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-left transition-colors",
                  isActive
                    ? "bg-primary/15 text-foreground font-medium"
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                )}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">{doc.title}</span>
                {isActive && (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                )}
              </button>
            )
          })}
        </nav>

        {/* Vertical divider */}
        <div className="w-px bg-border shrink-0" />

        {/* Content panel */}
        <div className="flex-1 min-w-0 overflow-y-auto rounded-lg">
          {activeDoc ? (
            <article
              className={cn(
                "prose prose-sm max-w-none",
                // Dark mode: invert base prose colors
                "dark:prose-invert",
                // Headings
                "prose-headings:font-semibold prose-headings:tracking-tight",
                "prose-h1:text-xl prose-h2:text-lg prose-h3:text-base",
                // Text — dark on light, muted on dark
                "prose-p:text-gray-700 dark:prose-p:text-muted-foreground prose-p:leading-relaxed",
                "prose-hr:border-border",
                // Lists
                "prose-li:text-gray-700 dark:prose-li:text-muted-foreground",
                // Strong
                "prose-strong:text-gray-900 dark:prose-strong:text-foreground",
                // Links
                "prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-a:no-underline hover:prose-a:underline",
                // Inline code
                "prose-code:text-blue-700 dark:prose-code:text-blue-300",
                "prose-code:bg-gray-100 dark:prose-code:bg-white/10",
                "prose-code:rounded prose-code:px-1 prose-code:py-0.5 prose-code:text-xs prose-code:font-mono",
                "prose-code:before:content-none prose-code:after:content-none",
                // Code blocks
                "prose-pre:bg-gray-100 dark:prose-pre:bg-white/5",
                "prose-pre:border prose-pre:border-border prose-pre:rounded-lg prose-pre:text-xs"
              )}
            >
              <ReactMarkdown>
                {activeDoc.content}
              </ReactMarkdown>
            </article>
          ) : null}
        </div>
      </div>
    </section>
  )
}
