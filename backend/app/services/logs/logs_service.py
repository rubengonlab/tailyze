import csv
import io
import json
import logging
from datetime import datetime
from math import ceil
from pathlib import Path
from typing import List, Optional, Set, Dict, Any

from sqlalchemy import select, desc, func
from sqlalchemy.ext.asyncio import AsyncSession

from ...core.database import AsyncSessionLocal
from ...models.logs import insert_logs, LogsDB, LogTailscale
from ...schemas.logs import LogItem, LogFilterParams, ExportFormat
from ..tailscale.tailscale_service import get_devices, get_tailscale_token

# Logger configuration
logger = logging.getLogger(__name__)

TEMPLATE_DIR = Path(__file__).resolve().parent / "vector_templates"


async def save_logs(logs: List[LogItem]) -> None:
    """
    Processes, transforms, and persists a list of logs in the database.
    """
    if not logs:
        return

    logger.info(f"📥 Recibido lote de {len(logs)} logs...")

    logs_db_objects: List[LogsDB] = []

    for item in logs:
        try:
            # Safe priority validation
            prio_val = int(item.priority) if str(item.priority).isdigit() else None

            log_obj = LogsDB(
                timestamp=item.timestamp,
                node_id=item.node_id,
                user_id=item.user_uid,
                process=item.process,
                priority=prio_val,
                message_info=item.message_info or ""
            )
            logs_db_objects.append(log_obj)
        except Exception as e:
            logger.warning(f"Log descartado por error de formato (Node: {item.node_id}): {e}")

    if not logs_db_objects:
        logger.warning("Ningún log válido para insertar tras el filtrado.")
        return

    # Insert into DB
    async with AsyncSessionLocal() as session:
        try:
            await insert_logs(session, logs_db_objects)
            logger.info(f"💾 Insertados {len(logs_db_objects)} logs en DB correctamente.")
        except Exception as e:
            logger.error(f"❌ Error CRÍTICO persistiendo logs: {e}", exc_info=True)
            await session.rollback()
            raise RuntimeError("Fallo en la persistencia de logs")


async def gen_conf_vector(plantilla_path: str, backend_ip: str, client_id: str) -> str:
    """
    Generates a Vector configuration, validated against the Tailscale API.
    """
    # 1. Read template
    try:
        with open(plantilla_path, "r") as f:
            template_content = f.read()
    except FileNotFoundError:
        logger.error(f"Plantilla no encontrada: {plantilla_path}")
        raise Exception("Archivo de plantilla no encontrado")
    except Exception as e:
        logger.error(f"Error leyendo plantilla: {e}", exc_info=True)
        raise Exception("Error interno leyendo plantilla")

    # 2. Validate against Tailscale API
    try:
        token = await get_tailscale_token()
        devices = await get_devices(token)
    except Exception as e:
        logger.error(f"Fallo al conectar con Tailscale para validación: {e}", exc_info=True)
        raise Exception("Error validando credenciales de red")

    # 3. Sets for fast O(1) lookups
    all_ips: Set[str] = {
        ip
        for device in devices.get("devices", [])
        for ip in device.get("addresses", [])
    }
    all_ids: Set[str] = {
        device.get("nodeId")
        for device in devices.get("devices", [])
    }

    # 4. Business validations
    if backend_ip not in all_ips:
        logger.warning(f"Intento de config con IP backend desconocida: {backend_ip}")
        raise Exception("La IP del backend no pertenece a la Tailnet.")

    if client_id not in all_ids:
        logger.warning(f"Intento de config con Client ID desconocido: {client_id}")
        raise Exception("El Client ID no es válido en esta Tailnet.")

    return template_content.replace("{client_id}", client_id).replace("{backend_ip}", backend_ip)


async def gen_systemd_script_vector(node_id: str, backend_ip: str) -> str:
    """
    Generates a bash script to install and configure Vector as a systemd service.
    """
    template_path = TEMPLATE_DIR / "script-linux.sh"

    try:
        with open(template_path, "r", encoding="utf-8") as f:
            template_content = f.read()
    except FileNotFoundError as e:
        logger.error(f"Plantilla de script no encontrada: {template_path}")
        raise FileNotFoundError("Archivo de plantilla de script no encontrado") from e
    except Exception as e:
        logger.error(f"Error leyendo plantilla de script: {e}", exc_info=True)
        raise RuntimeError("Error interno leyendo plantilla de script") from e

    return (
        template_content
        .replace("{node_id}", node_id)
        .replace("{backend_ip}", backend_ip)
    )


async def get_logs_paginated(db: AsyncSession, params: LogFilterParams) -> Dict[str, Any]:
    """Paginated query."""
    query = select(LogTailscale)
    conditions = []

    if params.node_id:
        conditions.append(LogTailscale.node_id == params.node_id)
    if params.search_text and params.search_text.strip():
        conditions.append(LogTailscale.message_info.ilike(f"%{params.search_text.strip()}%"))
    if params.priority is not None:
        conditions.append(LogTailscale.priority == params.priority)
    if params.start_date:
        conditions.append(LogTailscale.timestamp >= params.start_date)
    if params.end_date:
        conditions.append(LogTailscale.timestamp <= params.end_date)

    if conditions:
        query = query.where(*conditions)

    count_query = select(func.count()).select_from(query.subquery())
    total_logs = await db.scalar(count_query) or 0

    query = query.order_by(desc(LogTailscale.timestamp))
    offset = (params.page - 1) * params.size
    query = query.offset(offset).limit(params.size)

    result = await db.execute(query)
    logs = result.scalars().all()

    total_pages = ceil(total_logs / params.size) if params.size > 0 else 0

    return {
        "total": total_logs,
        "page": params.page,
        "size": params.size,
        "pages": total_pages,
        "items": logs
    }


async def get_logs_file(
        db: AsyncSession,
        start_date: datetime,
        end_date: datetime,
        max_priority: int,
        node_ids: Optional[List[str]],
        fmt: ExportFormat
):
    """Streaming log generator (csv or json file)."""
    query = select(LogTailscale)
    query = query.where(LogTailscale.timestamp >= start_date)
    query = query.where(LogTailscale.timestamp <= end_date)
    query = query.where(LogTailscale.priority <= max_priority)

    if node_ids:
        query = query.where(LogTailscale.node_id.in_(node_ids))

    query = query.order_by(desc(LogTailscale.timestamp))

    stream_result = await db.stream(query)

    if fmt == ExportFormat.csv:
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["Timestamp", "Node_ID", "Priority", "Process", "Message"])
        yield output.getvalue()
        output.seek(0)
        output.truncate(0)

        async for row in stream_result:
            log = row[0]
            writer.writerow([
                log.timestamp.isoformat(),
                log.node_id,
                log.priority,
                log.process,
                log.message_info
            ])
            yield output.getvalue()
            output.seek(0)
            output.truncate(0)

    elif fmt == ExportFormat.ndjson:
        async for row in stream_result:
            log = row[0]
            log_dict = {
                "timestamp": log.timestamp.isoformat(),
                "node_id": log.node_id,
                "priority": log.priority,
                "process": log.process,
                "message_info": log.message_info
            }
            yield json.dumps(log_dict) + "\n"