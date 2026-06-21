import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Bell, HelpCircle, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { apiClient } from "@/api/axios"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AlertConfig {
  is_enabled: boolean
  ntfy_topic: string
  latency_threshold_ms: number
  key_expiry_days: number
  notify_offline: boolean
  notify_updates: boolean
}

interface NodeAlertsModalProps {
  isOpen: boolean
  onClose: () => void
  nodeId: string
  nodeName?: string
  onSaved?: (isEnabled: boolean) => void
}

const DEFAULT_CONFIG: AlertConfig = {
  is_enabled: false,
  ntfy_topic: "",
  latency_threshold_ms: 150,
  key_expiry_days: 15,
  notify_offline: true,
  notify_updates: true,
}

// ---------------------------------------------------------------------------
// Sub-component: Toggle row (label + description on left, Switch on right)
// ---------------------------------------------------------------------------

interface ToggleRowProps {
  label: string
  description: string
  checked: boolean
  onCheckedChange: (v: boolean) => void
  disabled?: boolean
  id: string
}

function ToggleRow({ label, description, checked, onCheckedChange, disabled, id }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-0.5 flex-1">
        <label htmlFor={id} className="text-sm font-medium cursor-pointer">
          {label}
        </label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function NodeAlertsModal({ isOpen, onClose, nodeId, nodeName, onSaved }: NodeAlertsModalProps) {
  const { t } = useTranslation()

  const [form, setForm] = useState<AlertConfig>(DEFAULT_CONFIG)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [topicError, setTopicError] = useState(false)

  // Load config from API when the modal opens
  useEffect(() => {
    if (!isOpen || !nodeId) return

    const fetchConfig = async () => {
      setIsLoading(true)
      try {
        const response = await apiClient.get<AlertConfig & { node_id: string }>(
          `/api/devices/${nodeId}/alerts`
        )
        const { node_id: _omit, ...config } = response.data
        setForm({
          ...config,
          ntfy_topic: config.ntfy_topic ?? "",
        })
      } catch {
        // On error, keep defaults — the user can still configure from scratch
        setForm(DEFAULT_CONFIG)
      } finally {
        setIsLoading(false)
      }
    }

    fetchConfig()
  }, [isOpen, nodeId])

  const handleSave = async () => {
    if (form.is_enabled && !form.ntfy_topic.trim()) {
      setTopicError(true)
      return
    }
    setIsSaving(true)
    try {
      await apiClient.put(`/api/devices/${nodeId}/alerts`, {
        ...form,
        ntfy_topic: form.ntfy_topic || null,
      })
      toast.success(t("nodeAlertsModal.saveSuccess"))
      onSaved?.(form.is_enabled)
      onClose()
    } catch (error: any) {
      const detail = error.response?.data?.detail
      toast.error(detail ?? t("nodeAlertsModal.saveError"))
    } finally {
      setIsSaving(false)
    }
  }

  const set = <K extends keyof AlertConfig>(key: K, value: AlertConfig[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  // Fields below the master toggle are interactive only when alerts are enabled
  const fieldsDisabled = !form.is_enabled

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            {t("nodeAlertsModal.title")}
            {nodeName && (
              <span className="font-normal text-muted-foreground">— {nodeName}</span>
            )}
          </DialogTitle>
        </DialogHeader>

        {/* ---------------------------------------------------------------- */}
        {/* Body                                                              */}
        {/* ---------------------------------------------------------------- */}
        {isLoading ? (
          <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">{t("nodeAlertsModal.loading")}</span>
          </div>
        ) : (
          <div className="space-y-5 py-2">

            {/* Master toggle */}
            <ToggleRow
              id="is_enabled"
              label={t("nodeAlertsModal.enableAlerts")}
              description={t("nodeAlertsModal.enableAlertsDesc")}
              checked={form.is_enabled}
              onCheckedChange={(v) => set("is_enabled", v)}
            />

            <Separator />

            {/* Rest of the form — visually disabled when is_enabled=false */}
            <div
              className={cn(
                "space-y-5 transition-opacity duration-200",
                fieldsDisabled && "opacity-40 pointer-events-none select-none"
              )}
            >
              {/* ntfy Topic */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="ntfy_topic" className="text-sm font-medium">
                    {t("nodeAlertsModal.ntfyTopic")}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowHelp((v) => !v)}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={t("nodeAlertsModal.helpTitle")}
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                </div>
                <Input
                  id="ntfy_topic"
                  placeholder={t("nodeAlertsModal.ntfyTopicPlaceholder")}
                  value={form.ntfy_topic}
                  onChange={(e) => {
                    set("ntfy_topic", e.target.value)
                    if (topicError) setTopicError(false)
                  }}
                  disabled={fieldsDisabled}
                  className={cn(topicError && "border-destructive focus-visible:ring-destructive")}
                />
                {topicError ? (
                  <p className="text-xs text-destructive">
                    {t("nodeAlertsModal.ntfyTopicRequired")}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t("nodeAlertsModal.ntfyTopicDesc")}
                  </p>
                )}
                {showHelp && (
                  <div className="rounded-md border bg-muted/50 p-3 text-xs space-y-2">
                    <p className="font-medium text-foreground">{t("nodeAlertsModal.helpTitle")}</p>
                    <ol className="space-y-1.5 list-decimal list-inside text-muted-foreground">
                      <li>{t("nodeAlertsModal.helpStep1")}</li>
                      <li>{t("nodeAlertsModal.helpStep2")}</li>
                      <li>{t("nodeAlertsModal.helpStep3", { host: window.location.hostname })}</li>
                      <li>{t("nodeAlertsModal.helpStep4")}</li>
                    </ol>
                  </div>
                )}
              </div>

              <Separator />

              {/* Notification toggles */}
              <div className="space-y-4">
                <ToggleRow
                  id="notify_offline"
                  label={t("nodeAlertsModal.notifyOffline")}
                  description={t("nodeAlertsModal.notifyOfflineDesc")}
                  checked={form.notify_offline}
                  onCheckedChange={(v) => set("notify_offline", v)}
                  disabled={fieldsDisabled}
                />
                <ToggleRow
                  id="notify_updates"
                  label={t("nodeAlertsModal.notifyUpdates")}
                  description={t("nodeAlertsModal.notifyUpdatesDesc")}
                  checked={form.notify_updates}
                  onCheckedChange={(v) => set("notify_updates", v)}
                  disabled={fieldsDisabled}
                />
              </div>

              <Separator />

              {/* Threshold inputs */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="latency_threshold" className="text-sm font-medium">
                    {t("nodeAlertsModal.latencyThreshold")}
                  </label>
                  <Input
                    id="latency_threshold"
                    type="number"
                    min={1}
                    step={1}
                    value={form.latency_threshold_ms}
                    onChange={(e) => set("latency_threshold_ms", Math.trunc(Number(e.target.value)) || 1)}
                    disabled={fieldsDisabled}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("nodeAlertsModal.latencyThresholdDesc")}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="key_expiry_days" className="text-sm font-medium">
                    {t("nodeAlertsModal.keyExpiryDays")}
                  </label>
                  <Input
                    id="key_expiry_days"
                    type="number"
                    min={1}
                    step={1}
                    value={form.key_expiry_days}
                    onChange={(e) => set("key_expiry_days", Math.trunc(Number(e.target.value)) || 1)}
                    disabled={fieldsDisabled}
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("nodeAlertsModal.keyExpiryDaysDesc")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Footer                                                            */}
        {/* ---------------------------------------------------------------- */}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving || isLoading}>
            {t("nodeAlertsModal.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={isSaving || isLoading}>
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("nodeAlertsModal.saving")}
              </>
            ) : (
              t("nodeAlertsModal.save")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
