import httpx, logging
from typing import Tuple, Dict, List, Optional

logger = logging.getLogger(__name__)

async def fetch_metrics(node_ip: str, http_client: httpx.AsyncClient) -> Optional[str]:
    """Fetches raw metrics from a node via HTTP."""
    if http_client is None:
        raise RuntimeError("Cliente HTTP no inicializado")

    url = f"http://{node_ip}:5252/metrics"
    try:
        response = await http_client.get(url)
        response.raise_for_status()
        return response.text

    except httpx.ConnectError:
        logger.warning(f"No se pudo conectar con el nodo {node_ip} (Connection Refused)")
        return None
    except Exception as e:
        logger.error(f"Error obteniendo métricas de {node_ip}: {e}")
        return None


def parse_metrics(text: str) -> Tuple[Dict[str, float], int]:
    """
    Parses Prometheus text into a dictionary and extracts warnings.
    """
    warnings = 0
    metrics = {}

    for line in text.splitlines():
        if not line or line.startswith('#'):
            continue

        # Warnings
        if line.startswith('tailscaled_health_messages{type="warning"}'):
            try:
                _, val = line.rsplit(" ", 1)
                warnings = int(val)
            except ValueError:
                pass
            continue

        # Standard metrics
        try:
            name, val = line.rsplit(" ", 1)
            metrics[name] = float(val)
        except ValueError:
            continue

    return metrics, warnings


def update_health_warnings(node: dict, health_value: Optional[int], health_list: List[dict]):
    """
    Updates the in-memory health warnings list (side-effect).
    """
    if health_value is not None:
        found = next((item for item in health_list if item["id"] == node["id"]), None)
        if found:
            found["numWarnings"] = health_value
        else:
            health_list.append({
                "id": node['id'],
                "hostname": node['name'],
                "numWarnings": health_value
            })
    else:
        # If health_value is None (could not be read), remove the node from the warnings list.
        # Alternatively we could keep the last known state, but here we clear it.
        health_list[:] = [item for item in health_list if item["id"] != node["id"]]