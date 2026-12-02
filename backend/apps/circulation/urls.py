from rest_framework.routers import DefaultRouter

from .views import BookRequestViewSet, FineViewSet, LoanViewSet, ReservationViewSet

router = DefaultRouter()
router.register("loans", LoanViewSet, basename="loan")
router.register("fines", FineViewSet, basename="fine")
router.register("reservations", ReservationViewSet, basename="reservation")
router.register("requests", BookRequestViewSet, basename="bookrequest")

urlpatterns = router.urls
