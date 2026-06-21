import { useState, useEffect, useRef, useCallback } from "react"
import { useTranslation } from "react-i18next"
import { apiClient } from "@/api/axios"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Loader2, ChevronsUpDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface TailnetUser {
  loginName: string
  displayName: string
}

interface AddUserDialogProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (newUser: { id: number; email: string; role: string; created_at: string }) => void
}

export function AddUserDialog({ isOpen, onClose, onSuccess }: AddUserDialogProps) {
  const { t } = useTranslation()

  // Form state
  const [email, setEmail] = useState("")
  const [role, setRole] = useState("viewer")
  const [isLoading, setIsLoading] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; role?: string }>({})

  // Autocomplete state
  const [tailnetUsers, setTailnetUsers] = useState<TailnetUser[]>([])
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Fetch tailnet users once when dialog opens
  useEffect(() => {
    if (!isOpen) return
    apiClient
      .get<{ users: TailnetUser[] }>("/api/integrations/tailscale/users")
      .then((res) => setTailnetUsers(res.data.users ?? []))
      .catch(() => {
        // Suggestions unavailable — field still works as a regular input
      })
  }, [isOpen])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const filteredUsers = tailnetUsers.filter((u) => {
    const q = email.toLowerCase()
    return (
      u.loginName.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q)
    )
  })

  const showDropdown = dropdownOpen && filteredUsers.length > 0

  const handleEmailChange = (value: string) => {
    setEmail(value)
    setDropdownOpen(true)
    if (errors.email) setErrors({ ...errors, email: undefined })
  }

  const handleSuggestionClick = (loginName: string) => {
    setEmail(loginName)
    setDropdownOpen(false)
    if (errors.email) setErrors({ ...errors, email: undefined })
    inputRef.current?.focus()
  }

  const validateForm = useCallback(() => {
    const newErrors: { email?: string; role?: string } = {}
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!email.trim()) {
      newErrors.email = t("whitelistSettings.errorEmailRequired")
    } else if (!emailRegex.test(email)) {
      newErrors.email = t("whitelistSettings.errorEmailInvalid")
    }
    if (!role) newErrors.role = t("whitelistSettings.errorRoleRequired")
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }, [email, role, t])

  const handleSave = async () => {
    if (!validateForm()) return
    try {
      setIsLoading(true)
      const response = await apiClient.post("/api/users", { email: email.trim(), role })
      toast.success(`${email} ${t("whitelistSettings.addedToWhitelist")}`)
      onSuccess(response.data)
      handleClose()
    } catch (error: any) {
      const msg = error.response?.data?.detail || t("whitelistSettings.errorAddFailed")
      toast.error(msg)
      if (msg.toLowerCase().includes("already")) setErrors({ email: msg })
    } finally {
      setIsLoading(false)
    }
  }

  const handleClose = () => {
    if (isLoading) return
    setEmail("")
    setRole("viewer")
    setErrors({})
    setDropdownOpen(false)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("whitelistSettings.addUser")}</DialogTitle>
          <DialogDescription>
            {t("whitelistSettings.addUserDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Email field with autocomplete */}
          <div className="space-y-2">
            <label htmlFor="add-email" className="text-sm font-medium">
              {t("whitelistSettings.userEmail")}
            </label>

            <div ref={containerRef} className="relative">
              {/* Input + icono */}
              <div className="relative">
                <Input
                  ref={inputRef}
                  id="add-email"
                  type="email"
                  placeholder="user@example.com"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  onFocus={() => setDropdownOpen(true)}
                  disabled={isLoading}
                  autoComplete="off"
                  className={cn(
                    "pr-8",
                    errors.email && "border-red-500 focus-visible:ring-red-500"
                  )}
                />
                {tailnetUsers.length > 0 && (
                  <ChevronsUpDown
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none"
                  />
                )}
              </div>

              {/* Dropdown de sugerencias */}
              {showDropdown && (
                <ul
                  role="listbox"
                  className={cn(
                    "absolute z-50 mt-1 w-full rounded-md border border-border",
                    "bg-popover/95 backdrop-blur-sm shadow-lg",
                    "max-h-52 overflow-y-auto py-1"
                  )}
                >
                  {filteredUsers.map((u) => (
                    <li
                      key={u.loginName}
                      role="option"
                      aria-selected={email === u.loginName}
                      onMouseDown={(e) => {
                        // mousedown fires before the input loses focus
                        e.preventDefault()
                        handleSuggestionClick(u.loginName)
                      }}
                      className={cn(
                        "flex flex-col px-3 py-2 cursor-pointer select-none",
                        "text-sm hover:bg-accent hover:text-accent-foreground",
                        email === u.loginName && "bg-accent/50"
                      )}
                    >
                      <span className="font-medium">{u.loginName}</span>
                      {u.displayName && u.displayName !== u.loginName && (
                        <span className="text-xs text-muted-foreground">{u.displayName}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {errors.email && (
              <p className="text-xs text-red-500">{errors.email}</p>
            )}
          </div>

          {/* Role selector */}
          <div className="space-y-2">
            <label htmlFor="add-role" className="text-sm font-medium">
              {t("whitelistSettings.userRole")}
            </label>
            <Select value={role} onValueChange={setRole} disabled={isLoading}>
              <SelectTrigger
                id="add-role"
                className={errors.role ? "border-red-500" : ""}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="viewer">Viewer</SelectItem>
              </SelectContent>
            </Select>
            {errors.role && (
              <p className="text-xs text-red-500">{errors.role}</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            {t("whitelistSettings.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("whitelistSettings.addingUser")}
              </>
            ) : (
              t("whitelistSettings.addUser")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
