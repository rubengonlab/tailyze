import { Search, ArrowUpDown, ArrowUp, ArrowDown, Copy, ChevronDown, ExternalLink, Loader2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ReactNode, useState, useEffect, useMemo } from "react"
import { apiClient } from "@/api/axios"

interface Device {
  id?: string
  nodeId?: string
  name?: string
  hostname?: string
  user?: string
  os?: string
  clientVersion?: string
  addresses?: string[]
  tags?: string[]
  authorized?: boolean
  isExternal?: boolean
  updateAvailable?: boolean
  blocksIncomingConnections?: boolean
  created?: string
  lastSeen?: string
  expires?: string
  connectedToControl?: boolean
}

interface SortConfig {
  key: "hostname" | "owner" | "created" | "lastSeen" | null
  direction: "asc" | "desc"
}

function SortableTableHead({
  children,
  sortKey,
  sortConfig,
  onSort,
  tooltip,
}: {
  children: ReactNode
  sortKey: SortConfig["key"]
  sortConfig: SortConfig
  onSort: (key: SortConfig["key"]) => void
  tooltip: string
}) {
  const isActive = sortConfig.key === sortKey
  const isAsc = sortConfig.direction === "asc"

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TableHead
          onClick={() => onSort(sortKey)}
          className="cursor-pointer hover:bg-muted/50 transition-colors select-none"
        >
          <div className="flex items-center gap-2">
            {children}
            {!isActive && <ArrowUpDown className="h-4 w-4 text-muted-foreground/40" />}
            {isActive && isAsc && <ArrowUp className="h-4 w-4 text-foreground" />}
            {isActive && !isAsc && <ArrowDown className="h-4 w-4 text-foreground" />}
          </div>
        </TableHead>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  )
}

function SimpleTableHead({
  children,
  tooltip,
}: {
  children: ReactNode
  tooltip: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TableHead className="select-none">
          <div className="flex items-center gap-2">
            {children}
          </div>
        </TableHead>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  )
}

function AddressDropdown({
  addresses,
  domainName,
  onCopyAddress,
}: {
  addresses?: string[]
  domainName?: string
  onCopyAddress: (address: string) => void
}) {
  const [isOpen, setIsOpen] = useState(false)

  // Combine IP address + domain name
  const items = [
    ...(domainName ? [{ type: "domain", value: domainName }] : []),
    ...(addresses || []).map((addr) => ({ type: "address", value: addr })),
  ]

  if (items.length === 0) {
    return <span className="text-muted-foreground text-sm">No addresses</span>
  }

  const displayLabel = items[0].value

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1 text-sm rounded border border-border bg-muted/30 hover:bg-muted/50 transition-colors"
      >
        <span className="truncate max-w-[200px]">{displayLabel}</span>
        <ChevronDown
          className={`h-4 w-4 transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 mt-2 w-max max-w-96 bg-background border border-border rounded shadow-lg z-10">
          {items.map((item) => (
            <div
              key={`${item.type}-${item.value}`}
              className="px-4 py-2 text-sm hover:bg-muted/50 cursor-pointer transition-colors flex items-center justify-between gap-3 group"
            >
              <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                <span className="truncate">{item.value}</span>
                {item.type === "domain" && (
                  <span className="text-xs text-muted-foreground/70">Tailscale Domain</span>
                )}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onCopyAddress(item.value)
                }}
                className="opacity-100 flex-shrink-0"
              >
                <Copy className="h-3 w-3 text-muted-foreground hover:text-foreground" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function getStateVariant(device: Device) {
  if (!device.authorized) return "destructive"
  if (!device.connectedToControl) return "secondary"
  return "default"
}

function getStateLabel(device: Device, t: (key: string) => string) {
  if (!device.authorized) return t('deviceList.unauthorized_status')
  if (!device.connectedToControl) return t('deviceList.offline_status')
  return t('deviceList.online_status')
}

function formatDate(dateString?: string): string {
  if (!dateString) return ""
  const date = new Date(dateString)
  const day = String(date.getDate()).padStart(2, "0")
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const year = date.getFullYear()
  return `${day}/${month}/${year}`
}

export function DeviceList() {
  const { t } = useTranslation()
  const [searchQuery, setSearchQuery] = useState("")
  const [devices, setDevices] = useState<Device[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: null, direction: "asc" })
  const [isOpeningAdmin, setIsOpeningAdmin] = useState(false)

  useEffect(() => {
    const fetchDevices = async () => {
      try {
        setIsLoading(true)
        setError(null)

        const response = await apiClient.get("/api/devices")

        if (response.data && response.data.devices) {
          setDevices(response.data.devices)
        } else {
          setError("Invalid response format from backend")
        }
      } catch (err: any) {
        let errorMessage = "Failed to load devices"
        if (err.response?.status === 403) {
          errorMessage = "Forbidden: You don't have permission"
        } else if (err.response?.status === 404) {
          errorMessage = "Endpoint not found: /api/devices"
        } else if (err.response?.data?.detail) {
          errorMessage = `Backend error: ${err.response.data.detail}`
        } else if (err.message) {
          errorMessage = `Error: ${err.message}`
        }

        setError(errorMessage)
      } finally {
        setIsLoading(false)
      }
    }

    fetchDevices()
  }, [])

  const filteredAndSortedDevices = useMemo(() => {
    // Phase 1: Generic ultra-fast filtering
    let filtered = devices.filter((device) => {
      if (!searchQuery.trim()) return true

      const query = searchQuery.toLowerCase()

      // Convert dates to uniform DD/MM/YYYY format
      const createdDate = formatDate(device.created)
      const lastSeenDate = formatDate(device.lastSeen)

      // Build a combined string with all device fields
      const combinedText = [
        device.hostname || device.name || "",
        device.name || "", // Tailscale domain name
        device.user || "",
        device.os || "",
        getStateLabel(device, t),
        (device.addresses || []).join(" "),
        createdDate,
        lastSeenDate,
        device.clientVersion || "",
      ]
        .join(" ")
        .toLowerCase()

      // Generic search on the combined string
      return combinedText.includes(query)
    })

    // Phase 2: Sort the filtered array
    if (!sortConfig.key) return filtered

    return [...filtered].sort((a, b) => {
      let valueA: string | number = ""
      let valueB: string | number = ""

      switch (sortConfig.key) {
        case "hostname":
          valueA = a.hostname || a.name || ""
          valueB = b.hostname || b.name || ""
          return sortConfig.direction === "asc"
            ? (valueA as string).localeCompare(valueB as string)
            : (valueB as string).localeCompare(valueA as string)

        case "owner":
          valueA = a.user || ""
          valueB = b.user || ""
          return sortConfig.direction === "asc"
            ? (valueA as string).localeCompare(valueB as string)
            : (valueB as string).localeCompare(valueA as string)

        case "created":
          valueA = a.created ? new Date(a.created).getTime() : 0
          valueB = b.created ? new Date(b.created).getTime() : 0
          return sortConfig.direction === "asc"
            ? (valueA as number) - (valueB as number)
            : (valueB as number) - (valueA as number)

        case "lastSeen":
          valueA = a.lastSeen ? new Date(a.lastSeen).getTime() : 0
          valueB = b.lastSeen ? new Date(b.lastSeen).getTime() : 0
          return sortConfig.direction === "asc"
            ? (valueA as number) - (valueB as number)
            : (valueB as number) - (valueA as number)

        default:
          return 0
      }
    })
  }, [devices, searchQuery, sortConfig])

  const handleSort = (key: SortConfig["key"]) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }))
  }

  const handleCopy = (text: string, type: string) => {
    // Try navigator.clipboard (modern)
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => {
          toast.success(`${type} ${t('deviceList.copyToClipboard')}: ${text}`)
        })
        .catch(() => {
          toast.error(`${t('deviceList.errorCopying')} ${type}`)
        })
    } else {
      // Fallback: use document.execCommand (legacy but compatible)
      try {
        const textarea = document.createElement("textarea")
        textarea.value = text
        textarea.style.position = "fixed"
        textarea.style.opacity = "0"
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand("copy")
        document.body.removeChild(textarea)
        toast.success(`${type} ${t('deviceList.copyToClipboard')}: ${text}`)
      } catch {
        toast.error(`${t('deviceList.errorCopying')} ${type}`)
      }
    }
  }

  const handleOpenAdminPanel = async () => {
    try {
      setIsOpeningAdmin(true)
      const response = await apiClient.get("/api/config/admin-url")
      const { url } = response.data

      if (url) {
        window.open(url, "_blank")
      } else {
        toast.error("No admin URL provided by the server")
      }
    } catch (err: any) {
      let errorMessage = "Failed to open admin panel"
      if (err.response?.data?.detail) {
        errorMessage = err.response.data.detail
      } else if (err.message) {
        errorMessage = err.message
      }
      toast.error(errorMessage)
    } finally {
      setIsOpeningAdmin(false)
    }
  }

  const totalCount = devices.length
  const onlineCount = devices.filter((d) => d.connectedToControl === true).length

  // TODO: Implement filtering logic based on searchValue

  if (isLoading) {
    return (
      <div className="bg-background border border-border rounded-lg overflow-hidden p-6 flex items-center justify-center min-h-96">
        <div className="text-center">
          <p className="text-muted-foreground">{t('deviceList.loading')}</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-background border border-border rounded-lg overflow-hidden p-6 flex items-center justify-center min-h-96">
        <div className="text-center">
          <p className="text-destructive">{t('deviceList.error')}: {error}</p>
        </div>
      </div>
    )
  }

  return (
    <TooltipProvider>
      <div className="space-y-4">
        {/* Header with Title, Counters, and Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          {/* Left side: Title and Counters */}
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('deviceList.title')}</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-sm text-muted-foreground">
                {totalCount} {t('deviceList.devices')} &middot; {onlineCount} {t('deviceList.online')}
              </span>
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            </div>
          </div>

          {/* Right side: Search Bar */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('deviceList.search') || "Search devices..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Devices Table */}
        <div className="bg-background border border-border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  sortKey="hostname"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  tooltip={t('deviceList.hostname_tooltip')}
                >
                  {t('deviceList.hostname')}
                </SortableTableHead>
                <SortableTableHead
                  sortKey="owner"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  tooltip={t('deviceList.owner_tooltip')}
                >
                  {t('deviceList.owner')}
                </SortableTableHead>
                <SimpleTableHead tooltip={t('deviceList.addresses_tooltip')}>
                  {t('deviceList.addresses')}
                </SimpleTableHead>
                <SimpleTableHead tooltip={t('deviceList.os_tooltip')}>
                  {t('deviceList.os')}
                </SimpleTableHead>
                <SortableTableHead
                  sortKey="created"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  tooltip={t('deviceList.created_tooltip')}
                >
                  {t('deviceList.created')}
                </SortableTableHead>
                <SortableTableHead
                  sortKey="lastSeen"
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  tooltip={t('deviceList.lastSeen_tooltip')}
                >
                  {t('deviceList.lastSeen')}
                </SortableTableHead>
                <SimpleTableHead tooltip={t('deviceList.status_tooltip')}>
                  {t('deviceList.status')}
                </SimpleTableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSortedDevices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <div className="flex flex-col items-center justify-center py-12 gap-3">
                      <Search className="h-8 w-8 text-muted-foreground/40" />
                      <div className="text-center">
                        <p className="text-sm font-medium text-muted-foreground">
                          {t('deviceList.noDevices')}
                        </p>
                        <p className="text-xs text-muted-foreground/70 mt-1">
                          No results match "{searchQuery}"
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredAndSortedDevices.map((device) => (
                  <TableRow key={device.id || device.nodeId}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{device.hostname || device.name || "Unknown"}</span>
                        <span className="text-xs text-muted-foreground">{device.clientVersion || "-"}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {device.user ? (
                        <div className="flex items-center gap-2">
                          <span>{device.user}</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleCopy(device.user!, "Email")
                            }}
                            className="opacity-100"
                          >
                            <Copy className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                          </button>
                        </div>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell>
                      <AddressDropdown
                        domainName={device.name}
                        addresses={device.addresses?.map(String)}
                        onCopyAddress={(address) => handleCopy(address, "Address")}
                      />
                    </TableCell>
                    <TableCell className="text-sm">{device.os || "-"}</TableCell>
                    <TableCell className="text-sm">
                      {formatDate(device.created) || "-"}
                    </TableCell>
                    <TableCell className="text-sm">
                      {formatDate(device.lastSeen) || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStateVariant(device) as any}>
                        {getStateLabel(device, t)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Admin Panel Button */}
        <div className="flex justify-end">
          <Button
            onClick={handleOpenAdminPanel}
            disabled={isOpeningAdmin}
            variant="outline"
            size="sm"
            className="gap-2"
          >
            {isOpeningAdmin ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ExternalLink className="h-4 w-4" />
            )}
            {t('deviceList.openAdmin')}
          </Button>
        </div>
      </div>
    </TooltipProvider>
  )
}

