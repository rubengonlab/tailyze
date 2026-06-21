from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt

from ..schemas.config import settings

security_scheme = HTTPBearer()

async def get_current_user(token_data: str = Depends(security_scheme)) -> dict:
    """
    Verifies that the token is valid, has not expired, and returns the user data.
    If anything fails, returns a 401 (Unauthorized) error.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="No se pudo validar las credenciales o el token ha expirado",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = token_data.credentials

    try:
        # Attempt to decode the token with our secret key
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm]
        )

        email: str = payload.get("sub")
        role: str = payload.get("role")

        if email is None or role is None:
            raise credentials_exception

        return {"email": email, "role": role}

    except JWTError:
        raise credentials_exception


async def require_owner(current_user: dict = Depends(get_current_user)) -> dict:
    """
    Stricter dependency: only allows through users with the 'owner' role.
    Useful for whitelist management.
    """
    if current_user.get("role") != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operación denegada. Solo el Owner de la red puede hacer esto."
        )
    return current_user