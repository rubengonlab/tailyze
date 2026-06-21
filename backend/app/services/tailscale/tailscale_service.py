import asyncio
import httpx
import logging
from datetime import datetime, timedelta, timezone

from ...schemas.config import settings

logger = logging.getLogger(__name__)

_cached_token: str | None = None
_token_expiry: datetime | None = None
_token_lock = asyncio.Lock()


async def get_tailscale_token() -> str:
    """
    Obtains an OAuth2 token for the Tailscale API.
    Manages caching, renewal (1-hour TTL), and prevents duplicate concurrent requests.
    """
    global _cached_token, _token_expiry
    now = datetime.now(tz=timezone.utc)

    if _cached_token and _token_expiry and now < _token_expiry:
        return _cached_token

    async with _token_lock:
        # Double-check inside the lock: another coroutine may have already renewed the token
        if _cached_token and _token_expiry and now < _token_expiry:
            return _cached_token

        logger.info("🔄 Solicitando nuevo token de acceso a Tailscale API...")
        data = {
            "grant_type": "client_credentials",
            "client_id": settings.tailscale_client_id,
            "client_secret": settings.tailscale_client_secret,
            "scope": "all",
        }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(str(settings.tailscale_token_url), data=data)
                response.raise_for_status()
                resp_json = response.json()

            _cached_token = resp_json["access_token"]
            expires_in = resp_json.get("expires_in", 3600)
            _token_expiry = now + timedelta(seconds=expires_in - 30)

            logger.info(f"✅ Nuevo token obtenido. Expira en {expires_in} segundos.")
            return _cached_token

        except httpx.HTTPStatusError as e:
            logger.error(f"Error HTTP obteniendo token: {e.response.text}", exc_info=True)
            raise
        except httpx.RequestError as e:
            logger.warning(f"⚠️ Sin conexión con Tailscale API al obtener token: {type(e).__name__}")
            raise
        except Exception as e:
            logger.error(f"Error inesperado obteniendo token: {e}", exc_info=True)
            raise


async def _fetch_devices(token: str, *, fields_all: bool = False) -> dict:
    """Fetches devices from the Tailnet. With fields_all=True includes latencies and connectivity."""
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{settings.tailscale_api_url}/tailnet/-/devices"
    if fields_all:
        url += "?fields=all"
    timeout = 15.0 if fields_all else 10.0

    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return response.json()

    except httpx.RequestError as exc:
        logger.warning(f"📡 Problema de conexión al pedir dispositivos: {exc}")
        return {"devices": []}
    except httpx.HTTPStatusError as exc:
        logger.error(f"❌ Error API Tailscale ({exc.response.status_code}): {exc.response.text}")
        return {"devices": []}
    except Exception as e:
        logger.error(f"❌ Error inesperado obteniendo dispositivos: {e}")
        return {"devices": []}


async def get_devices(token: str) -> dict:
    """Default fields — fast response."""
    return await _fetch_devices(token, fields_all=False)


async def get_devices_extended(token: str) -> dict:
    """All available fields (latencies, clientConnectivity, etc.)."""
    return await _fetch_devices(token, fields_all=True)


def get_admin_url():
    """Returns the administration panel URL."""
    return {"url": "https://login.tailscale.com/admin/machines"}


async def get_tailnet_owner(token: str) -> str:
    """
    Queries the Tailscale API to find out who the network owner is.
    Raises an exception if it cannot be determined.
    """
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{settings.tailscale_api_url}/tailnet/-/users?role=owner"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            users = response.json().get("users", [])

        if not users:
            raise ValueError(
                "Tailscale no devolvió ningún Owner. "
                "Verifica los permisos del API Client (users:read)."
            )
        return users[0]["loginName"]

    except httpx.HTTPStatusError as e:
        logger.error(f"Error API Tailscale obteniendo owner ({e.response.status_code}): {e.response.text}")
        raise
    except httpx.RequestError as e:
        logger.warning(f"⚠️ Sin conexión con Tailscale API al obtener owner: {type(e).__name__}")
        raise


async def get_tailnet_users() -> list[dict]:
    """Returns the list of Tailnet users with their loginName and displayName."""
    token = await get_tailscale_token()
    headers = {"Authorization": f"Bearer {token}"}
    url = f"{settings.tailscale_api_url}/tailnet/-/users"

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return response.json().get("users", [])

    except httpx.HTTPStatusError as exc:
        logger.error(f"❌ Error API Tailscale obteniendo usuarios ({exc.response.status_code}): {exc.response.text}")
        return []
    except httpx.RequestError as exc:
        logger.warning(f"📡 Problema de conexión al pedir usuarios de la Tailnet: {exc}")
        return []
    except Exception as exc:
        logger.error(f"❌ Error inesperado obteniendo usuarios de la Tailnet: {exc}")
        return []


async def get_user_from_ip(ip_address: str) -> str | None:
    """
    Returns the email of the Tailscale user who owns the given IP.
    Returns None if no device matches.
    """
    token = await get_tailscale_token()
    data = await _fetch_devices(token)

    for device in data.get("devices", []):
        if ip_address in device.get("addresses", []):
            return device.get("user")

    return None
