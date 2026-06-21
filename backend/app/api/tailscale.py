import logging

from fastapi import APIRouter, HTTPException, Depends

from .deps import get_current_user
from ..services.tailscale.tailscale_service import get_tailnet_users
from ..schemas.tailscale import TailnetUsersResponse, TailnetUserItem

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/integrations/tailscale",
    tags=["Integrations"],
    dependencies=[Depends(get_current_user)],
)


@router.get(
    "/users",
    response_model=TailnetUsersResponse,
    summary="Get Tailnet users",
)
async def list_tailnet_users():
    """
    Returns the list of users registered in the Tailnet.
    Used to provide autocomplete suggestions in whitelist management.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    try:
        raw_users = await get_tailnet_users()
        users = [
            TailnetUserItem(
                loginName=u.get("loginName", ""),
                displayName=u.get("displayName", ""),
            )
            for u in raw_users
            if u.get("loginName")
        ]
        return TailnetUsersResponse(users=users)
    except Exception as exc:
        logger.error(f"Error obteniendo usuarios de la Tailnet: {exc}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error interno al obtener usuarios de la Tailnet")
