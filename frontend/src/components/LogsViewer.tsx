// frontend/src/components/LogsViewer.tsx
import { useEffect, useState, useCallback, type FormEvent } from "react"
import { useTranslation } from "react-i18next"
import { apiClient } from "@/api/axios"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { FileText, ChevronLeft, ChevronRight, SlidersHorizontal, Search, Trash2, Download } from "lucide-react"

// ── Tipos ────────────────────────────────────────────────────────────────────

interface LogItem {
  id?: number | string
  log_id?: string
  node_id: string
  priority: number
  timestamp: string
  message_info: string
}

interface LogsResponse {
  total: number
  page: number
  size: number
  pages: number
  items: Array<{
    id?: number | string
    log_id?: string
    node_id?: string
    priority?: number | string | null
    timestamp?: string
    message_info?: unknown
  }>
}

interface PriorityMeta {
  label: string
  className: string
}

interface AvailableNode {
  id: string
  hostname: string
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const PRIORITY_MAP: Record<number, PriorityMeta> = {
  0: { label: "EMERGENCY", className: "bg-red-900 text-white hover:bg-red-900" },
  1: { label: "ALERT",     className: "bg-red-700 text-white hover:bg-red-700" },
  2: { label: "CRITICAL",  className: "bg-red-500 text-white hover:bg-red-500" },
  3: { label: "ERROR",     className: "bg-orange-600 text-white hover:bg-orange-600" },
  4: { label: "WARNING",   className: "bg-yellow-500 text-black hover:bg-yellow-500" },
  5: { label: "NOTICE",    className: "bg-sky-500 text-white hover:bg-sky-500" },
  6: { label: "INFO",      className: "bg-blue-500 text-white hover:bg-blue-500" },
  7: { label: "DEBUG",     className: "bg-muted text-muted-foreground hover:bg-muted" },
}

function getPriorityMeta(priority: number): PriorityMeta {
  return PRIORITY_MAP[priority] ?? { label: `P${priority}`, className: "bg-muted text-muted-foreground hover:bg-muted" }
}

function formatTimestamp(ts: string): string {
  const d = new Date(ts)
  if (isNaN(d.getTime())) return ts
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function isValidDateRange(startDate: string, endDate: string): boolean {
  if (!startDate || !endDate) return true // If either is missing, skip validation (required validation handles this)
  const start = new Date(startDate).getTime()
  const end = new Date(endDate).getTime()
  return start <= end
}

// ── Componente ───────────────────────────────────────────────────────────────

export function LogsViewer() {
  const { t } = useTranslation()
  // ── Main state — empty by default, no automatic fetch
  const [logs, setLogs] = useState<LogItem[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [hasSearched, setHasSearched] = useState(false)
  const [lastFetchTime, setLastFetchTime] = useState<Date | null>(null)
  const size = 50

  // ── Available nodes for the selector and nodeId→hostname map
  const [availableNodes, setAvailableNodes] = useState<AvailableNode[]>([])
  const [deviceMap, setDeviceMap] = useState<Record<string, string>>({})

  // ── Filter control states
  const [filterNodeId, setFilterNodeId] = useState<string>("all")
  const [filterPriority, setFilterPriority] = useState<string>("all")
  const [filterStartDate, setFilterStartDate] = useState<string>("")
  const [filterEndDate, setFilterEndDate] = useState<string>("")
  const [searchText, setSearchText] = useState<string>("")
  const [filterDateError, setFilterDateError] = useState("")

  // ── Load nodes on mount
  useEffect(() => {
    const fetchNodes = async () => {
      try {
        const res = await apiClient.get("/api/devices")
        const devices: Array<{ nodeId?: string; hostname?: string; name?: string }> =
          res.data?.devices ?? res.data ?? []

        const nodes: AvailableNode[] = devices.map((d) => ({
          id: d.nodeId ?? "",
          hostname: d.hostname ?? d.name ?? d.nodeId ?? "Unknown",
        }))
        setAvailableNodes(nodes)

        const map: Record<string, string> = {}
        devices.forEach((d) => {
          if (d.nodeId) map[d.nodeId] = d.hostname ?? d.name ?? d.nodeId
        })
        setDeviceMap(map)
      } catch {
        // On failure, leave selector and map empty
      }
    }
    fetchNodes()
  }, [])

  // ── Core search function (full user control) ─────────────────────────────

  const fetchLogs = useCallback(async (targetPage: number = 1) => {
    // Validar fechas
    if (!isValidDateRange(filterStartDate, filterEndDate)) {
      const errorMsg = "Start date must be less than or equal to end date"
      setFilterDateError(errorMsg)
      toast.error(errorMsg)
      return
    }

    setLoading(true)
    setHasSearched(true)
    setPage(targetPage)
    setFilterDateError("")
    try {
      const params: Record<string, unknown> = { page: targetPage, size }
      if (filterNodeId !== "all")          params.node_id    = filterNodeId
      if (filterPriority !== "all")        params.priority   = Number(filterPriority)
      if (filterStartDate)                 params.start_date = new Date(filterStartDate).toISOString()
      if (filterEndDate)                   params.end_date   = new Date(filterEndDate).toISOString()
      if (searchText.trim())               params.search_text = searchText.trim()

      const res = await apiClient.get<LogsResponse>("/api/logs", { params })

      // Normalise different payload shapes to avoid false empty states.
      const normalizedItems: LogItem[] = (Array.isArray(res.data?.items) ? res.data.items : []).map((item) => ({
        id: item.id ?? item.log_id,
        log_id: item.log_id,
        node_id: item.node_id ?? "unknown-node",
        priority: Number(item.priority ?? 7),
        timestamp: item.timestamp ?? "",
        message_info:
          typeof item.message_info === "string"
            ? item.message_info
            : JSON.stringify(item.message_info ?? ""),
      }))

      setLogs(normalizedItems)
      setTotalPages(Number(res.data?.pages ?? 1) || 1)
      setLastFetchTime(new Date())
    } catch (error: unknown) {
      setLogs([])
      setTotalPages(1)

      const fallbackMessage = "Unable to load logs with the selected filters."
      if (
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as { response?: { data?: { detail?: string } } }).response?.data?.detail === "string"
      ) {
        toast.error((error as { response?: { data?: { detail?: string } } }).response!.data!.detail!)
      } else {
        toast.error(fallbackMessage)
      }
    } finally {
      setLoading(false)
    }
  }, [size, filterNodeId, filterPriority, filterStartDate, filterEndDate, searchText])

  // ── Export modal states ───────────────────────────────────────────────────
  const [exportOpen, setExportOpen] = useState(false)
  const [exportStartDate, setExportStartDate] = useState("")
  const [exportEndDate, setExportEndDate] = useState("")
  const [exportPriority, setExportPriority] = useState<string>("all")
  const [exportFormat, setExportFormat] = useState<"csv" | "ndjson">("csv")
  const [exportNodeIds, setExportNodeIds] = useState<string[]>([])
  const [exportDateError, setExportDateError] = useState("")

  const toggleExportNode = (id: string) => {
    setExportNodeIds((prev) =>
      prev.includes(id) ? prev.filter((n) => n !== id) : [...prev, id]
    )
  }

  const handleExport = async (e: FormEvent) => {
    e.preventDefault()

    // Validar fechas
    if (!isValidDateRange(exportStartDate, exportEndDate)) {
      const errorMsg = "Start date must be less than or equal to end date"
      setExportDateError(errorMsg)
      toast.error(errorMsg)
      return
    }

    // 1. Cerrar el modal inmediatamente para liberar la interfaz
    setExportOpen(false)
    setExportDateError("")

    // 2. Toast de carga en segundo plano
    const toastId = toast.loading("Generating log file. This may take a moment...")

    try {
      const params: Record<string, unknown> = {
        format: exportFormat,
        start_date: new Date(exportStartDate).toISOString(),
        end_date: new Date(exportEndDate).toISOString(),
        max_priority: exportPriority !== "all" ? Number(exportPriority) : 7,
      }

      // Request with responseType blob; node_ids as repeated array params
      const response = await apiClient.get("/api/logs/download", {
        params: exportNodeIds.length > 0
          ? { ...params, node_ids: exportNodeIds }
          : params,
        paramsSerializer: (p) => {
          const sp = new URLSearchParams()
          Object.entries(p).forEach(([key, value]) => {
            if (Array.isArray(value)) {
              value.forEach((v) => sp.append(key, String(v)))
            } else {
              sp.append(key, String(value))
            }
          })
          return sp.toString()
        },
        responseType: "blob",
      })

      // 3. Create a temporary URL and trigger download
      const blobUrl = URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement("a")
      link.href = blobUrl
      link.setAttribute("download", `logs_export_${Date.now()}.${exportFormat}`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(blobUrl)

      toast.success("Download complete", { id: toastId })
    } catch {
      toast.error("Error exporting logs. Please try again.", { id: toastId })
    }
  }

  // ── Clear screen: reset everything and free memory ───────────────────────

  const handleClear = () => {
    setFilterNodeId("all")
    setFilterPriority("all")
    setFilterStartDate("")
    setFilterEndDate("")
    setSearchText("")
    setLogs([])
    setPage(1)
    setTotalPages(1)
    setHasSearched(false)
    setLastFetchTime(null)
  }

  // ── Indicator of configured filters (not necessarily applied) ────────────
  const hasActiveFilters =
    filterNodeId !== "all" ||
    filterPriority !== "all" ||
    filterStartDate !== "" ||
    filterEndDate !== "" ||
    searchText.trim() !== ""

  // ── Skeleton rows ─────────────────────────────────────────────────────────
  const skeletonRows = Array.from({ length: 10 })

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3">
          <FileText className="h-6 w-6 text-muted-foreground" />
          <h1 className="text-2xl font-bold tracking-tight">{t('logsViewer.title')}</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('logsViewer.description')}
        </p>
      </div>

      {/* ── Export button ───────────────────────────────────────────────── */}
      <div className="flex justify-end mb-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setExportOpen(true)}
          className="flex items-center gap-2"
        >
          <Download className="h-4 w-4" />
          {t('logsViewer.downloadLogs')}
        </Button>
      </div>

      {/* ── Export modal ────────────────────────────────────────────────── */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="h-5 w-5" />
              {t('logsViewer.export')}
            </DialogTitle>
            <DialogDescription>
              {t('logsViewer.exportDescription')}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleExport} className="space-y-4 pt-2">

            {/* Fechas */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t('logsViewer.startDate')} <span className="text-red-500">*</span>
                </label>
                <Input
                  type="datetime-local"
                  value={exportStartDate}
                  onChange={(e) => {
                    setExportStartDate(e.target.value)
                    setExportDateError("")
                  }}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t('logsViewer.endDate')} <span className="text-red-500">*</span>
                </label>
                <Input
                  type="datetime-local"
                  value={exportEndDate}
                  onChange={(e) => {
                    setExportEndDate(e.target.value)
                    setExportDateError("")
                  }}
                  required
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Prioridad y Formato */}
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t('logsViewer.maxSeverity')} <span className="text-red-500">*</span>
                </label>
                <Select value={exportPriority} onValueChange={setExportPriority}>
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder={t('logsViewer.allPriorities')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('logsViewer.allSeverities')}</SelectItem>
                    <SelectItem value="0">{t('logsViewer.emergency')}</SelectItem>
                    <SelectItem value="1">{t('logsViewer.upToAlert')}</SelectItem>
                    <SelectItem value="2">{t('logsViewer.upToCritical')}</SelectItem>
                    <SelectItem value="3">{t('logsViewer.upToError')}</SelectItem>
                    <SelectItem value="4">{t('logsViewer.upToWarning')}</SelectItem>
                    <SelectItem value="5">{t('logsViewer.upToNotice')}</SelectItem>
                    <SelectItem value="6">{t('logsViewer.upToInfo')}</SelectItem>
                    <SelectItem value="7">{t('logsViewer.upToDebug')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  {t('logsViewer.format')} <span className="text-red-500">*</span>
                </label>
                <Select
                  value={exportFormat}
                  onValueChange={(v) => setExportFormat(v as "csv" | "ndjson")}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="csv">{t('logsViewer.formatCsv')}</SelectItem>
                    <SelectItem value="ndjson">{t('logsViewer.formatNdjson')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Nodos (opcional) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {t('logsViewer.nodesLabel')} <span className="text-muted-foreground/60">{t('logsViewer.nodesOptional')}</span>
              </label>
              <div className="max-h-40 overflow-y-auto rounded-md border border-border p-2 space-y-1">
                {availableNodes.length === 0 ? (
                  <p className="text-xs text-muted-foreground px-1 py-2 text-center">{t('logsViewer.noNodesAvailable')}</p>
                ) : (
                  availableNodes.map((node) => (
                    <label
                      key={node.id}
                      className="flex items-center gap-2 px-1 py-1 rounded hover:bg-muted/50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-border accent-primary"
                        checked={exportNodeIds.includes(node.id)}
                        onChange={() => toggleExportNode(node.id)}
                      />
                      <span className="text-sm">{node.hostname}</span>
                      <span className="text-xs text-muted-foreground ml-auto">{node.id}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setExportOpen(false)}
              >
                {t('logsViewer.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={!exportStartDate || !exportEndDate}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                {t('logsViewer.download')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Barra de filtros ────────────────────────────────────────────── */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-4">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">{t('logsViewer.filters')}</span>
          {hasActiveFilters && (
            <Badge className="bg-blue-500 text-white text-[10px] px-2 py-0.5 rounded-full">
              {t('logsViewer.configured')}
            </Badge>
          )}
        </div>

        <div className="flex gap-4 items-end flex-wrap">

          {/* Filtro de Nodo */}
          <div className="flex flex-col gap-1.5 min-w-[180px]">
            <label className="text-xs font-medium text-muted-foreground">{t('logsViewer.node')}</label>
            <Select value={filterNodeId} onValueChange={setFilterNodeId}>
              <SelectTrigger className="h-9 border-border/60 hover:border-border transition-colors">
                <SelectValue placeholder={t('logsViewer.allNodes')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('logsViewer.allNodes')}</SelectItem>
                {availableNodes.map((node) => (
                  <SelectItem key={node.id} value={node.id}>
                    {node.hostname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Filtro de Prioridad */}
          <div className="flex flex-col gap-1.5 min-w-[180px]">
            <label className="text-xs font-medium text-muted-foreground">{t('logsViewer.level')}</label>
            <Select value={filterPriority} onValueChange={setFilterPriority}>
              <SelectTrigger className="h-9 border-border/60 hover:border-border transition-colors">
                <SelectValue placeholder={t('logsViewer.allPriorities')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('logsViewer.allPriorities')}</SelectItem>
                <SelectItem value="0">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-red-900" />
                    0 — {t('logsViewer.priority_emergency')}
                  </span>
                </SelectItem>
                <SelectItem value="1">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-red-700" />
                    1 — {t('logsViewer.priority_alert')}
                  </span>
                </SelectItem>
                <SelectItem value="2">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
                    2 — Critical
                  </span>
                </SelectItem>
                <SelectItem value="3">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-orange-600" />
                    3 — Error
                  </span>
                </SelectItem>
                <SelectItem value="4">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-yellow-500" />
                    4 — Warning
                  </span>
                </SelectItem>
                <SelectItem value="5">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-sky-500" />
                    5 — Notice
                  </span>
                </SelectItem>
                <SelectItem value="6">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-blue-500" />
                    6 — Info
                  </span>
                </SelectItem>
                <SelectItem value="7">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-muted-foreground/40" />
                    7 — Debug
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Filtro de Fecha Desde */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">{t('logsViewer.from')}</label>
            <Input
              type="datetime-local"
              value={filterStartDate}
              onChange={(e) => {
                setFilterStartDate(e.target.value)
                setFilterDateError("")
              }}
              className="h-9 text-xs border-border/60 hover:border-border transition-colors"
            />
          </div>

          {/* Filtro de Fecha Hasta */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">{t('logsViewer.to')}</label>
            <Input
              type="datetime-local"
              value={filterEndDate}
              onChange={(e) => {
                setFilterEndDate(e.target.value)
                setFilterDateError("")
              }}
              className="h-9 text-xs border-border/60 hover:border-border transition-colors"
            />
          </div>

          {/* Text search filter on message */}
          <div className="flex flex-col gap-1.5 min-w-[260px]">
            <label className="text-xs font-medium text-muted-foreground">{t('logsViewer.searchMessage')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t('logsViewer.searchPlaceholder')}
                className="h-9 pl-8 text-xs border-border/60 hover:border-border transition-colors"
              />
            </div>
          </div>

          {/* Action buttons + last search indicator */}
          <div className="flex items-center gap-2 ml-auto">
            {lastFetchTime && (
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {t('logsViewer.lastSearch')}: {lastFetchTime.toLocaleTimeString()}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleClear}
              disabled={loading}
              className="h-9 flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('logsViewer.clearButton')}
            </Button>
            <Button
              size="sm"
              onClick={() => fetchLogs(1)}
              disabled={loading}
              className="h-9 flex items-center gap-1.5"
            >
              <Search className="h-3.5 w-3.5" />
              {t('logsViewer.searchButton')}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Results area ────────────────────────────────────────────────── */}
      {loading ? (
        /* Skeleton while loading */
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[110px]">Severity</TableHead>
                <TableHead className="w-[200px]">Node</TableHead>
                <TableHead className="w-[180px]">Date</TableHead>
                <TableHead>Message</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {skeletonRows.map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </TableCell>
                  <TableCell><Skeleton className="h-4 w-36" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-full" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : !hasSearched ? (
        /* Initial empty state — user has not searched yet */
        <div className="flex flex-col items-center justify-center h-64 rounded-lg border border-border border-dashed bg-card gap-4 text-center px-6">
          <div className="rounded-full bg-muted p-4">
            <Search className="h-8 w-8 text-muted-foreground/50" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">{t("logsViewer.noResultsYet")}</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              {t("logsViewer.noResultsYetDesc")}
            </p>
          </div>
        </div>
      ) : logs.length === 0 ? (
        /* Empty state after a search with no results */
        <div className="flex flex-col items-center justify-center h-64 rounded-lg border border-border border-dashed bg-card gap-4 text-center px-6">
          <div className="rounded-full bg-muted p-4">
            <FileText className="h-8 w-8 text-muted-foreground/50" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">No logs found</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              Try adjusting your filters and searching again.
            </p>
          </div>
        </div>
      ) : (
        /* Results table */
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[110px]">{t('logsViewer.severity')}</TableHead>
                <TableHead className="w-[200px]">{t('logsViewer.node')}</TableHead>
                <TableHead className="w-[180px]">{t('logsViewer.date')}</TableHead>
                <TableHead>{t('logsViewer.message')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log, i) => {
                const meta = getPriorityMeta(log.priority)
                return (
                  <TableRow key={log.id ?? i} className="font-mono text-xs">
                    <TableCell>
                      <Badge className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${meta.className}`}>
                        {meta.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[200px]" title={log.node_id}>
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {deviceMap[log.node_id] ?? "Unknown"}
                        </span>
                        <span className="text-xs text-muted-foreground">{log.node_id}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {formatTimestamp(log.timestamp)}
                    </TableCell>
                    <TableCell className="text-foreground break-all">
                      {log.message_info}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* ── Pagination (only visible when there are results) ─────────────── */}
      {!loading && hasSearched && logs.length > 0 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchLogs(page - 1)}
            disabled={page === 1 || loading}
            className="flex items-center gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            {t('logsViewer.previousPage')}
          </Button>

          <span className="text-sm text-muted-foreground">
            {t('logsViewer.page')} <span className="font-semibold text-foreground">{page}</span> {t('logsViewer.of')}{" "}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </span>

          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchLogs(page + 1)}
            disabled={page === totalPages || totalPages === 0 || loading}
            className="flex items-center gap-1"
          >
            {t('logsViewer.nextPage')}
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}

