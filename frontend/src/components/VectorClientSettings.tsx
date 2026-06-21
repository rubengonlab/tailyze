import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Download, Loader2, AlertTriangle, CheckCircle, Terminal, Info } from "lucide-react"
import { apiClient } from "@/api/axios"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface VectorNodeOption {
  id: string
  hostname: string
  ip: string
}

interface VectorClientSettingsProps {
  nodes: VectorNodeOption[]
}

type SupportedOS = "linux" | "windows" | "macos"

export function VectorClientSettings({ nodes }: VectorClientSettingsProps) {
  const { t } = useTranslation()
  const [selectedOs] = useState<SupportedOS>("linux")
  const [clientNodeId, setClientNodeId] = useState("")
  const [backendIp, setBackendIp] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canDownload = useMemo(() => {
    return selectedOs === "linux" && !!clientNodeId && !!backendIp && !isGenerating
  }, [selectedOs, clientNodeId, backendIp, isGenerating])

  const handleDownload = async () => {
    if (!canDownload) return

    setError(null)
    setIsGenerating(true)

    try {
      const response = await apiClient.get<string>("/api/config/vector/script-systemd", {
        params: {
          client_id: clientNodeId,
          backend_ip: backendIp,
          // Backward-compatible params in case backend expects different names
          node_id: clientNodeId,
          backend_node_ip: backendIp,
        },
        responseType: "text",
      })

      const scriptBlob = new Blob([response.data], { type: "text/plain;charset=utf-8" })
      const objectUrl = window.URL.createObjectURL(scriptBlob)
      const link = document.createElement("a")

      link.href = objectUrl
      link.download = "install-vector.sh"
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(objectUrl)
    } catch {
      setError("Failed to generate the installation script. Please try again.")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h2 className="text-2xl font-bold tracking-tight">{t('vectorClientSettings.title')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('vectorClientSettings.description')}
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          className="rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-3 text-left"
          aria-pressed={selectedOs === "linux"}
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-300">
            <Terminal className="h-4 w-4" />
            Linux (systemd)
          </div>
        </button>

        <div className="rounded-lg border border-slate-300 bg-slate-100/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
            <span>Windows</span>
            <Badge variant="secondary">Coming soon</Badge>
          </div>
        </div>

        <div className="rounded-lg border border-slate-300 bg-slate-100/70 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
            <span>macOS</span>
            <Badge variant="secondary">Coming soon</Badge>
          </div>
        </div>
      </div>

      <TooltipProvider>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="vector-client-node" className="text-sm font-medium">
                {t('vectorClientSettings.selectClientNode')}
              </label>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p>{t('vectorClientSettings.selectClientNodeTooltip')}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Select value={clientNodeId} onValueChange={setClientNodeId}>
              <SelectTrigger id="vector-client-node" className="w-full">
                <SelectValue placeholder={t('vectorClientSettings.selectClientNode')} />
              </SelectTrigger>
              <SelectContent>
                {nodes.map((node) => (
                  <SelectItem key={`client-${node.id}`} value={node.id}>
                    {node.hostname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="vector-backend-node" className="text-sm font-medium">
                {t('vectorClientSettings.selectRootNode')}
              </label>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <p>{t('vectorClientSettings.selectRootNodeTooltip')}</p>
                </TooltipContent>
              </Tooltip>
            </div>
            <Select value={backendIp} onValueChange={setBackendIp}>
              <SelectTrigger id="vector-backend-node" className="w-full">
                <SelectValue placeholder={t('vectorClientSettings.selectRootNode')} />
              </SelectTrigger>
              <SelectContent>
                {nodes.map((node) => (
                  <SelectItem key={`backend-${node.id}-${node.ip}`} value={node.ip}>
                    {node.hostname} ({node.ip})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </TooltipProvider>

      <div className="space-y-3">
        <Button
          type="button"
          onClick={handleDownload}
          disabled={!canDownload}
          className="bg-indigo-600 hover:bg-indigo-700 text-white"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t('vectorClientSettings.generating')}
            </>
          ) : (
            <>
              <Download className="mr-2 h-4 w-4" />
              {t('vectorClientSettings.download')}
            </>
          )}
        </Button>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
          >
            {error}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/25 dark:text-amber-200">
        <div className="mb-3 flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4" />
          {t('vectorClientSettings.executionNotes')}
        </div>
        <div className="space-y-2">
          <p className="flex items-start gap-2">
            <CheckCircle className="mt-0.5 h-4 w-4 text-amber-700 dark:text-amber-300" />
            <span>
              {t('vectorClientSettings.executionNote1')} <code className="font-mono">chmod +x install-vector.sh</code>
            </span>
          </p>
          <p className="flex items-start gap-2">
            <CheckCircle className="mt-0.5 h-4 w-4 text-amber-700 dark:text-amber-300" />
            <span>
              {t('vectorClientSettings.executionNote2')} <code className="font-mono">sudo ./install-vector.sh</code>
            </span>
          </p>
        </div>
      </div>
    </section>
  )
}
