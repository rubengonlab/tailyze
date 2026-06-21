import uuid
import logging
from typing import List
from sqlalchemy import Column, Integer, String, DateTime, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncSession

# Import Base from the central configuration
from ..core.database import Base
from ..schemas.logs import LogsDB

# Logger configuration
logger = logging.getLogger(__name__)


# --- ORM layer (Read/Filter) ---
class LogTailscale(Base):
    __tablename__ = "logs_tailscale"

    log_id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    timestamp = Column(DateTime(timezone=True), primary_key=True, index=True)
    node_id = Column(String, nullable=False)
    user_id = Column(String, nullable=True)
    process = Column(String, nullable=True)
    priority = Column(Integer, nullable=True)
    message_info = Column(Text, nullable=True)


# --- Raw SQL layer (Fast writes) ---
async def insert_logs(db: AsyncSession, logs: List[LogsDB]):
    """
    Bulk-inserts logs using Raw SQL for better performance.
    """
    try:
        param_list = [log.model_dump() for log in logs]

        await db.execute(
            text("""
                 INSERT INTO logs_tailscale
                     (timestamp, node_id, user_id, process, priority, message_info)
                 VALUES (:timestamp, :node_id, :user_id, :process, :priority, :message_info)
                 """),
            param_list
        )
        await db.commit()
        # logger.debug(f"Insertados {len(logs)} logs en BD.") # Optional: Debug

    except Exception as e:
        logger.error(f"Error crítico insertando logs en PostgreSQL: {e}", exc_info=True)
        await db.rollback()
        raise e