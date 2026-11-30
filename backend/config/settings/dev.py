from .base import *  # noqa: F401,F403

DEBUG = True

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",  # noqa: F405
    }
}

CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

EMAIL_BACKEND = env(
    "EMAIL_BACKEND",
    default=(
        "django.core.mail.backends.smtp.EmailBackend"
        if env("EMAIL_HOST_USER", default="")
        else "django.core.mail.backends.console.EmailBackend"
    ),
)

# No local Redis required to run the dev server. The permission-matrix cache
# (apps/core/permissions.py) just falls back to per-process memory instead
# of a shared Redis cache — fine for a single `runserver` process. Celery
# Beat's notification sweep still needs a real broker (CELERY_BROKER_URL) if
# you want to run `celery -A config worker`/`beat` locally.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}
