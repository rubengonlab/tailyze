import asyncio
import httpx
import logging
from datetime import datetime, timezone

from ..metrics.utils_metrics import fetch_metrics, parse_metrics, update_health_warnings
from ...models.metrics import MetricInfluxWritter

logger = logging.getLogger(__name__)


class MetricsCollector:
    def __init__(
        self,
        interval: int,
        http_client: httpx.AsyncClient,
        active_nodes: list,
        health_warnings: list,
        metric_influx_writer: MetricInfluxWritter,
    ):
        self.interval = interval
        self.http_client = http_client
        self.active_nodes = active_nodes
        self.health_warnings = health_warnings
        self.metric_influx_writer = metric_influx_writer

    async def collect_metrics(self):
        """Main collection loop."""
        while True:
            if not self.active_nodes:
                logger.warning("Lista de nodos vacía. Esperando descubrimiento...")
            else:
                logger.info(f"Recolectando métricas de {len(self.active_nodes)} nodos activos.")
                for node in self.active_nodes:
                    await self.process_node(node)

            await asyncio.sleep(self.interval)

    async def process_node(self, node: dict):
        """Scraping → Parsing → InfluxDB Write for a single node."""
        scrape_time = datetime.now(tz=timezone.utc)

        try:
            metrics_text = await fetch_metrics(node["ipv4"], self.http_client)
            if not metrics_text:
                return

            network_metrics, health_value = parse_metrics(metrics_text)
            update_health_warnings(node, health_value, self.health_warnings)

            if not self.metric_influx_writer.check_connection():
                logger.error("Conexión con InfluxDB perdida. Saltando escritura.")
                return

            path_types = ["derp", "direct_ipv4", "direct_ipv6", "peer_relay_ipv4", "peer_relay_ipv6"]
            dropped_reasons = ["error", "multicast", "unknown_protocol"]

            for tipo in path_types:
                k_in_bytes  = f'tailscaled_inbound_bytes_total{{path="{tipo}"}}'
                k_out_bytes = f'tailscaled_outbound_bytes_total{{path="{tipo}"}}'
                k_in_pkts   = f'tailscaled_inbound_packets_total{{path="{tipo}"}}'
                k_out_pkts  = f'tailscaled_outbound_packets_total{{path="{tipo}"}}'

                self.metric_influx_writer.inbound_bytes(node["id"], tipo, network_metrics.get(k_in_bytes, 0.0), scrape_time)
                self.metric_influx_writer.outbound_bytes(node["id"], tipo, network_metrics.get(k_out_bytes, 0.0), scrape_time)
                self.metric_influx_writer.inbound_packets(node["id"], tipo, network_metrics.get(k_in_pkts, 0.0), scrape_time)
                self.metric_influx_writer.outbound_packets(node["id"], tipo, network_metrics.get(k_out_pkts, 0.0), scrape_time)

            for reason in dropped_reasons:
                k_dropped = f'tailscaled_outbound_dropped_packets_total{{reason="{reason}"}}'
                self.metric_influx_writer.dropped_packets(
                    node["id"], reason, network_metrics.get(k_dropped, 0.0), scrape_time
                )

            logger.debug(f"✔️ Métricas guardadas para {node['name']} ({node['ipv4']})")

        except Exception as e:
            logger.error(f"Error procesando nodo {node.get('name', 'unknown')}: {e}", exc_info=True)
