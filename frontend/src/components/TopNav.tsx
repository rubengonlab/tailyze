// frontend/src/components/TopNav.tsx
import { Activity, Network, FileText, Settings, ShieldCheck, MonitorSmartphone, LogOut } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useState } from "react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { apiClient, TOKEN_KEY } from "@/api/axios"

interface User {
  email: string
  role: string
}

interface TopNavProps {
  user: User
  activeSection: string
  onSectionChange: (section: string) => void
  googleAuthEnabled: boolean
}

function getAvatarInitials(email: string): string {
  const parts = email.split("@")[0].split(".")
  if (parts.length > 1) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return email.substring(0, 2).toUpperCase()
}

function generateColorFromEmail(email: string): string {
  // Generate a simple but consistent hash from the email
  let hash = 0
  for (let i = 0; i < email.length; i++) {
    const char = email.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32-bit integer
  }

  // Map the hash to a 0-360 range for the HSL hue
  const hue = Math.abs(hash) % 360

  // Fixed saturation and lightness for a professional look
  // Saturation: 65% (vibrant but not aggressive)
  // Lightness: 45% (dark enough to stay readable with white text)
  return `hsl(${hue}, 65%, 45%)`
}

function formatRole(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1)
}

export function TopNav({ user, activeSection, onSectionChange, googleAuthEnabled }: TopNavProps) {
  const { t } = useTranslation()
  const initials = getAvatarInitials(user.email)
  const avatarColor = generateColorFromEmail(user.email)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)

  const handleLogout = async () => {
    try {
      await apiClient.post("/api/auth/logout")
    } catch {
      // If the backend fails, clear the local session anyway
    } finally {
      localStorage.removeItem(TOKEN_KEY)
      window.location.href = "/login"
    }
  }

  const navItems = [
    { id: "devices", label: t('topNav.devices'), icon: MonitorSmartphone },
    { id: "network", label: t('topNav.network'), icon: Network },
    { id: "health", label: t('topNav.health'), icon: Activity },
    { id: "logs", label: t('topNav.logs'), icon: FileText },
    { id: "settings", label: t('topNav.settings'), icon: Settings },
  ]

  return (
    <>
    <nav className="border-b border-border bg-background">
      <div className="flex h-28 items-center px-6 max-w-7xl mx-auto">

        {/* Logo / Title (Left) */}
        <div className="flex items-center gap-3">
          <img
            src="/tailyze-text.svg"
            alt="Tailyze"
            className="h-24 w-auto"
          />
        </div>
        <div className="ml-8"></div>

        {/* Navigation Links (Center) */}
        <div className="flex items-center space-x-6 text-base font-medium">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeSection === item.id
            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className={`flex items-center gap-2 transition-colors ${
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </button>
            )
          })}
        </div>

        {/* User Profile (Right) */}
        <div className="ml-auto flex items-center space-x-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 transition-transform hover:scale-110">
                <Avatar className="h-11 w-11">
                  <AvatarFallback
                    style={{ backgroundColor: avatarColor }}
                    className="text-white font-semibold text-base"
                  >
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-default">
                <span className="text-muted-foreground">{t('topNav.role')}:</span>
                <span className="ml-2 font-bold text-primary">{formatRole(user.role)}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* Secure connection info block */}
              <div className="p-2 px-3 text-xs text-muted-foreground bg-muted/50 rounded-md m-1">
                <p className="font-semibold mb-1 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-green-500" />
                  {t('topNav.secureConnection')}
                </p>
                <p>{t('topNav.secureConnectionDesc')}</p>
                <p className="mt-1 opacity-70">{t('topNav.disconnectDesc')}</p>
              </div>

              {googleAuthEnabled && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setLogoutDialogOpen(true)}
                    className="cursor-pointer gap-2 text-red-500 hover:bg-red-500/10 focus:bg-red-500/10 focus:text-red-500"
                  >
                    <LogOut className="w-4 h-4" />
                    {t('auth.logout')}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

      </div>
    </nav>

    <Dialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LogOut className="w-5 h-5 text-red-500" />
            {t('auth.logoutConfirmTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('auth.logoutConfirmDesc')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => setLogoutDialogOpen(false)}
          >
            {t('auth.logoutCancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={handleLogout}
          >
            {t('auth.logout')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  )
}