import { useState, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { HelpCircle } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { apiClient } from "@/api/axios"

interface NodeOption {
  id: string
  name: string
  hasData: boolean
  os?: string
}

/**
 * Checks if the OS supports metric scraping and Health Warning evaluation.
 */
const supportsMetrics = (os: string | undefined): boolean => {
  return os ? ['linux', 'windows', 'macos'].includes(os.toLowerCase()) : false
}


const DEFAULT_RANGE = "now-12h"

function MetricsCardSkeleton() {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <Skeleton className="w-36 h-9 flex-shrink-0 rounded-md" />
        </div>
      </CardHeader>
      <CardContent className="p-0 overflow-hidden">
        <Skeleton className="w-full h-80" />
      </CardContent>
    </Card>
  )
}

function MetricsCard({
  title,
  description,
  tooltip,
  dashboardUid,
  dashboardSlug,
  nodeId,
  panelId = 1,
  globalRange,
  os,
  timeRanges,
  iframeHeight = 300,
}: {
  title: string
  description: string
  tooltip: string
  dashboardUid: string
  dashboardSlug: string
  nodeId: string
  panelId?: number
  globalRange: string | null
  os?: string
  timeRanges: Array<{ label: string; value: string }>
  iframeHeight?: number
}) {
  const [timeRange, setTimeRange] = useState(DEFAULT_RANGE)

  // When the global selector changes, sync this panel
  useEffect(() => {
    if (globalRange !== null) {
      setTimeRange(globalRange)
    }
  }, [globalRange])

  const src = `/grafana/d-solo/${dashboardUid}/${dashboardSlug}?orgId=1&var-id_nodo=${nodeId}&from=${timeRange}&to=now&theme=dark&panelId=${panelId}`

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-1.5">
              <CardTitle className="text-base">{title}</CardTitle>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help flex-shrink-0" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    <p>{tooltip}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <CardDescription className="text-xs mt-0.5">{description}</CardDescription>
          </div>
          {supportsMetrics(os) && (
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-36 h-7 text-xs shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {timeRanges.map((r) => (
                  <SelectItem key={r.value} value={r.value} className="text-xs">
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0 overflow-hidden">
        {supportsMetrics(os) ? (
          <iframe
            key={src}
            src={src}
            width="100%"
            height={iframeHeight}
            frameBorder="0"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-80 flex items-center justify-center bg-muted/30">
            <Badge variant="secondary">Metrics not supported on this os</Badge>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function MetricsDashboard() {
  const { t } = useTranslation()
  const [nodes, setNodes] = useState<NodeOption[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string>("")
  const [isLoadingNodes, setIsLoadingNodes] = useState(true)
  // null = no active sync, string = range just applied globally
  const [globalRange, setGlobalRange] = useState<string | null>(null)
  // Independent visual state so the selector shows the last selected value
  const [globalRangeDisplay, setGlobalRangeDisplay] = useState<string>("")

  const timeRanges = [
    { label: t('metricsDashboard.last5min'), value: "now-5m" },
    { label: t('metricsDashboard.last15min'), value: "now-15m" },
    { label: t('metricsDashboard.last30min'), value: "now-30m" },
    { label: t('metricsDashboard.last1h'), value: "now-1h" },
    { label: t('metricsDashboard.last3h'), value: "now-3h" },
    { label: t('metricsDashboard.last6h'), value: "now-6h" },
    { label: t('metricsDashboard.last12h'), value: "now-12h" },
    { label: t('metricsDashboard.last24h'), value: "now-24h" },
    { label: t('metricsDashboard.last2d'), value: "now-2d" },
    { label: t('metricsDashboard.last7d'), value: "now-7d" },
  ]

  useEffect(() => {
    const fetchNodes = async () => {
      try {
        const res = await apiClient.get("/api/devices")
        const mapped: NodeOption[] = res.data.devices.map((device: {
          nodeId?: string; id?: string; hostname?: string; name?: string; connectedToControl?: boolean; os?: string
        }) => ({
          id: device.nodeId ?? device.id ?? "",
          name: device.hostname ?? device.name ?? device.nodeId ?? device.id ?? "Unknown",
          hasData: device.connectedToControl ?? false,
          os: device.os,
        }))
        setNodes(mapped)
        if (mapped.length > 0) setSelectedNodeId(mapped[0].id)
      } catch (err) {
        console.error("Error fetching nodes:", err)
      } finally {
        setIsLoadingNodes(false)
      }
    }
    fetchNodes()
  }, [])

  // When a global range is selected, it propagates to all panels and then resets
  // so individual panels can change freely again
  const handleGlobalRange = (value: string) => {
    setGlobalRangeDisplay(value)
    setGlobalRange(value)
    setTimeout(() => setGlobalRange(null), 0)
  }

  const selectedNode = nodes.find((node) => node.id === selectedNodeId)
  const selectedNodeName = selectedNode?.name || "Unknown node"

  const panels = [
    { title: t('metricsDashboard.droppedPackets'),       description: `${t('metricsDashboard.droppedPacketsDesc')} ${selectedNodeName}`,       tooltip: t('metricsDashboard.droppedPacketsTooltip'),       uid: "dropped_packets_db",  slug: "dropped-packets"       },
    { title: t('metricsDashboard.inboundBytes'),         description: `${t('metricsDashboard.inboundBytesDesc')} ${selectedNodeName}`,         tooltip: t('metricsDashboard.inboundBytesTooltip'),         uid: "inbound_bytes_db",    slug: "inbound-bytes"         },
    { title: t('metricsDashboard.outboundBytes'),        description: `${t('metricsDashboard.outboundBytesDesc')} ${selectedNodeName}`,        tooltip: t('metricsDashboard.outboundBytesTooltip'),        uid: "outbound_bytes_db",   slug: "outbound-bytes"        },
    { title: t('metricsDashboard.inboundPackets'),       description: `${t('metricsDashboard.inboundPacketsDesc')} ${selectedNodeName}`,       tooltip: t('metricsDashboard.inboundPacketsTooltip'),       uid: "inbound_packets_db",  slug: "inbound-packets"       },
    { title: t('metricsDashboard.outboundPackets'),      description: `${t('metricsDashboard.outboundPacketsDesc')} ${selectedNodeName}`,      tooltip: t('metricsDashboard.outboundPacketsTooltip'),      uid: "outbound_packets_db", slug: "outbound-packets"      },
    { title: t('metricsDashboard.trafficDistribution'), description: `${t('metricsDashboard.trafficDistributionDesc')} ${selectedNodeName}`, tooltip: t('metricsDashboard.trafficDistributionTooltip'), uid: "piechart_traffic_db", slug: "piechart-traffic-types" },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('metricsDashboard.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('metricsDashboard.description')}</p>
        </div>

        <div className="flex items-end gap-3 flex-shrink-0">
          {/* Node selector */}
          <div className="w-44">
            <label className="text-sm font-medium mb-2 block">{t('metricsDashboard.selectNode')}</label>
            <Select
              value={selectedNodeId}
              onValueChange={setSelectedNodeId}
              disabled={isLoadingNodes || nodes.length === 0}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={isLoadingNodes ? "Loading..." : "Select a node"}>
                  {selectedNode && (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${selectedNode.hasData ? "bg-green-500" : "bg-muted-foreground/30"}`} />
                      <span className="truncate">{selectedNode.name}</span>
                    </div>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {nodes.map((node) => (
                  <SelectItem key={node.id} value={node.id}>
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${node.hasData ? "bg-green-500" : "bg-muted-foreground/30"}`} />
                      <span className="truncate max-w-[180px]">{node.name}</span>
                      {!node.hasData && <span className="text-xs text-muted-foreground ml-1 flex-shrink-0">(offline)</span>}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Global time selector */}
          <div className="w-36 flex-shrink-0">
            <label className="text-sm font-medium mb-2 block">{t('metricsDashboard.selectTimeRange')}</label>
            <Select value={globalRangeDisplay} onValueChange={handleGlobalRange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Sync all..." />
              </SelectTrigger>
              <SelectContent align="end">
                {timeRanges.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Offline warning */}
      {selectedNode && !selectedNode.hasData && (
        <div className="flex items-center gap-3 rounded-lg border border-yellow-200 bg-yellow-50 dark:border-yellow-900 dark:bg-yellow-950/30 px-4 py-3 text-sm text-yellow-800 dark:text-yellow-400">
          <span className="text-base">⚠️</span>
          <div>
            <span className="font-medium">{selectedNodeName}</span> {t('metricsDashboard.offlineWarning')}.
            <span className="text-yellow-700 dark:text-yellow-500 ml-1">
              {t('metricsDashboard.metricsOnlineOnly')}
            </span>
          </div>
        </div>
      )}

      {/* Panels grid */}
      {isLoadingNodes ? (
        // Show 5 skeleton cards while loading
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <MetricsCardSkeleton key={i} />
          ))}
        </div>
      ) : selectedNodeId ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {panels.map((panel) => (
            <MetricsCard
              key={panel.uid}
              title={panel.title}
              description={panel.description}
              tooltip={panel.tooltip}
              dashboardUid={panel.uid}
              dashboardSlug={panel.slug}
              nodeId={selectedNodeId}
              globalRange={globalRange}
              os={selectedNode?.os}
              timeRanges={timeRanges}
            />
          ))}
        </div>
      ) : null}

      {/* Empty state */}
      {!isLoadingNodes && nodes.length === 0 && (
        <Card>
          <CardContent className="flex items-center justify-center h-40 text-muted-foreground">
            No devices found in the network.
          </CardContent>
        </Card>
      )}
    </div>
  )
}

