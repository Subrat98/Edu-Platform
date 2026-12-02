from rest_framework.generics import RetrieveUpdateAPIView

from apps.core.choices import Module
from apps.core.permissions import HasModulePermission
from apps.librarysettings.models import LibrarySettings
from apps.librarysettings.serializers import LibrarySettingsSerializer


class LibrarySettingsView(RetrieveUpdateAPIView):
    """GET/PUT /api/settings/ — singleton library configuration."""

    serializer_class = LibrarySettingsSerializer
    permission_classes = [HasModulePermission]
    permission_module = Module.LIBRARY_SETTINGS

    def get_object(self):
        return LibrarySettings.load()
