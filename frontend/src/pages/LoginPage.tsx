import { useEffect, useState } from "react"
import { ShieldAlert, ShieldCheck, Users } from "lucide-react"
import { API_BASE_URL, API_ENDPOINTS } from "@/config/api"

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  )
}

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: "Your account is not on the authorized whitelist. Contact your network administrator.",
  not_on_tailnet: "Your device is not connected to the Tailscale network.",
  unknown_device: "Your device is not recognized in the Tailscale network.",
  email_mismatch: "Your Google account does not match your Tailscale identity for this device.",
  google_no_email: "Could not retrieve your email from Google. Please try again.",
  google_error: "Error communicating with Google. Please try again.",
  server_error: "Server error during authentication. Please try again.",
  service_unavailable: "Service temporarily unavailable. Please try again later.",
}

export function LoginPage() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const reason = urlParams.get("reason")
    if (reason) {
      setErrorMessage(ERROR_MESSAGES[reason] ?? "Authentication failed. Please try again.")
      window.history.replaceState({}, document.title, window.location.pathname)
    }
  }, [])

  const handleGoogleLogin = () => {
    window.location.href = `${API_BASE_URL}${API_ENDPOINTS.AUTH_GOOGLE_LOGIN}`
  }

  return (
    <div
      className="min-h-screen w-full flex items-start justify-center pt-8 overflow-hidden relative"
      style={{ background: "radial-gradient(ellipse at 50% 20%, #27272a 0%, #09090b 55%, #000000 100%)" }}
    >
      {/* Decorative background glows */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] rounded-full bg-orange-500/[0.06] blur-[100px]" />
      <div className="pointer-events-none absolute bottom-0 right-1/3 w-[400px] h-[300px] rounded-full bg-red-600/[0.05] blur-[80px]" />

      <div className="relative z-10 w-full max-w-md px-6 flex flex-col items-center gap-0">

        {/* Logo */}
        <img
          src="/tailize.svg"
          alt="Tailyze"
          className="w-96 h-96 drop-shadow-[0_0_56px_rgba(249,115,22,0.35)] -mb-10"
          draggable={false}
        />

        {/* Error banner */}
        {errorMessage && (
          <div className="w-full flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 mb-4 backdrop-blur-sm">
            <ShieldAlert className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
            <p className="text-sm text-red-300 leading-snug">{errorMessage}</p>
          </div>
        )}

        {/* Glass card */}
        <div className="w-full rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-md shadow-2xl px-8 py-8 flex flex-col gap-6">

          {/* Heading */}
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold tracking-tight text-white">Sign in</h2>
            <p className="text-sm text-zinc-400">Use your Google account to authenticate</p>
          </div>

          {/* Google button */}
          <button
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 h-11 rounded-lg border border-white/10 bg-white/[0.05] text-white text-sm font-medium transition-colors hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60"
          >
            <GoogleIcon />
            Continue with Google
          </button>

          {/* Separator */}
          <hr className="border-white/10" />

          {/* Security notes */}
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-4 w-4 text-orange-400/70 mt-0.5 shrink-0" />
              <span className="text-xs text-zinc-400 leading-snug">
                Access is restricted to devices connected to the Tailscale network
              </span>
            </div>
            <div className="flex items-start gap-3">
              <Users className="h-4 w-4 text-orange-400/70 mt-0.5 shrink-0" />
              <span className="text-xs text-zinc-400 leading-snug">
                Your account must be on the authorized users whitelist
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
