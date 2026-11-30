from django.urls import path

from apps.librarysettings.views import LibrarySettingsView

urlpatterns = [
    path("", LibrarySettingsView.as_view(), name="library-settings"),
]
