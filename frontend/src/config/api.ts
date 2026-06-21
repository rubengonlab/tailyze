/**
 * API Configuration
 * This file centralizes all API configuration and environment variables
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"

export const API_ENDPOINTS = {
  AUTH_LOGIN: "/api/auth/login",
  AUTH_CONFIG: "/api/auth/config",
  AUTH_GOOGLE_LOGIN: "/api/auth/google/login",
  AUTH_REFRESH: "/api/auth/refresh",
  AUTH_LOGOUT: "/api/auth/logout",
  DEVICES: "/api/devices",
  LOGS: "/api/logs",
} as const

export const buildApiUrl = (endpoint: string): string => {
  return `${API_BASE_URL}${endpoint}`
}
