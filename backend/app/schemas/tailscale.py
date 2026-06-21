from pydantic import BaseModel, Field
from typing import List


class AuthTokenResponse(BaseModel):
    """Response carrying the temporary access token."""
    access_token: str = Field(..., description="OAuth2 token for the Tailscale API")


class TailnetUserItem(BaseModel):
    """Simplified representation of a Tailnet user."""
    loginName: str = Field(..., description="Email / login of the user in Tailscale")
    displayName: str = Field("", description="Display name of the user")


class TailnetUsersResponse(BaseModel):
    users: List[TailnetUserItem]
