from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    CourseViewSet,
    ErpAuditLogViewSet,
    ErpBootstrapView,
    ErpLoginView,
    ErpSsoIssueView,
    ErpSsoVerifyView,
    ErpUserPermissionsView,
    ErpUserViewSet,
    ExamFormViewSet,
    ExamMarkViewSet,
    ExamResultsView,
    ExamRevaluationViewSet,
    ExamScheduleViewSet,
    ExpenseRecordViewSet,
    FeePaymentViewSet,
    FeeStructureViewSet,
    FinancialSummaryView,
    HostelAllocationViewSet,
    PayrollRecordViewSet,
    PlacementDriveViewSet,
    StaffLeaveRequestViewSet,
    StudentAttendanceViewSet,
    SubjectViewSet,
)

router = DefaultRouter()
router.register('users', ErpUserViewSet, basename='erp-users')
router.register('audit-logs', ErpAuditLogViewSet, basename='erp-audit-logs')
router.register('courses', CourseViewSet, basename='erp-courses')
router.register('subjects', SubjectViewSet, basename='erp-subjects')
router.register('exam-schedules', ExamScheduleViewSet, basename='erp-exam-schedules')
router.register('exam-forms', ExamFormViewSet, basename='erp-exam-forms')
router.register('exam-marks', ExamMarkViewSet, basename='erp-exam-marks')
router.register('exam-revaluations', ExamRevaluationViewSet, basename='erp-exam-revaluations')
router.register('fee-structures', FeeStructureViewSet, basename='erp-fee-structures')
router.register('fee-payments', FeePaymentViewSet, basename='erp-fee-payments')
router.register('payroll', PayrollRecordViewSet, basename='erp-payroll')
router.register('expenses', ExpenseRecordViewSet, basename='erp-expenses')
router.register('attendance', StudentAttendanceViewSet, basename='erp-attendance')
router.register('staff-leaves', StaffLeaveRequestViewSet, basename='erp-staff-leaves')
router.register('hostel-allocations', HostelAllocationViewSet, basename='erp-hostel-allocations')
router.register('placement-drives', PlacementDriveViewSet, basename='erp-placement-drives')

urlpatterns = [
    path('auth/login/', ErpLoginView.as_view(), name='erp-login'),
    path('rbac-matrix/', ErpBootstrapView.as_view(), name='erp-rbac-matrix'),
    path('users/<int:pk>/permissions/', ErpUserPermissionsView.as_view(), name='erp-user-permissions'),
    path('sso/library-token/', ErpSsoIssueView.as_view(), name='erp-sso-library-token'),
    path('sso/verify/', ErpSsoVerifyView.as_view(), name='erp-sso-verify'),
    path('exam-results/', ExamResultsView.as_view(), name='erp-exam-results'),
    path('financial-summary/', FinancialSummaryView.as_view(), name='erp-financial-summary'),
    path('', include(router.urls)),
]
