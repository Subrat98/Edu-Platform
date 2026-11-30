from rest_framework.routers import DefaultRouter

from .views import JournalViewSet

router = DefaultRouter()
router.register("journals", JournalViewSet, basename="journal")

urlpatterns = router.urls
