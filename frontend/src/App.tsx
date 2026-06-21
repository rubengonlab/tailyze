// frontend/src/App.tsx
import { useState, useEffect } from "react"
import { useAuth } from "./context/AuthContext"
import { TopNav } from "./components/TopNav"
import { DeviceList } from "./components/DeviceList"
import { MetricsDashboard } from "./components/MetricsDashboard"
import { NodeHealth } from "./components/NodeHealth"
import { SettingsLayout } from "./components/SettingsLayout"
import { LogsViewer } from "./components/LogsViewer"
import { AuthLoading } from "./components/AuthLoading"
import { AuthError } from "./components/AuthError"
import { LoginPage } from "./pages/LoginPage"
import { apiClient } from "@/api/axios"
import { buildApiUrl, API_ENDPOINTS } from "@/config/api"
import { LoginErrorPage } from "./pages/LoginErrorPage"
import { useLocation } from "react-router-dom"
import type { VectorNodeOption } from "./components/VectorClientSettings"

function App() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState<boolean | null>(null)

  // Error routes: render before any auth logic
  if (location.pathname === "/login/error" || location.pathname === "/auth/error") {
    return <LoginErrorPage />
  }
  const [activeSection, setActiveSection] = useState(() => {
    const saved = localStorage.getItem("tailyze_active_tab")
    return saved || "devices"
  })
  const [vectorNodes, setVectorNodes] = useState<VectorNodeOption[]>([])

  // Initialize theme on app load
  useEffect(() => {
    const savedTheme = localStorage.getItem("tailyze-theme") || "system"
    const html = document.documentElement

    if (savedTheme === "dark") {
      html.classList.remove("light")
      html.classList.add("dark")
    } else if (savedTheme === "light") {
      html.classList.remove("dark")
      html.classList.add("light")
    } else if (savedTheme === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
      if (prefersDark) {
        html.classList.remove("light")
        html.classList.add("dark")
      } else {
        html.classList.remove("dark")
        html.classList.add("light")
      }
    }
  }, [])

  // Check whether Google OAuth is enabled (once on startup)
  useEffect(() => {
    fetch(buildApiUrl(API_ENDPOINTS.AUTH_CONFIG))
      .then((r) => r.json())
      .then((d) => setGoogleAuthEnabled(d.google_auth_enabled ?? false))
      .catch(() => setGoogleAuthEnabled(false))
  }, [])

  // Persist active section to localStorage when it changes
  useEffect(() => {
    localStorage.setItem("tailyze_active_tab", activeSection)
  }, [activeSection])

  useEffect(() => {
    if (!user) return

    const fetchVectorNodes = async () => {
      try {
        const response = await apiClient.get("/api/devices")
        const rawDevices = Array.isArray(response.data?.devices)
          ? response.data.devices
          : Array.isArray(response.data)
            ? response.data
            : []

        const mappedNodes: VectorNodeOption[] = rawDevices
          .map((device: any) => {
            const addresses: string[] = Array.isArray(device.addresses) ? device.addresses : []
            const preferredIp = addresses.find((ip) => !ip.includes(":")) || addresses[0]

            return {
              id: String(device.nodeId || device.id || ""),
              hostname: String(device.hostname || device.name || "Unknown node"),
              ip: String(preferredIp || ""),
            }
          })
          .filter((node: VectorNodeOption) => node.id && node.ip)

        setVectorNodes(mappedNodes)
      } catch {
        setVectorNodes([])
      }
    }

    fetchVectorNodes()
  }, [user])

  // Wait for AuthContext and auth config to be ready
  if (isLoading || googleAuthEnabled === null) {
    return <AuthLoading />
  }

  // No session: branch based on configuration
  if (!user) {
    if (googleAuthEnabled) {
      return <LoginPage />
    }
    // Classic Zero Trust flow: retry button that triggers /auth/login
    return (
      <AuthError onRetry={() => { window.location.href = buildApiUrl(API_ENDPOINTS.AUTH_LOGIN) }} />
    )
  }

  // Main dashboard
  return (
    <div className="min-h-screen bg-muted/40 font-sans">
      <TopNav user={user} activeSection={activeSection} onSectionChange={setActiveSection} googleAuthEnabled={googleAuthEnabled ?? false} />

      <main className="max-w-7xl mx-auto py-8 px-6">
        {activeSection === "devices" && <DeviceList />}
        {activeSection === "network" && <MetricsDashboard />}
        {activeSection === "health" && <NodeHealth />}
        {activeSection === "logs" && <LogsViewer />}
        {activeSection === "settings" && <SettingsLayout nodes={vectorNodes} />}
      </main>
    </div>
  )
}

export default App
