from datetime import datetime
from enum import Enum
from typing import Optional, List, Union
from uuid import UUID

from pydantic import BaseModel, Field, IPvAnyAddress, ConfigDict


# -----------------------------------------------------------------------------
# 1. INGESTION MODELS (Vector -> FastAPI)
# -----------------------------------------------------------------------------

class LogItem(BaseModel):
    """Log model received from the Vector client (Input)."""
    message_info: str = Field(..., description="Log message")
    node_id: str = Field(..., min_length=3, description="ID of the Tailscale node sending the log")
    path: str = Field(..., description="Path associated with the log")
    # Vector sometimes sends priority as a string; it is parsed later
    priority: str = Field(..., description="Log priority as a number (info, warning, error, etc.)")
    process: str = Field(..., description="Name of the process generating the log")
    source_type: str = Field(..., description="Log source")
    timestamp: datetime = Field(..., description="Log date and time in ISO 8601 format")
    user_uid: str = Field(..., description="UID of the user that generated the log")

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "message_info": "ping(100.121.165.83): sending disco ping...",
                "node_id": "client-linux-01",
                "path": "/",
                "priority": "6",
                "process": "tailscaled.service",
                "source_type": "http_server",
                "timestamp": "2025-11-08T09:34:34.254614Z",
                "user_uid": "0"
            }
        }
    )


class LogIngestResponse(BaseModel):
    """Simple response after receiving logs."""
    status: str = Field(..., description="Operation status (ok)")
    received: int = Field(..., description="Number of logs successfully received")


# -----------------------------------------------------------------------------
# 2. CONFIGURATION MODELS (Vector YAML generator)
# -----------------------------------------------------------------------------

class OSType(str, Enum):
    linux = "linux"
    windows = "windows"
    macos = "macos"


class VectorConfQuery(BaseModel):
    """Parameters for generating a Vector configuration."""
    backend_node_ip: IPvAnyAddress = Field(..., description="IP of the server node")
    client_id: str = Field(..., min_length=3, description="Tailscale client ID")
    os: OSType = Field(..., description="Client operating system")


# -----------------------------------------------------------------------------
# 3. OUTPUT AND FILTER MODELS (FastAPI -> Frontend)
# -----------------------------------------------------------------------------

class LogsDB(BaseModel):
    """Internal base model for DB mapping (optional, internal use)."""
    timestamp: datetime
    node_id: str
    user_id: Optional[str] = None
    process: Optional[str] = None
    priority: Optional[int] = None
    message_info: Optional[str] = None


class LogFilterParams(BaseModel):
    """Search parameters for the GET /api/logs/ endpoint."""
    page: int = Field(1, ge=1, description="Page number (starts at 1)")
    size: int = Field(50, ge=1, le=500, description="Logs per page (max 500)")

    node_id: Optional[str] = Field(None, description="Filter by client node ID")
    search_text: Optional[str] = Field(None, description="Filter by text contained in the log message (case-insensitive)")

    # Priority: standard Syslog (0=Emergency, 1=Alert, 2=Critical, 3=Error,
    #           4=Warning, 5=Notice, 6=Info, 7=Debug).
    # Exact equality filter: returns only logs with exactly this level.
    priority: Optional[int] = Field(None, ge=0, le=7, description="Filter by exact severity level (0=Emergency … 7=Debug). Only logs with exactly this value are returned.")

    start_date: Optional[datetime] = Field(None, description="Start date (ISO 8601)")
    end_date: Optional[datetime] = Field(None, description="End date (ISO 8601)")


class LogResponse(BaseModel):
    """Schema for a single log to send to the Frontend."""
    log_id: UUID
    timestamp: datetime
    node_id: str
    priority: Optional[int] = None
    process: Optional[str] = None
    user_id: Optional[str] = None
    message_info: Union[str, dict, None]  # Can be plain text or JSON

    model_config = ConfigDict(from_attributes=True)  # Replaces class Config in Pydantic v2


class PaginatedLogResponse(BaseModel):
    """Full paginated response."""
    total: int   # Total logs available with the current filters
    page: int    # Current page
    size: int    # Page size
    pages: int   # Total number of pages
    items: List[LogResponse]  # Array of logs

class ExportFormat(str, Enum):
    csv = "csv"
    ndjson = "ndjson"
