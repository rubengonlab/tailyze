import logging
from typing import List, Union

from fastapi import APIRouter, HTTPException, Depends, Query

from .deps import get_current_user
from ..services.tailscale.tailscale_service import get_tailscale_token, get_devices, get_devices_extended, get_admin_url
from ..services.metrics.metrics_service import get_health_warnings
from ..schemas.devices import DevicesResponse, DevicesExtendedResponse, AdminUrlResponse, HealthWarningItem

# Local logger configuration
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/devices", tags=["Devices"], dependencies=[Depends(get_current_user)])


@router.get(
    "/",
    summary="Get devices (optionally with extended data)",
    response_model=Union[DevicesExtendedResponse, DevicesResponse],
)
async def list_devices(extended: bool = Query(False, description="Include extended fields (latencies, connectivity)")):
    """
    Returns the list of devices connected to the Tailscale network.
    With `?extended=true` includes additional fields such as DERP latencies and connectivity.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        token = await get_tailscale_token()
        if extended:
            return await get_devices_extended(token)
        return await get_devices(token)
    except Exception as e:
        logger.error(f"Error crítico obteniendo dispositivos: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error interno al obtener dispositivos")


@router.get(
    "/health-warnings",
    summary="Get HealthWarnings",
    response_model=List[HealthWarningItem],
)
async def health_warnings():
    """
    Returns health metrics for Tailscale nodes.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        warnings = get_health_warnings()
        return warnings
    except Exception as e:
        logger.error(f"Error obteniendo Health Warnings: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error al obtener métricas de salud")
