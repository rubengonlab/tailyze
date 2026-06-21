import asyncio
import base64
import logging
from datetime import datetime, timezone

import httpx
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ...core.database import AsyncSessionLocal
from ...models.alerts import NodeAlertConfig, NodeAlertState
from ...schemas.config import settings
from ..tailscale.tailscale_service import get_devices_extended, get_tailscale_token

logger = logging.getLogger(__name__)

# --- ntfy priorities (1=min … 5=max) ---
_P_LATENCY = 3   # default  → high latency
_P_UPDATE = 2    # low      → update available
_P_KEY = 4       # high     → key expiring soon
_P_OFFLINE = 5   # max      → node offline


# ---------------------------------------------------------------------------
# ntfy delivery
# ---------------------------------------------------------------------------

def _ntfy_header(value: str) -> str:
    """
    HTTP headers only accept ASCII.
    If the value contains emojis or other non-ASCII characters, encodes it
    in Base64 following the RFC 2047 standard (supported by ntfy).
    """
    try:
        value.encode("ascii")
        return value
    except UnicodeEncodeError:
        encoded = base64.b64encode(value.encode("utf-8")).decode("ascii")
        return f"=?UTF-8?b?{encoded}?="


async def _send_ntfy(topic: str, title: str, message: str, priority: int, tags: list[str]) -> None:
    """Sends a POST notification to the configured ntfy server."""
    url = f"{settings.ntfy_url}/{topic}"
    headers = {
        "Title": _ntfy_header(title),
        "Priority": str(priority),
        "Tags": ",".join(tags),
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, content=message.encode("utf-8"), headers=headers)
            response.raise_for_status()
        logger.info(f"🔔 Notificación enviada → [{topic}] {title}")
    except httpx.RequestError as e:
        logger.warning(f"⚠️ Sin conexión con ntfy ({url}): {type(e).__name__}")
    except httpx.HTTPStatusError as e:
        logger.error(f"❌ Error ntfy {e.response.status_code}: {e.response.text}")
    except Exception as e:
        logger.error(f"❌ Error inesperado enviando notificación: {e}", exc_info=True)


# ---------------------------------------------------------------------------
# Device data extraction helpers
# ---------------------------------------------------------------------------

def _preferred_latency_ms(device: dict) -> float | None:
    """
    Returns the latency (ms) of the preferred DERP.
    If none is marked as preferred, returns the minimum available.
    """
    latency_map: dict = (device.get("clientConnectivity") or {}).get("latency") or {}
    preferred = next(
        (v.get("latencyMs") for v in latency_map.values() if v.get("preferred")),
        None,
    )
    if preferred is not None:
        return preferred
    values = [v["latencyMs"] for v in latency_map.values() if v.get("latencyMs") is not None]
    return min(values) if values else None


def _days_until_key_expiry(device: dict) -> int | None:
    """
    Returns the number of days until the node's key expires.
    Returns None if expiry is disabled or there is no date.
    """
    if device.get("keyExpiryDisabled"):
        return None
    raw = device.get("keyExpiry")
    if not raw:
        return None
    try:
        expiry = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return (expiry - datetime.now(tz=timezone.utc)).days
    except ValueError:
        logger.warning(f"⚠️ No se pudo parsear keyExpiry: {raw!r}")
        return None


# ---------------------------------------------------------------------------
# Per-node edge-triggering logic
# ---------------------------------------------------------------------------

async def _evaluate_node(config: NodeAlertConfig, state: NodeAlertState, device: dict | None) -> None:
    """
    Compares the current node state against the configured thresholds.
    Only notifies on the False → True transition (edge-trigger).
    Modifies `state` in-place; the caller is responsible for committing.
    """
    if not config.ntfy_topic:
        logger.warning(f"Node {config.node_id} has alerts enabled but ntfy_topic is empty. Skipped.")
        return

    now = datetime.now(tz=timezone.utc)
    name = (device.get("name") if device else None) or config.node_id
    topic = config.ntfy_topic

    # ── 1. OFFLINE ───────────────────────────────────────────────────────────
    if config.notify_offline:
        offline_now = device is None or not device.get("connectedToControl", False)

        if offline_now and not state.is_currently_offline:
            await _send_ntfy(
                topic=topic,
                title=f"🔴 Node offline: {name}",
                message=f"Node '{name}' has lost connection to the Tailscale control plane.",
                priority=_P_OFFLINE,
                tags=["rotating_light", "skull"],
            )
            state.is_currently_offline = True

        elif not offline_now and state.is_currently_offline:
            logger.info(f"✅ '{name}' recovered (online).")
            state.is_currently_offline = False

    # If offline, skip the rest (connectivity data is unreliable)
    if device is None or not device.get("connectedToControl", False):
        state.last_checked_at = now
        return

    # ── 2. LATENCIA ──────────────────────────────────────────────────────────
    latency = _preferred_latency_ms(device)
    if latency is not None:
        high_now = latency > config.latency_threshold_ms

        if high_now and not state.is_latency_high:
            await _send_ntfy(
                topic=topic,
                title=f"🐢 High latency: {name}",
                message=(
                    f"Node '{name}' exceeded the latency threshold: "
                    f"{latency:.1f} ms (threshold: {config.latency_threshold_ms} ms)."
                ),
                priority=_P_LATENCY,
                tags=["turtle"],
            )
            state.is_latency_high = True

        elif not high_now and state.is_latency_high:
            logger.info(f"✅ Latency for '{name}' back to normal ({latency:.1f} ms).")
            state.is_latency_high = False

    # ── 3. KEY EXPIRY ────────────────────────────────────────────────────────
    days_left = _days_until_key_expiry(device)
    if days_left is not None:
        expiring_now = days_left <= config.key_expiry_days

        if expiring_now and not state.is_key_expiring:
            await _send_ntfy(
                topic=topic,
                title=f"🔑 Key expiring soon: {name}",
                message=(
                    f"The key for node '{name}' expires in {days_left} day(s) "
                    f"(configured threshold: {config.key_expiry_days} days)."
                ),
                priority=_P_KEY,
                tags=["key", "timer_clock"],
            )
            state.is_key_expiring = True

        elif not expiring_now and state.is_key_expiring:
            logger.info(f"✅ Key for '{name}' renewed ({days_left} days remaining).")
            state.is_key_expiring = False

    # ── 4. UPDATE AVAILABLE ───────────────────────────────────────────────────
    if config.notify_updates:
        update_now = device.get("updateAvailable", False)

        if update_now and not state.has_update_available:
            await _send_ntfy(
                topic=topic,
                title=f"⬆️ Update available: {name}",
                message=f"A new version of Tailscale is available for node '{name}'.",
                priority=_P_UPDATE,
                tags=["arrow_up"],
            )
            state.has_update_available = True

        elif not update_now and state.has_update_available:
            logger.info(f"✅ Node '{name}' is now up to date.")
            state.has_update_available = False

    state.last_checked_at = now


# ---------------------------------------------------------------------------
# Ciclo principal
# ---------------------------------------------------------------------------

async def _run_alerts_cycle() -> None:
    """Runs a full cycle: fetches Tailscale data and evaluates each node."""

    # 1. Token + devices
    try:
        token = await get_tailscale_token()
    except Exception:
        logger.warning("⚠️ Motor de alertas: sin token de Tailscale, ciclo omitido.")
        return

    data = await get_devices_extended(token)
    # Indexed by nodeId for O(1) lookups
    devices_by_id: dict[str, dict] = {
        d["nodeId"]: d for d in data.get("devices", []) if "nodeId" in d
    }

    # 2. Active configurations + their state (single JOIN query)
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(NodeAlertConfig)
            .where(NodeAlertConfig.is_enabled == True)  # noqa: E712
            .options(selectinload(NodeAlertConfig.state))
        )
        configs: list[NodeAlertConfig] = result.scalars().all()

        if not configs:
            logger.debug("Motor de alertas: ningún nodo con alertas activas.")
            return

        for config in configs:
            # First time processing this node: create state row
            if config.state is None:
                new_state = NodeAlertState(node_id=config.node_id)
                session.add(new_state)
                await session.flush()  # Gets the id and links the FK
                state = new_state
            else:
                state = config.state

            device = devices_by_id.get(config.node_id)
            await _evaluate_node(config, state, device)

        await session.commit()
        logger.debug(f"Ciclo de alertas completado. Nodos evaluados: {len(configs)}")


async def check_alerts_task(interval: int = 60) -> None:
    """
    Periodic async task for the alert engine.
    Register in main.py with asyncio.create_task(check_alerts_task()).
    """
    logger.info(f"Iniciando motor de alertas (Intervalo: {interval}s)")
    try:
        while True:
            try:
                await _run_alerts_cycle()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"❌ Error inesperado en ciclo de alertas: {e}", exc_info=True)

            await asyncio.sleep(interval)
    except asyncio.CancelledError:
        logger.info("Motor de alertas detenido.")
