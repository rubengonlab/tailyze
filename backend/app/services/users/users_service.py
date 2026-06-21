import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ...models.users import AllowedUser
from ..tailscale.tailscale_service import get_tailnet_owner, get_tailscale_token

logger = logging.getLogger(__name__)


async def ensure_owner_exists(db: AsyncSession):
    """
    1. Queries the Tailscale API to find out who the Owner is.
    2. Checks if they already exist in the database.
    3. If not, creates them with the 'owner' role.
    """
    try:
        logger.info("🔍 Buscando Owner en la Tailnet...")
        token = await get_tailscale_token()
        owner_email = await get_tailnet_owner(token)

        # Search in DB
        result = await db.execute(select(AllowedUser).where(AllowedUser.email == owner_email))
        user = result.scalars().first()

        if not user:
            logger.info(f"🆕 Owner '{owner_email}' no encontrado en BD. Creando cuenta Owner...")
            new_owner = AllowedUser(email=owner_email, role="owner")
            db.add(new_owner)
            await db.commit()
            logger.info("✅ Owner registrado correctamente.")
        else:
            logger.info(f"Owner {owner_email} ya existe en BD.")
    except Exception as e:
        logger.error(f"❌ Error crítico en Bootstrap de Owner: {e}")
        # Not raising to avoid preventing the server from starting