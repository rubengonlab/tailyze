import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { apiClient } from "@/api/axios"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { NodeAlertsModal } from "@/components/NodeAlertsModal"
import { cn } from "@/lib/utils"
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Monitor,
  Smartphone,
  WifiOff,
} from "lucide-react"

// ── Tipos ────────────────────────────────────────────────────────────────────

interface DerpLatency {
  name: string
  latencyMs: number
  preferred: boolean
}

interface NodeHealthData {
  nodeId: string
  hostname: string
  isOnline: boolean
  warningsCount: number
  expiresAt: string | null
  updateAvailable: boolean
  clientVersion: string
  distro: string
  derpLatencies: DerpLatency[]
  os: string
  alertsEnabled: boolean
}

// ── Helpers ──────────────────────────────────────────────────────────────────

interface HealthWarning {
  id: string       // nodeId
  hostname: string
  numWarnings: number
}

/**
 * Checks if the OS supports metric scraping and Health Warning evaluation.
 */
const supportsMetrics = (os: string | undefined): boolean => {
  return os ? ['linux', 'windows', 'macos'].includes(os.toLowerCase()) : false
}

/**
 * Transforms the /api/devices?extended=true response to the format needed by the component.
 * Receives the warnings map (nodeId → numWarnings) for cross-referencing.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapExtendedDevice(device: any, warningsMap: Record<string, number>): NodeHealthData {
  const latencyMap: Record<string, { latencyMs: number; preferred?: boolean }> =
    device.clientConnectivity?.latency ?? {}

  const derpLatencies: DerpLatency[] = Object.entries(latencyMap).map(
    ([name, entry]) => ({
      name,
      latencyMs: entry.latencyMs,
      preferred: entry.preferred === true,
    })
  )

  const distro = device.distro
    ? `${device.distro.name ?? ""} ${device.distro.version ?? ""}`.trim()
    : device.os ?? "Unknown"

  return {
    nodeId: device.nodeId ?? "",
    hostname: device.hostname ?? device.name ?? "Unknown",
    isOnline: device.connectedToControl === true,
    warningsCount: warningsMap[device.nodeId] ?? 0,
    expiresAt: device.keyExpiryDisabled ? null : (device.expires ?? null),
    updateAvailable: device.updateAvailable === true,
    clientVersion: device.clientVersion ?? "—",
    distro,
    os: device.os ?? "Unknown",
    derpLatencies,
    alertsEnabled: false, // overwritten after fetching alert configurations
  }
}

function getDaysUntil(isoDate: string): number {
  const diff = new Date(isoDate).getTime() - Date.now()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}

function latencyColor(ms: number): string {
  return ms < 50 ? "text-green-400" : "text-orange-400"
}

// ── Sub-componentes de tarjeta ────────────────────────────────────────────────

function NodeCard({ node, t }: { node: NodeHealthData; t: any }) {
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [alertsEnabled, setAlertsEnabled] = useState(node.alertsEnabled)
  const preferred = node.derpLatencies.find((d) => d.preferred)
  const alternatives = node.derpLatencies
    .filter((d) => !d.preferred)
    .sort((a, b) => a.latencyMs - b.latencyMs)
    .slice(0, 2)

  const expiryDays = node.expiresAt ? getDaysUntil(node.expiresAt) : null
  const expiryWarning = expiryDays !== null && expiryDays < 7

  return (
    <Card className="flex flex-col border border-border bg-card text-card-foreground shadow-sm">
      {/* ── Header ── */}
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-base font-semibold truncate max-w-[70%]">
          {node.hostname}
        </CardTitle>
        {node.isOnline ? (
          <span className="flex items-center gap-1.5 text-xs text-green-400">
            <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse" />
            {t('nodeHealth.online')}
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="w-2.5 h-2.5 rounded-full bg-muted-foreground" />
            {t('nodeHealth.offline')}
          </span>
        )}
      </CardHeader>

      {/* ── Body ── */}
      <CardContent className="flex flex-col gap-4 pt-2 flex-1">

        {/* Block: System and version */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            <span className="text-sm">{node.distro || "—"}</span>
          </div>
          <div className="flex items-center gap-2 pl-[22px]">
            <span className="text-xs text-muted-foreground font-mono">
              {node.clientVersion}
            </span>
            {node.updateAvailable && (
              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                {t('nodeHealth.updateAvailable')}
              </Badge>
            )}
          </div>
        </div>

        {/* Block: DERP latencies (only when node is online) */}
        {node.isOnline && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Activity className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs uppercase tracking-wide">{t('nodeHealth.derpLatency')}</span>
            </div>
            {preferred ? (
              <div className="pl-[22px]">
                <span className="text-sm font-medium">
                  {preferred.name}{" "}
                  <span className={`font-semibold ${latencyColor(preferred.latencyMs)}`}>
                    {preferred.latencyMs.toFixed(1)} ms
                  </span>
                  <span className="ml-1 text-[10px] text-muted-foreground">({t('nodeHealth.preferred')})</span>
                </span>
                {alternatives.length > 0 && (
                  <div className="mt-0.5 flex flex-col gap-0.5">
                    {alternatives.map((alt) => (
                      <span key={alt.name} className="text-[11px] text-muted-foreground">
                        {alt.name} — {alt.latencyMs.toFixed(1)} ms
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="pl-[22px] text-xs text-muted-foreground">{t('nodeHealth.noData')}</span>
            )}
          </div>
        )}

        {/* Block: Key expiry */}
        <div className="flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
          {node.expiresAt === null ? (
            <span className="text-xs text-muted-foreground">{t('nodeHealth.keyExpires')}: {t('nodeHealth.neverExpires')}</span>
          ) : expiryDays !== null && expiryDays <= 0 ? (
            <span className="inline-flex items-center rounded-md bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-red-400">
              {t('nodeHealth.expired')}
            </span>
          ) : expiryWarning ? (
            <span className="text-xs font-semibold text-red-400">
              {t('nodeHealth.expiresIn')} {expiryDays} {expiryDays !== 1 ? t('nodeHealth.days') : t('nodeHealth.day')}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {t('nodeHealth.expiresIn')} {expiryDays} {expiryDays !== 1 ? t('nodeHealth.days') : t('nodeHealth.day')}
            </span>
          )}
        </div>

        {/* Block: Status / Alerts */}
        {!node.isOnline ? (
          <div className="flex items-center gap-2 rounded-md bg-white/5 px-3 py-2">
            <WifiOff className="w-4 h-4 text-zinc-500 shrink-0" />
            <span className="text-xs font-medium text-zinc-500">{t('nodeHealth.offline')}</span>
          </div>
        ) : supportsMetrics(node.os) ? (
          node.warningsCount === 0 ? (
            <div className="flex items-center gap-2 rounded-md bg-green-500/10 px-3 py-2">
              <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />
              <span className="text-xs font-medium text-green-400">{t('nodeHealth.healthy')}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-md bg-red-500/10 px-3 py-2">
              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
              <span className="text-xs font-medium text-orange-400">
                {node.warningsCount} {node.warningsCount !== 1 ? t('nodeHealth.activeAlerts') : t('nodeHealth.activeAlert')}
              </span>
            </div>
          )
        ) : (
          <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2">
            <Smartphone className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-xs font-medium text-muted-foreground">
              {t('nodeHealth.notSupported')}
            </span>
          </div>
        )}
      </CardContent>

      {/* ── Footer ── */}
      <div>
        <Separator />
        <CardFooter className="pt-3 pb-3 flex items-center justify-between">
          {/* Alert status indicator */}
          <div className="flex items-center gap-1.5">
            <span className={cn(
              "w-2 h-2 rounded-full shrink-0",
              alertsEnabled ? "bg-green-400 animate-pulse" : "bg-muted-foreground/30"
            )} />
            <span className={cn(
              "text-xs",
              alertsEnabled ? "text-green-400 font-medium" : "text-muted-foreground"
            )}>
              {alertsEnabled ? t('nodeHealth.alertsActive') : t('nodeHealth.alertsInactive')}
            </span>
          </div>

          <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => setAlertsOpen(true)}>
            <Bell className="w-3.5 h-3.5" />
            {t('nodeAlertsModal.title')}
          </Button>
        </CardFooter>
      </div>

      <NodeAlertsModal
        isOpen={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        nodeId={node.nodeId}
        nodeName={node.hostname}
        onSaved={(isEnabled) => setAlertsEnabled(isEnabled)}
      />
    </Card>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

export function NodeHealth() {
  const { t } = useTranslation()
  const [nodes, setNodes] = useState<NodeHealthData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)

  useEffect(() => {
    const fetchNodes = async () => {
      try {
        setIsLoading(true)
        setFetchError(null)

        // Parallel calls to minimize latency
        const [devicesRes, warningsRes] = await Promise.all([
          apiClient.get("/api/devices", { params: { extended: true } }),
          apiClient.get("/api/devices/health-warnings"),
        ])

        const devices = devicesRes.data?.devices ?? []
        const warnings: HealthWarning[] = warningsRes.data ?? []

        // Build nodeId → numWarnings map for O(1) cross-reference
        const warningsMap: Record<string, number> = {}
        warnings.forEach((w) => {
          warningsMap[w.id] = w.numWarnings
        })

        // Map devices (alertsEnabled=false by default)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const mappedNodes = devices.map((d: any) => mapExtendedDevice(d, warningsMap))

        // Fetch alert configurations in parallel (one per node)
        const alertResults = await Promise.allSettled(
          mappedNodes.map((node) =>
            apiClient
              .get(`/api/devices/${node.nodeId}/alerts`)
              .then((r) => ({ nodeId: node.nodeId, isEnabled: r.data.is_enabled as boolean }))
          )
        )

        const alertsMap: Record<string, boolean> = {}
        alertResults.forEach((result) => {
          if (result.status === "fulfilled") {
            alertsMap[result.value.nodeId] = result.value.isEnabled
          }
        })

        setNodes(mappedNodes.map((node) => ({ ...node, alertsEnabled: alertsMap[node.nodeId] ?? false })))
      } catch (err) {
        console.error("Error fetching node health:", err)
        setFetchError("Could not load node health data. Check your connection.")
      } finally {
        setIsLoading(false)
      }
    }
    fetchNodes()
  }, [])

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Card key={idx} className="flex flex-col border border-border bg-card text-card-foreground shadow-sm">
            {/* Header Skeleton */}
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-4 rounded-full" />
            </CardHeader>

            {/* Content Skeleton */}
            <CardContent className="flex flex-col gap-4 pt-2 flex-1">
              {/* System and version */}
              <div className="flex flex-col gap-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>

              {/* DERP latencies */}
              <div className="flex flex-col gap-1">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-full" />
              </div>

              {/* Key expiry */}
              <Skeleton className="h-4 w-1/2" />

              {/* Alerts (large block) */}
              <Skeleton className="h-10 w-full" />
            </CardContent>

            {/* Footer Skeleton */}
            <div>
              <Separator />
              <CardFooter className="pt-3 pb-3 flex justify-end">
                <Skeleton className="h-10 w-32" />
              </CardFooter>
            </div>
          </Card>
        ))}
      </div>
    )
  }

  if (fetchError) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-2 text-center">
          <AlertTriangle className="w-8 h-8 text-destructive" />
          <p className="text-sm font-medium text-destructive">{fetchError}</p>
        </div>
      </div>
    )
  }

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        {t('nodeHealth.noNodes')}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {nodes.map((node) => (
        <NodeCard key={node.nodeId || node.hostname} node={node} t={t} />
      ))}
    </div>
  )
}

