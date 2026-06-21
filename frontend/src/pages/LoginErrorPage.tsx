import { useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  ArrowLeft,
  HelpCircle,
  ServerCrash,
  ShieldAlert,
  UserX,
  WifiOff,
} from "lucide-react"

type ErrorInfo = {
  icon: React.ReactNode
  title: string
  message: string
}

function getErrorInfo(reason: string | null): ErrorInfo {
  switch (reason) {
    case "not_on_tailnet":
      return {
        icon: <WifiOff className="h-8 w-8 text-red-400" />,
        title: "Secure Connection Required",
        message: "Your device is not connected to the Tailscale network. Connect to Tailscale and try again.",
      }
    case "unknown_device":
      return {
        icon: <HelpCircle className="h-8 w-8 text-red-400" />,
        title: "Unknown Device",
        message: "We could not identify your device in the Tailnet. Make sure your device is registered in Tailscale.",
      }
    case "forbidden":
      return {
        icon: <ShieldAlert className="h-8 w-8 text-red-400" />,
        title: "Access Denied",
        message: "Your Tailscale account is not on the authorized users whitelist. Contact your network administrator.",
      }
    case "email_mismatch":
    case "identity_mismatch":
      return {
        icon: <UserX className="h-8 w-8 text-red-400" />,
        title: "Identity Conflict",
        message: "Your Google account email does not match any user of this device in Tailscale.",
      }
    case "service_unavailable":
    case "server_error":
      return {
        icon: <ServerCrash className="h-8 w-8 text-red-400" />,
        title: "Server Error",
        message: "Could not communicate with the Tailscale API. Please try again in a few moments.",
      }
    default:
      return {
        icon: <AlertTriangle className="h-8 w-8 text-red-400" />,
        title: "Authentication Error",
        message: "An unexpected error occurred while trying to sign in. Please try again.",
      }
  }
}

export function LoginErrorPage() {
  const [searchParams] = useSearchParams()
  const reason = searchParams.get("reason")
  const { icon, title, message } = getErrorInfo(reason)

  const handleBack = () => {
    window.location.href = "/"
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center overflow-hidden relative"
      style={{ background: "radial-gradient(ellipse at 50% 20%, #27272a 0%, #09090b 55%, #000000 100%)" }}
    >
      {/* Decorative background glows */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] rounded-full bg-red-500/[0.05] blur-[100px]" />
      <div className="pointer-events-none absolute bottom-0 right-1/3 w-[400px] h-[300px] rounded-full bg-orange-600/[0.04] blur-[80px]" />

      <div className="relative z-10 w-full max-w-md px-6">
        {/* Glass card */}
        <div className="w-full rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-md shadow-2xl px-8 py-10 flex flex-col items-center gap-6 text-center">

          {/* Icon badge */}
          <div className="flex items-center justify-center h-16 w-16 rounded-full bg-red-500/10 border border-red-500/20">
            {icon}
          </div>

          {/* Text */}
          <div className="flex flex-col gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-white">{title}</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">{message}</p>
          </div>

          {/* Separator */}
          <hr className="w-full border-white/10" />

          {/* Back button */}
          <button
            onClick={handleBack}
            className="flex items-center justify-center gap-2 w-full h-11 rounded-lg border border-white/10 bg-white/[0.05] text-white text-sm font-medium transition-colors hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            Back to Sign In
          </button>

        </div>
      </div>
    </div>
  )
}
