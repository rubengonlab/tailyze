import logging
import traceback
from fastapi import Request, HTTPException
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


async def general_exception_handler(request: Request, exc: Exception):
    """
    Catches any unhandled exception in the API.
    """

    # If it's an explicit HTTP exception (e.g. 404, 401), let FastAPI handle it
    # or return a JSONResponse to customize the JSON format.
    if isinstance(exc, HTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail}
        )

    # For unexpected errors (bugs, crashes), log the full traceback
    error_trace = "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))
    logger.error(f"🔥 Error NO controlado en {request.method} {request.url}:\n{error_trace}")

    return JSONResponse(
        status_code=500,
        content={
            "message": "Error interno del servidor",
            "detail": str(exc),
            "path": str(request.url)
        }
    )