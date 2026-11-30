from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from apps.accounts.models import PermissionMatrixEntry
from apps.core.permissions import invalidate_permission_matrix_cache


@receiver([post_save, post_delete], sender=PermissionMatrixEntry)
def invalidate_matrix_cache_on_change(sender, **kwargs):
    invalidate_permission_matrix_cache()
