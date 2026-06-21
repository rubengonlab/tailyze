from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from ..core.database import Base


class NodeAlertConfig(Base):
    """
    Alert configuration for a specific Tailnet node.
    One row per node. Controls which alerts are active and which
    ntfy channel they are sent to.
    """
    __tablename__ = "node_alert_configs"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(String, nullable=False, unique=True, index=True)

    is_enabled = Column(Boolean, nullable=False, default=False)
    ntfy_topic = Column(String, nullable=True)  # Required when is_enabled=True

    latency_threshold_ms = Column(Integer, nullable=False, default=150)
    key_expiry_days = Column(Integer, nullable=False, default=15)

    notify_offline = Column(Boolean, nullable=False, default=True)
    notify_updates = Column(Boolean, nullable=False, default=True)

    # 1-to-1 relationship with alert state. Deleting the config deletes the state.
    state = relationship(
        "NodeAlertState",
        back_populates="config",
        uselist=False,
        cascade="all, delete-orphan",
    )


class NodeAlertState(Base):
    """
    Current alert state for a node.

    CRUCIAL for spam prevention: before sending an alert, the corresponding
    flag is checked to see if it is already active. Only notifies on the
    False → True transition (new problem detected).
    """
    __tablename__ = "node_alert_states"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(
        String,
        ForeignKey("node_alert_configs.node_id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )

    is_currently_offline = Column(Boolean, nullable=False, default=False)
    is_latency_high = Column(Boolean, nullable=False, default=False)
    is_key_expiring = Column(Boolean, nullable=False, default=False)
    has_update_available = Column(Boolean, nullable=False, default=False)

    last_checked_at = Column(DateTime(timezone=True), nullable=True)

    # Inverse relationship to the configuration
    config = relationship("NodeAlertConfig", back_populates="state")
