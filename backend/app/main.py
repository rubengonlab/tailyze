import asyncio
import httpx
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .core.database import AsyncSessionLocal
from .core.logger import setup_logging
from .api.devices import router as devices_router
from .api.logs import router as logs_router
from .api.auth import router as tailscale_auth
from .services.metrics.metrics_service import collect_metrics, discover_nodes
from .services.alerts.alerts_service import check_alerts_task
from .services.metrics import metrics_service as mc
from .services.users.users_service import ensure_owner_exists
from .api.exception_handler import general_exception_handler
from .api.users import router as users_auth
from .api.alerts import router as alerts_router
from .api.tailscale import router as tailscale_router
from .api.config import router as config_router
from .schemas.config import settings

# CENTRAL LOGGING CONFIGURATION
setup_logging()
logger = logging.getLogger(__name__)

tasks = []


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifecycle: Startup and Shutdown.
    """
    logger.info("🚀 Iniciando Backend y servicios auxiliares...")

    # Global HTTP client configuration
    mc.HTTP_CLIENT = httpx.AsyncClient(
        follow_redirects=False,
        verify=False,
        timeout=5.0
    )
    logger.info("Cliente HTTP asíncrono inicializado.")

    async with AsyncSessionLocal() as session: ## Find Tailnet owner and add to the user whitelist
        await ensure_owner_exists(session)

    # Start background tasks
    task_nodes = asyncio.create_task(discover_nodes(interval=60))
    task_metrics = asyncio.create_task(collect_metrics(interval=10))
    task_alerts = asyncio.create_task(check_alerts_task(interval=60))

    tasks.extend([task_nodes, task_metrics, task_alerts])
    logger.info(f"Tareas en segundo plano iniciadas: {len(tasks)}")

    # --- APPLICATION RUNNING ---
    yield
    # --- APPLICATION SHUTTING DOWN ---

    logger.info("🛑 Deteniendo aplicación...")

    # Close HTTP client
    if mc.HTTP_CLIENT:
        await mc.HTTP_CLIENT.aclose()
        logger.info("Cliente HTTP cerrado.")

    # Cancel tasks
    for t in tasks:
        t.cancel()

    # Wait for tasks to finish
    results = await asyncio.gather(*tasks, return_exceptions=True)

    # Log errors if tasks failed to close
    for res in results:
        if isinstance(res, Exception) and not isinstance(res, asyncio.CancelledError):
            logger.error(f"Error al cerrar una tarea: {res}")

    logger.info("Todas las tareas detenidas correctamente. Bye!")


# APP DEFINITION
app = FastAPI(
    title="Backend Monitor",
    contact={
        "name": "Rubén González Laballós",
        "email": "r.gonzalez3@udc.es",
    },
    lifespan=lifespan
)

# CORS CONFIGURATION
cors_origins = [origin.strip() for origin in settings.cors_origins.split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
logger.info(f"CORS configurado para orígenes: {cors_origins}")

# ROUTER REGISTRATION
app.include_router(devices_router)
app.include_router(logs_router)
app.include_router(tailscale_auth)
app.include_router(users_auth)
app.include_router(alerts_router)
app.include_router(tailscale_router)
app.include_router(config_router)

# GLOBAL EXCEPTION HANDLER
app.add_exception_handler(Exception, general_exception_handler)

logger.info("Configuración de FastAPI cargada correctamente.")