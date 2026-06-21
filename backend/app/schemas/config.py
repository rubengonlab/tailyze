from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import AnyHttpUrl

class Settings(BaseSettings):
    # --- Tailscale ---
    tailscale_client_id: str
    tailscale_client_secret: str
    tailscale_token_url: str  # AnyHttpUrl can be problematic with plain strings; str is safer for base URLs
    tailscale_api_url: str

    # --- App ---
    app_name: str = "FastAPI Tailscale Backend"
    debug: bool = False

    # --- InfluxDB ---
    influx_url: str
    influx_token: str
    influx_org: str
    influx_bucket: str

    # --- PostreSQL + TimescaleDB ---
    postgresql_url: str

    # --- JWT config ---
    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 15           # Access token: 15 minutes
    jwt_refresh_expire_days: int = 1       # Refresh token: 1 day
    jwt_cookie_secure: bool = False        # Set to True in production with HTTPS

    # --- ntfy (push notifications) ---
    ntfy_url: str = "https://ntfy.sh"

    # --- Frontend ---
    frontend_url: str

    # --- CORS ---
    cors_origins: str = "http://localhost:5173,http://localhost:3000"  # Comma-separated allowed CORS origins

    # --- Google OAuth2 ---
    enable_google_oauth: bool = False
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""

    # Locally reads the root .env (one level above the backend/ directory).
    # In Docker, variables are provided via env_file in docker-compose; the file does not exist and is ignored.
    model_config = SettingsConfigDict(env_file="../.env", env_file_encoding="utf-8")

settings = Settings()
