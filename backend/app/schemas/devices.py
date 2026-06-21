from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, IPvAnyAddress, AnyUrl


class Device(BaseModel):
    """Full Tailscale device model (default fields)."""
    id: Optional[str] = Field(None, description="Unique device ID")
    nodeId: Optional[str] = Field(None, description="Internal node ID")
    name: Optional[str] = Field(None, description="DNS name of the device")
    hostname: Optional[str] = Field(None, description="OS hostname")
    user: Optional[str] = Field(None, description="Owning user")
    os: Optional[str] = Field(None, description="Operating system (Linux, Windows, etc.)")
    clientVersion: Optional[str] = Field(None, description="Tailscale client version")

    addresses: Optional[List[IPvAnyAddress]] = Field(default=None, description="Assigned IP addresses")
    tags: Optional[List[str]] = Field(default=[], description="ACL tags")

    authorized: Optional[bool] = Field(None, description="Whether the device is authorized")
    isExternal: Optional[bool] = Field(None, description="Whether the device is external to the network")
    updateAvailable: Optional[bool] = Field(None, description="Whether an update is available")
    blocksIncomingConnections: Optional[bool] = Field(None, description="Whether incoming connections are blocked")

    created: Optional[datetime] = Field(None, description="Creation date")
    lastSeen: Optional[datetime] = Field(None, description="Last seen timestamp")
    expires: Optional[datetime] = Field(None, description="Key expiry date")

    connectedToControl: Optional[bool] = Field(None, description="Connected to the control plane")


class DevicesResponse(BaseModel):
    """Response from the device list endpoint."""
    devices: List[Device]


# ── Models for extended fields (fields=all) ───────────────────────────────────

class LatencyEntry(BaseModel):
    """Latency to a specific DERP relay."""
    latencyMs: Optional[float] = Field(None, description="Latency in milliseconds")
    preferred: Optional[bool] = Field(None, description="Whether this is the currently preferred relay")


class ClientSupports(BaseModel):
    """Client connectivity capabilities."""
    hairPinning: Optional[bool] = None
    ipv6: Optional[bool] = None
    pcp: Optional[bool] = None
    pmp: Optional[bool] = None
    udp: Optional[bool] = None
    upnp: Optional[bool] = None


class ClientConnectivity(BaseModel):
    """
    Client connectivity details.
    Latencies are nested here under clientConnectivity.latency.
    """
    endpoints: Optional[List[str]] = Field(None, description="Public endpoints of the device")
    mappingVariesByDestIP: Optional[bool] = Field(None, description="Whether NAT mapping varies by destination IP")
    latency: Optional[Dict[str, LatencyEntry]] = Field(
        None, description="Latencies to DERP relays. Key: relay name (e.g. 'Madrid', 'London')."
    )
    clientSupports: Optional[ClientSupports] = Field(None, description="Capabilities supported by the client")


class DistroInfo(BaseModel):
    """Operating system distribution information."""
    name: Optional[str] = Field(None, description="Distro name (e.g. ubuntu)")
    version: Optional[str] = Field(None, description="Distro version (e.g. 24.04)")
    codeName: Optional[str] = Field(None, description="Distro code name (e.g. noble)")


class DeviceExtended(Device):
    """
    Tailscale device with all available fields (fields=all).
    Inherits base Device fields and adds the extras returned by the API.
    """
    # Cryptographic keys
    machineKey: Optional[str] = Field(None, description="Machine key")
    nodeKey: Optional[str] = Field(None, description="Node public key")
    tailnetLockKey: Optional[str] = Field(None, description="Tailnet Lock public key")
    tailnetLockError: Optional[str] = Field(None, description="Tailnet Lock error if any")

    # Additional flags
    keyExpiryDisabled: Optional[bool] = Field(None, description="Whether key expiry is disabled")
    isEphemeral: Optional[bool] = Field(None, description="Whether this is an ephemeral node")
    sshEnabled: Optional[bool] = Field(None, description="Whether Tailscale SSH is enabled")

    # Routes
    enabledRoutes: Optional[List[str]] = Field(default=[], description="Routes enabled for this node")
    advertisedRoutes: Optional[List[str]] = Field(default=[], description="Routes advertised by this node")

    # Full connectivity details (with latencies)
    clientConnectivity: Optional[ClientConnectivity] = Field(
        None, description="Connectivity details including endpoints and DERP latencies"
    )

    # OS info
    distro: Optional[DistroInfo] = Field(None, description="OS distribution information")


class DevicesExtendedResponse(BaseModel):
    """Response from the extended device list endpoint."""
    devices: List[DeviceExtended]


class AdminUrlResponse(BaseModel):
    url: AnyUrl


class HealthWarningItem(BaseModel):
    """Health warning item for metrics."""
    id: str
    hostname: str
    numWarnings: int
