import { ShieldCheck } from "lucide-react"

export function AuthLoading() {
  return (
    <div className="h-screen w-full flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4">
        {/* Animated Shield Icon */}
        <div className="animate-pulse">
          <ShieldCheck className="h-16 w-16 text-primary" />
        </div>

        {/* Main Text */}
        <h1 className="text-xl font-semibold text-foreground text-center">
          Verifying Zero Trust network identity...
        </h1>

        {/* Subtitle */}
        <p className="text-sm text-muted-foreground text-center">
          Checking Tailscale connection
        </p>
      </div>
    </div>
  )
}

