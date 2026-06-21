import asyncio
import httpx
import logging
from httpx import RequestError

from ..metrics.metrics_collector import MetricsCollector
from ..tailscale.tailscale_service import get_tailscale_token, get_devices
from ...models.metrics import MetricInfluxWritter

logger = logging.getLogger(__name__)

# Shared instances — the real HTTP_CLIENT is injected from main.py in the lifespan
HTTP_CLIENT = httpx.AsyncClient()
metric_influx_writer = MetricInfluxWritter()

collector = MetricsCollector(
    interval=20,
    active_nodes=[],
    health_warnings=[],
    http_client=HTTP_CLIENT,
    metric_influx_writer=metric_influx_writer,
)


def get_health_warnings():
    """Returns the current list of health warnings."""
    return collector.health_warnings


async def collect_metrics(interval: int):
    """Background task: launches the metrics collector."""
    logger.info(f"Iniciando servicio de recolección (Intervalo: {interval}s)")
    collector.interval = interval
    try:
        await collector.collect_metrics()
    except asyncio.CancelledError:
        logger.info("Servicio de recolección detenido.")
    except Exception as e:
        logger.critical(f"El servicio de recolección ha fallado inesperadamente: {e}", exc_info=True)


def _extract_ipv4(addresses: list[str]) -> str | None:
    """Returns the first Tailscale IPv4 address (100.x.x.x) from the list."""
    return next((addr for addr in addresses if addr.startswith("100.")), None)


async def discover_nodes(interval: int):
    """Background task: discovers active nodes in the Tailnet."""
    logger.info(f"Iniciando servicio de descubrimiento de nodos (Intervalo: {interval}s)")

    try:
        while True:
            try:
                token = await get_tailscale_token()
                devices = await get_devices(token)

                new_nodes = []
                for device in devices.get("devices", []):
                    if (
                        device.get("connectedToControl")
                        and device.get("os") in ["linux", "windows", "macos"]
                    ):
                        ipv4 = _extract_ipv4(device.get("addresses", []))
                        if ipv4:
                            new_nodes.append({
                                "id": device.get("nodeId"),
                                "name": device.get("name", "unknown"),
                                "ipv4": ipv4,
                            })

                collector.active_nodes = new_nodes
                logger.info(f"Lista de nodos actualizada: {len(collector.active_nodes)} activos.")

            except RequestError as e:
                logger.warning(f"⚠️ Sin conexión con Tailscale API en descubrimiento de nodos: {type(e).__name__}")
            except Exception as e:
                logger.error(f"Fallo inesperado en descubrimiento de nodos: {e}", exc_info=True)

            await asyncio.sleep(interval)

    except asyncio.CancelledError:
        logger.info("Servicio de descubrimiento de nodos detenido.")
