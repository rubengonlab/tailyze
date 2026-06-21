import logging
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse

from .deps import get_current_user
from ..services.tailscale.tailscale_service import get_admin_url
from ..services.logs.logs_service import gen_conf_vector, gen_systemd_script_vector
from ..schemas.devices import AdminUrlResponse
from ..schemas.logs import OSType

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
TEMPLATE_DIR = BASE_DIR / "../services/logs/vector_templates"

router = APIRouter(prefix="/api/config", tags=["Config"], dependencies=[Depends(get_current_user)])


@router.get(
    "/admin-url",
    summary="Get administration panel URL",
    response_model=AdminUrlResponse,
)
async def admin_url():
    """
    Returns the URL of the Tailscale administration panel.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        return get_admin_url()
    except Exception as e:
        logger.error(f"Error obteniendo Admin URL: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error al obtener URL de administración")


@router.get("/vector/file", summary="Generate Vector configuration", response_class=PlainTextResponse)
async def generate_vector_conf_file(
    backend_node_ip: str = Query(..., description="Server IP"),
    client_id: str = Query(..., min_length=3, description="Client ID"),
    os: OSType = Query(..., description="Client OS"),
):
    """
    Generates the Vector configuration file so that clients can send logs.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    template_path = (TEMPLATE_DIR / f"{os.value}.yaml").resolve()

    if not template_path.exists():
        logger.warning(f"Plantilla no encontrada: {template_path}")
        raise HTTPException(status_code=404, detail=f"Plantilla para OS '{os.value}' no encontrada")

    try:
        content = await gen_conf_vector(str(template_path), backend_node_ip, client_id)
        return content
    except Exception as e:
        logger.error(f"Error generando config Vector: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Error generando configuración: {str(e)}")


@router.get("/vector/script-systemd", summary="Vector systemd configuration script", response_class=PlainTextResponse)
async def generate_vector_systemd_script(
    node_id: str = Query(..., min_length=3, description="Client node ID"),
    backend_node_ip: str = Query(..., description="Backend server IP"),
):
    """
    Generates a bash script to install and configure Vector as a systemd service.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        return await gen_systemd_script_vector(node_id=node_id, backend_ip=backend_node_ip)
    except FileNotFoundError as e:
        logger.warning(f"Plantilla de script systemd no encontrada: {e}")
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Error generando script systemd de Vector: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error generando script systemd")
