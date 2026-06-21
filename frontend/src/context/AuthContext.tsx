import React, { createContext, useContext, useEffect, useState } from "react"
import { TOKEN_KEY } from "@/api/axios"

interface User {
  email: string
  role: string
}

interface AuthContextType {
  token: string | null
  user: User | null
  isLoading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function decodeToken(token: string): any {
  try {
    const parts = token.split(".")
    if (parts.length !== 3) throw new Error("Invalid token format")
    return JSON.parse(atob(parts[1]))
  } catch {
    return null
  }
}

function isTokenExpired(token: string): boolean {
  const decoded = decodeToken(token)
  if (!decoded || !decoded.exp) return true
  return decoded.exp * 1000 < Date.now()
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // 1. Capture token from URL if the backend redirected with ?token=
    const urlParams = new URLSearchParams(window.location.search)
    const tokenFromUrl = urlParams.get("token")

    if (tokenFromUrl && !isTokenExpired(tokenFromUrl)) {
      const decoded = decodeToken(tokenFromUrl)
      if (decoded?.sub && decoded?.role) {
        localStorage.setItem(TOKEN_KEY, tokenFromUrl)
        setToken(tokenFromUrl)
        setUser({ email: decoded.sub, role: decoded.role })
        // Clean the URL without reloading the page
        window.history.replaceState({}, document.title, window.location.pathname)
        setIsLoading(false)
        return
      }
    }

    // 2. Read token from localStorage
    const stored = localStorage.getItem(TOKEN_KEY)
    if (stored && !isTokenExpired(stored)) {
      const decoded = decodeToken(stored)
      if (decoded?.sub && decoded?.role) {
        setToken(stored)
        setUser({ email: decoded.sub, role: decoded.role })
        setIsLoading(false)
        return
      }
    }

    // 3. No valid session → show LoginPage
    localStorage.removeItem(TOKEN_KEY)
    setToken(null)
    setUser(null)
    setIsLoading(false)
  }, [])

  return (
    <AuthContext.Provider value={{ token, user, isLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
