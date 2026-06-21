import logging
import httpx
from fastapi import APIRouter, Request, Depends, HTTPException, Response
from fastapi.responses import RedirectResponse, JSONResponse
from jose import jwt, JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from ..core.database import get_db
from ..core.security import create_access_token, create_refresh_token
from ..models.users import AllowedUser
from ..schemas.config import settings
from ..services.tailscale.tailscale_service import get_user_from_ip

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["Auth"])


def _attach_refresh_cookie(response: RedirectResponse, refresh_token: str) -> None:
    """Attaches the refresh token as an HttpOnly cookie to the response."""
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.jwt_cookie_secure,
        samesite="Lax",
        max_age=settings.jwt_refresh_expire_days * 24 * 3600,
    )


@router.get("/login")
async def login_zero_trust(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Transparent authentication: identifies the user by their Tailscale IP.

    **Authentication required:** No
    **Note:** This endpoint verifies that the IP belongs to Tailscale and that the user is in the whitelist.
    """
    try:
        # Get the real client IP, as NGINX is used as reverse proxy
        forwarded_for = request.headers.get("X-Forwarded-For")

        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
        else:
            # Without Nginx, fall back to default behavior
            client_ip = request.client.host

        logger.info(f"🔍 Intento de login Zero Trust desde la IP: {client_ip}")

        # Ensure it's a Tailscale IP (IPv4 100.x or IPv6 fd7a:)
        if not (client_ip.startswith("100.") or client_ip.startswith("fd7a:")):
            logger.warning("⛔ La IP no pertenece a la red de Tailscale.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=not_on_tailnet")

        # Query Tailscale API to identify the IP owner
        email_entrante = await get_user_from_ip(client_ip)

        if not email_entrante:
            logger.warning(f"❓ IP {client_ip} no reconocida en Tailscale.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=unknown_device")

        logger.info(f"✅ Dispositivo identificado. Pertenece a: {email_entrante}")

        # Query local database (Whitelist)
        result = await db.execute(select(AllowedUser).where(AllowedUser.email == email_entrante))
        user_db = result.scalars().first()

        if user_db:
            token_data = {"sub": email_entrante, "role": user_db.role}
            access_token = create_access_token(data=token_data)
            refresh_token = create_refresh_token(data=token_data)
            logger.info(f"🎉 Acceso concedido a {email_entrante} ({user_db.role})")

            response = RedirectResponse(url=f"{settings.frontend_url}/?token={access_token}")
            _attach_refresh_cookie(response, refresh_token)
            return response
        else:
            # DENIED (Tailscale IP but not in the database)
            logger.warning(f"⛔ Acceso denegado a {email_entrante}: No está en allowed_users.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=forbidden")

    except httpx.RequestError as e:
        logger.warning(f"⚠️ Sin conexión con Tailscale API durante login: {type(e).__name__}")
        return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=service_unavailable")
    except Exception as e:
        logger.error(f"❌ Error en login transparente: {e}", exc_info=True)
        return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=server_error")


@router.get("/config")
async def get_auth_config():
    """
    Returns the public authentication configuration.
    Used by the frontend to determine whether to show the Google button.
    """
    return {"google_auth_enabled": settings.enable_google_oauth}


@router.get("/google/login")
async def google_login(request: Request):
    """
    Initiates the Google OAuth2 flow by redirecting the user to the consent page.
    """
    if not settings.enable_google_oauth:
        raise HTTPException(status_code=404, detail="Google OAuth no está habilitado")

    redirect_uri = settings.google_redirect_uri or (
        f"{request.url.scheme}://{request.url.netloc}/api/auth/google/callback"
    )

    google_auth_url = (
        "https://accounts.google.com/o/oauth2/v2/auth"
        f"?client_id={settings.google_client_id}"
        f"&redirect_uri={redirect_uri}"
        "&response_type=code"
        "&scope=openid%20email%20profile"
        "&access_type=offline"
    )

    return RedirectResponse(url=google_auth_url)


@router.get("/google/callback")
async def google_callback(code: str, request: Request, db: AsyncSession = Depends(get_db)):
    """
    Google OAuth2 callback. Validates Zero Trust identity:
    the Google email must match the Tailscale email of the source IP
    and be in the database whitelist.
    """
    if not settings.enable_google_oauth:
        raise HTTPException(status_code=404, detail="Google OAuth no está habilitado")

    # Get client IP (same as in /login)
    forwarded_for = request.headers.get("X-Forwarded-For")
    client_ip = forwarded_for.split(",")[0].strip() if forwarded_for else request.client.host

    redirect_uri = settings.google_redirect_uri or (
        f"{request.url.scheme}://{request.url.netloc}/api/auth/google/callback"
    )

    try:
        async with httpx.AsyncClient() as client:
            # Exchange code for token
            token_response = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": settings.google_client_id,
                    "client_secret": settings.google_client_secret,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            token_response.raise_for_status()
            access_token = token_response.json().get("access_token")

            # Get Google user info
            userinfo_response = await client.get(
                "https://www.googleapis.com/oauth2/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            userinfo_response.raise_for_status()
            google_email = userinfo_response.json().get("email")

        if not google_email:
            logger.warning("⛔ No se pudo obtener el email de Google.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=google_no_email")

        logger.info(f"🔍 Callback Google OAuth. Email Google: {google_email}, IP: {client_ip}")

        # Zero Trust validation: IP must belong to Tailscale
        if not (client_ip.startswith("100.") or client_ip.startswith("fd7a:")):
            logger.warning(f"⛔ IP {client_ip} no pertenece a Tailscale en callback Google.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=not_on_tailnet")

        tailscale_email = await get_user_from_ip(client_ip)

        if not tailscale_email:
            logger.warning(f"❓ IP {client_ip} no reconocida en Tailscale.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=unknown_device")

        # Google email must match the Tailscale email
        if google_email.lower() != tailscale_email.lower():
            logger.warning(
                f"⛔ Email Google ({google_email}) no coincide con Tailscale ({tailscale_email})"
            )
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=email_mismatch")

        # User must be in the whitelist
        result = await db.execute(select(AllowedUser).where(AllowedUser.email == google_email))
        user_db = result.scalars().first()

        if not user_db:
            logger.warning(f"⛔ Acceso denegado a {google_email}: No está en allowed_users.")
            return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=forbidden")

        token_data = {"sub": google_email, "role": user_db.role}
        jwt_access_token = create_access_token(data=token_data)
        jwt_refresh_token = create_refresh_token(data=token_data)
        logger.info(f"🎉 Acceso Google OAuth concedido a {google_email} ({user_db.role})")

        response = RedirectResponse(url=f"{settings.frontend_url}/?token={jwt_access_token}")
        _attach_refresh_cookie(response, jwt_refresh_token)
        return response

    except httpx.HTTPStatusError as e:
        logger.warning(f"⚠️ Error HTTP en OAuth Google: {e.response.status_code}")
        return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=google_error")
    except httpx.RequestError as e:
        logger.warning(f"⚠️ Error de conexión en OAuth Google: {type(e).__name__}")
        return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=service_unavailable")
    except Exception as e:
        logger.error(f"❌ Error en Google OAuth callback: {e}", exc_info=True)
        return RedirectResponse(url=f"{settings.frontend_url}/login/error?reason=server_error")


@router.post("/refresh")
async def refresh_access_token(request: Request):
    """
    Issues a new access_token using the refresh_token stored in the HttpOnly cookie.

    **Authentication required:** No (uses HttpOnly cookie)
    **Returns:** {"access_token": "<new_jwt>"}
    """
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token")

    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError:
        raise HTTPException(status_code=401, detail="Refresh token inválido o expirado")

    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Tipo de token incorrecto")

    email: str | None = payload.get("sub")
    role: str | None = payload.get("role")

    if not email:
        raise HTTPException(status_code=401, detail="Payload del token inválido")

    new_access_token = create_access_token(data={"sub": email, "role": role})
    logger.info(f"🔄 Access token renovado para {email}")

    return JSONResponse({"access_token": new_access_token})


@router.post("/logout")
async def logout(response: Response):
    """
    Destroys the user session by deleting the refresh token cookie.

    **Authentication required:** No
    """
    response.delete_cookie(
        key="refresh_token",
        httponly=True,
        secure=settings.jwt_cookie_secure,
        samesite="Lax",
    )
    logger.info("👋 Sesión cerrada, cookie refresh_token eliminada")
    return {"message": "Sesión cerrada correctamente"}