from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.database import get_db
from ..models.alerts import NodeAlertConfig
from ..schemas.alerts import NodeAlertConfigResponse, NodeAlertConfigUpdate
from .deps import get_current_user, require_owner

router = APIRouter(prefix="/api/devices", tags=["Alerts"])


@router.get("/{device_id}/alerts", response_model=NodeAlertConfigResponse)
async def get_device_alert_config(
    device_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    """
    Returns the alert configuration for a device.
    If no configuration has been saved yet, returns the default values
    without creating any record in the database.

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    result = await db.execute(
        select(NodeAlertConfig).where(NodeAlertConfig.node_id == device_id)
    )
    config = result.scalars().first()

    if config:
        return config

    # No record in DB → return defaults without persisting them
    return NodeAlertConfigResponse(node_id=device_id)


@router.put("/{device_id}/alerts", response_model=NodeAlertConfigResponse)
async def upsert_device_alert_config(
    device_id: str,
    payload: NodeAlertConfigUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_owner),
):
    """
    Creates or updates the alert configuration for a device (upsert).
    If the record does not exist, it creates it; if it already exists, it overwrites it with the new values.

    **Authentication required:** Yes
    **Required role:** Owner
    """
    result = await db.execute(
        select(NodeAlertConfig).where(NodeAlertConfig.node_id == device_id)
    )
    config = result.scalars().first()

    if config:
        config.is_enabled = payload.is_enabled
        config.ntfy_topic = payload.ntfy_topic
        config.latency_threshold_ms = payload.latency_threshold_ms
        config.key_expiry_days = payload.key_expiry_days
        config.notify_offline = payload.notify_offline
        config.notify_updates = payload.notify_updates
    else:
        config = NodeAlertConfig(node_id=device_id, **payload.model_dump())
        db.add(config)

    await db.commit()
    await db.refresh(config)
    return config
