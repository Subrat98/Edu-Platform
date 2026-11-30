from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    StudentBookRequestViewSet,
    StudentFineViewSet,
    StudentLoanViewSet,
    StudentProfileView,
    StudentReservationViewSet,
)

router = DefaultRouter()
router.register("loans", StudentLoanViewSet, basename="student-loan")
router.register("fines", StudentFineViewSet, basename="student-fine")
router.register("reservations", StudentReservationViewSet, basename="student-reservation")
router.register("requests", StudentBookRequestViewSet, basename="student-bookrequest")

urlpatterns = [path("profile/", StudentProfileView.as_view(), name="student-profile")] + router.urls
