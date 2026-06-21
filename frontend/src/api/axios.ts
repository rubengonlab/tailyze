import axios from "axios"
import type { AxiosRequestConfig } from "axios"
import { API_BASE_URL } from "@/config/api"

export const TOKEN_KEY = "tailyze_token"

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Required to send/receive the HttpOnly refresh token cookie
  headers: {
    "Content-Type": "application/json",
  },
})

// ── Request interceptor: inject access token ──────────────────────────────────

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// ── Silent Refresh ────────────────────────────────────────────────────────────

// Track whether a refresh is in progress
let isRefreshing = false

// Queue of requests that failed with 401 while a refresh was in progress
type QueueEntry = { resolve: (token: string) => void; reject: (err: unknown) => void }
let failedQueue: QueueEntry[] = []

/** Resolves or rejects all queued requests and drains the queue. */
function drainQueue(error: unknown, token: string | null): void {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error)
    else resolve(token!)
  })
  failedQueue = []
}

// ── Interceptor de respuesta ──────────────────────────────────────────────────

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean }
    const url = originalRequest.url ?? ""

    // Only act on 401; ignore retries and auth endpoints themselves
    if (
      error.response?.status !== 401 ||
      originalRequest._retry ||
      url.includes("/api/auth/refresh") ||
      url.includes("/api/auth/login") ||
      url.includes("/api/auth/google")
    ) {
      return Promise.reject(error)
    }

    // If a refresh is already in flight, queue the request and wait for resolution
    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject })
      }).then((newToken) => {
        originalRequest.headers = {
          ...originalRequest.headers,
          Authorization: `Bearer ${newToken}`,
        }
        return apiClient(originalRequest)
      })
    }

    // First 401: trigger the refresh
    originalRequest._retry = true
    isRefreshing = true

    try {
      const { data } = await apiClient.post<{ access_token: string }>("/api/auth/refresh")
      const newToken = data.access_token

      // Persist the new access token and update the default header
      localStorage.setItem(TOKEN_KEY, newToken)
      apiClient.defaults.headers.common.Authorization = `Bearer ${newToken}`

      // Resolve all queued requests with the new token
      drainQueue(null, newToken)

      // Retry the original request
      originalRequest.headers = {
        ...originalRequest.headers,
        Authorization: `Bearer ${newToken}`,
      }
      return apiClient(originalRequest)
    } catch (refreshError) {
      // Refresh token also expired or invalid → sign out
      drainQueue(refreshError, null)
      localStorage.removeItem(TOKEN_KEY)
      window.location.href = "/login"
      return Promise.reject(refreshError)
    } finally {
      isRefreshing = false
    }
  }
)

export default apiClient
