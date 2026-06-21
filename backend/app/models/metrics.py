import logging
import influxdb_client
from influxdb_client import Point
from influxdb_client.client.write_api import SYNCHRONOUS
from influxdb_client.domain.write_precision import WritePrecision
from datetime import datetime

from ..schemas.config import settings

# Logger configuration
logger = logging.getLogger(__name__)

class MetricInfluxWritter:

    def __init__(self):
        try:
            self.client = influxdb_client.InfluxDBClient(
                url=settings.influx_url,
                token=settings.influx_token,
                org=settings.influx_org,
            )
            self.write_api = self.client.write_api(write_options=SYNCHRONOUS)
            logger.info(f"Cliente InfluxDB inicializado: {settings.influx_url}")
        except Exception as e:
            logger.critical(f"Error fatal inicializando InfluxDB: {e}", exc_info=True)
            # Not raising here to avoid crashing the entire app if Influx is down

    def check_connection(self) -> bool:
        """Checks the InfluxDB connection."""
        try:
            health = self.client.health()
            if health.status == "pass":
                return True
            else:
                logger.warning(f"InfluxDB Health Check falló: Status={health.status}")
                return False
        except Exception as e:
            logger.error(f"Error conectando a InfluxDB: {e}")
            return False

    def _write_metric(self, measurement: str, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        """
        Private helper method for writing points and centralizing error handling.
        """
        try:
            point = (
                Point(measurement)
                .tag("id_nodo", id_nodo)
                .tag("tipo", tipo)
                .field("valor", float(valor))
                .time(tiempo, WritePrecision.NS)
            )
            self.write_api.write(bucket=settings.influx_bucket, org=settings.influx_org, record=point)
        except Exception as e:
            logger.error(
                f"Error escribiendo métrica '{measurement}' (Nodo: {id_nodo}): {e}",
                exc_info=True
            )

    # --- Public Methods (Wrappers) ---
    # Maintain the original interface but delegate to the internal helper

    def inbound_bytes(self, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        self._write_metric("inbound_bytes", id_nodo, tipo, valor, tiempo)

    def outbound_bytes(self, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        self._write_metric("outbound_bytes", id_nodo, tipo, valor, tiempo)

    def inbound_packets(self, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        self._write_metric("inbound_packets", id_nodo, tipo, valor, tiempo)

    def outbound_packets(self, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        self._write_metric("outbound_packets", id_nodo, tipo, valor, tiempo)

    def dropped_packets(self, id_nodo: str, tipo: str, valor: float, tiempo: datetime):
        self._write_metric("dropped_packets", id_nodo, tipo, valor, tiempo)