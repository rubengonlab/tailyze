import logging
import sys

# Log format:
# [Date] Level [Module:Line] Message
LOG_FORMAT = "[%(asctime)s] %(levelname)s [%(name)s:%(lineno)d] %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"


def setup_logging():
    """
    Configures the application root logger.

    1. Sets the global level to INFO.
    2. Defines the output format.
    3. Redirects everything to stdout (console) so Docker captures the logs.
    4. Silences noisy third-party libraries.
    """

    # 1. Get the root logger
    logger = logging.getLogger()

    # If it already has handlers (from uvicorn or pytest), clear them
    # to avoid duplicate messages.
    if logger.hasHandlers():
        logger.handlers.clear()

    logger.setLevel(logging.INFO)

    # 2. Create the formatter
    formatter = logging.Formatter(fmt=LOG_FORMAT, datefmt=DATE_FORMAT)

    # 3. Create the Console Handler (Standard Output)
    # Using sys.stdout is crucial in containerized environments (Docker/K8s)
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)

    # Add the handler to the root logger
    logger.addHandler(console_handler)

    # 4. Adjust third-party library log levels (reduce noise)

    # SQLAlchemy: only show WARNING or above (hides raw SQL queries)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("sqlalchemy.pool").setLevel(logging.WARNING)

    # Uvicorn: hide normal access logs if desired, or leave at INFO
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.error").setLevel(logging.INFO)

    # HTTPX: hide each internal HTTP request (metrics)
    logging.getLogger("httpx").setLevel(logging.WARNING)

    # Multipart: can be very noisy during file uploads
    logging.getLogger("multipart").setLevel(logging.WARNING)

    # Startup test
    # logger.info("Sistema de Logging inicializado correctamente.")