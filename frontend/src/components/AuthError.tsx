import { useEffect, useState } from "react"
import { ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { API_BASE_URL, API_ENDPOINTS, buildApiUrl } from "@/config/api"

interface AuthErrorProps {
  onRetry?: () => void
}

export function AuthError({ onRetry }: AuthErrorProps) {
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(false)

  useEffect(() => {
    fetch(buildApiUrl(API_ENDPOINTS.AUTH_CONFIG))
      .then((res) => res.json())
      .then((data) => setGoogleAuthEnabled(data.google_auth_enabled ?? false))
      .catch(() => setGoogleAuthEnabled(false))
  }, [])

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE_URL}${API_ENDPOINTS.AUTH_GOOGLE_LOGIN}`
  }

  return (
    <div className="h-screen w-full flex items-center justify-center bg-background">
      <Card className="w-full max-w-md">
        <CardHeader className="flex flex-col items-center text-center">
          <div className="mb-4">
            <ShieldAlert className="h-12 w-12 text-destructive" />
          </div>
          <CardTitle>Access Denied</CardTitle>
        </CardHeader>

        <CardContent className="space-y-6">
          <CardDescription className="text-center text-base">
            We couldn't verify your identity. Make sure you're connected to the
            Tailscale network and that your device is authorized.
          </CardDescription>

          <Button onClick={onRetry} className="w-full">
            Retry Connection
          </Button>

          {googleAuthEnabled && (
            <Button variant="outline" onClick={handleGoogleLogin} className="w-full">
              Sign in with Google
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
