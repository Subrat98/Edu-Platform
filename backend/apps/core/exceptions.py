import logging

from django.core.exceptions import ObjectDoesNotExist
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.db import IntegrityError
from django.http import Http404
from rest_framework import exceptions as drf_exceptions
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """Normalizes a few non-DRF exceptions into proper DRF exceptions before
    delegating to DRF's default handler, so every error response keeps the
    same `{"detail": "..."}` (or field-error) shape the frontend already
    expects from its current `{success, error}` store results."""
    if isinstance(exc, (Http404, ObjectDoesNotExist)):
        exc = drf_exceptions.NotFound(str(exc) or "Not found.")
    elif isinstance(exc, DjangoPermissionDenied):
        exc = drf_exceptions.PermissionDenied(
            str(exc) or "You do not have permission to perform this action."
        )
    elif isinstance(exc, IntegrityError):
        logger.warning("Integrity error while handling request: %s", exc)
        exc = drf_exceptions.ValidationError({"detail": "This operation conflicts with existing data."})

    return drf_exception_handler(exc, context)
