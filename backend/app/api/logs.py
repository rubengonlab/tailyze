import logging
from datetime import datetime
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException, Query, Body
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from .deps import get_current_user
from ..core.database import get_db
from ..schemas.logs import (
    LogItem,
    LogIngestResponse,
    LogFilterParams,
    PaginatedLogResponse,
    ExportFormat
)
from ..services.logs.logs_service import (
    save_logs,
    get_logs_paginated,
    get_logs_file
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/logs", tags=["Logs"])


@router.get("", response_model=PaginatedLogResponse, summary="List paginated logs")
async def list_logs(
    params: LogFilterParams = Depends(),
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user)
):
    """
    Returns paginated logs with optional filters.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        return await get_logs_paginated(db, params)
    except Exception as e:
        logger.error(f"Error en list_logs: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error interno al recuperar los logs")


@router.post("", summary="Ingest Logs", response_model=LogIngestResponse)
async def receive_logs(
        logs_input: Union[List[LogItem], LogItem] = Body(...)
):
    """
    Receives and ingests logs from Vector clients.

    **Authentication required:** No
    **Note:** This endpoint is public to allow Vector clients to send logs without authentication.
    """
    logs_to_save = logs_input if isinstance(logs_input, list) else [logs_input]

    try:
        await save_logs(logs_to_save)
    except Exception as e:
        logger.error(f"Error guardando logs recibidos: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error al persistir logs: {str(e)}")

    return LogIngestResponse(status="ok", received=len(logs_to_save))


@router.get("/download", summary="Export logs to file", response_class=StreamingResponse)
async def export_logs(
        start_date: datetime = Query(..., description="Start date"),
        end_date: datetime = Query(..., description="End date"),
        max_priority: int = Query(..., ge=0, le=7, description="Maximum priority"),
        format: ExportFormat = Query(ExportFormat.csv, description="Format"),
        node_ids: Optional[List[str]] = Query(None, description="Filter by nodes"),
        db: AsyncSession = Depends(get_db),
        current_user: dict = Depends(get_current_user)
):
    """
    Exports logs to a CSV or JSONL file based on the applied filters.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        ts_str = datetime.now().strftime("%Y%m%d_%H%M")
        is_csv = (format == ExportFormat.csv)
        filename = f"logs_{ts_str}.{'csv' if is_csv else 'jsonl'}"
        media_type = "text/csv" if is_csv else "application/x-ndjson"

        return StreamingResponse(
            get_logs_file(
                db=db,
                start_date=start_date,
                end_date=end_date,
                max_priority=max_priority,
                node_ids=node_ids,
                fmt=format
            ),
            media_type=media_type,
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    except Exception as e:
        logger.error(f"Error exportando logs: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error al generar archivo de exportación")
