from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import jwt

from ..schemas.config import settings


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = (
        datetime.now(tz=timezone.utc) + expires_delta
        if expires_delta
        else datetime.now(tz=timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    )
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_refresh_token(data: dict) -> str:
    to_encode = data.copy()
    to_encode["type"] = "refresh"
    to_encode["exp"] = datetime.now(tz=timezone.utc) + timedelta(days=settings.jwt_refresh_expire_days)
    return jwt.encode(to_encode, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
