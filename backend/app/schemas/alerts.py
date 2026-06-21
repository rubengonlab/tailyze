from typing import Annotated, Optional
from pydantic import BaseModel, ConfigDict, Field


# Accepts int or float and truncates to int (avoids errors when the frontend sends 150.0)
IntFromNumber = Annotated[int, Field(strict=False)]


class NodeAlertConfigUpdate(BaseModel):
    """Editable fields for a node's alert configuration."""
    is_enabled: bool = False
    ntfy_topic: Optional[str] = None
    latency_threshold_ms: IntFromNumber = 150
    key_expiry_days: IntFromNumber = 15
    notify_offline: bool = True
    notify_updates: bool = True


class NodeAlertConfigResponse(NodeAlertConfigUpdate):
    """Full response: includes node_id to identify which node it belongs to."""
    node_id: str

    model_config = ConfigDict(from_attributes=True)
