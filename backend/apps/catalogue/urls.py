from rest_framework.routers import DefaultRouter

from .views import BookCopyViewSet, BookViewSet

router = DefaultRouter()
router.register("books", BookViewSet, basename="book")
router.register("copies", BookCopyViewSet, basename="bookcopy")

urlpatterns = router.urls
