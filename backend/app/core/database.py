import logging

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
from ..schemas.config import settings

# Local logger configuration
logger = logging.getLogger(__name__)

DATABASE_URL = settings.postgresql_url

# Engine creation
try:
    engine = create_async_engine(
        DATABASE_URL,
        echo=False,
        pool_size=20,
        pool_pre_ping=True # Recommended: verifies the connection is alive before using it
    )
    logger.info("Motor de base de datos (SQLAlchemy) inicializado correctamente.")
except Exception as e:
    logger.critical(f"Error fatal al crear el motor de base de datos: {e}", exc_info=True)
    raise e

# Session factory
AsyncSessionLocal = sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

# Declarative Base
Base = declarative_base()

# FastAPI dependency
async def get_db():
    """
    Async session generator for dependency injection.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except HTTPException:
            raise ## 401 or 403 errors are passed through
        except Exception as e:
            logging.error(f"Error crítico en la sesión de base de datos: {e}", exc_info=True)
            raise
        finally:
            await session.close()