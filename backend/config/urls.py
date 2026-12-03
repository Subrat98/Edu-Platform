from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from cms.views import (
    NoticeViewSet, DepartmentViewSet, BannerViewSet, PageViewSet, GalleryViewSet, ContactMessageViewSet, DashboardStatsView, MenuSectionViewSet, PageImageUploadView, TenantConfigView,
    HostelViewSet, HostelRoomTypeViewSet, HostelMessMenuViewSet, HostelNoticeViewSet, HostelFeeHeadViewSet, HostelFeeViewSet, DocumentViewSet,
)
from tenants.views import TenantLoginView, PlatformLoginView, PlatformMasterCatalogView, PlatformTenantViewSet
from apps.accounts.urls import auth_urlpatterns as lms_auth_urlpatterns, settings_urlpatterns as lms_settings_urlpatterns

router = DefaultRouter()
router.register('notices', NoticeViewSet, basename='notices')
router.register('departments', DepartmentViewSet, basename='departments')
router.register('banners', BannerViewSet, basename='banners')
router.register('pages', PageViewSet, basename='pages')
router.register('menu-sections', MenuSectionViewSet, basename='menu-sections')
router.register('gallery', GalleryViewSet, basename='gallery')
router.register('contact-messages', ContactMessageViewSet, basename='contact-messages')
router.register('hostels', HostelViewSet, basename='hostels')
router.register('hostel-room-types', HostelRoomTypeViewSet, basename='hostel-room-types')
router.register('hostel-mess-menu', HostelMessMenuViewSet, basename='hostel-mess-menu')
router.register('hostel-notices', HostelNoticeViewSet, basename='hostel-notices')
router.register('hostel-fee-heads', HostelFeeHeadViewSet, basename='hostel-fee-heads')
router.register('hostel-fees', HostelFeeViewSet, basename='hostel-fees')
router.register('documents', DocumentViewSet, basename='documents')
platform_router = DefaultRouter()
platform_router.register('tenants', PlatformTenantViewSet, basename='platform-tenants')

urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('api/auth/token/', TenantLoginView.as_view(), name='tenant-token'),
    path('api/auth/token/refresh/', TokenRefreshView.as_view(), name='token-refresh'),
    path('api/dashboard/', DashboardStatsView.as_view()),
    path('api/tenant-config/', TenantConfigView.as_view()),
    path('api/upload-image/', PageImageUploadView.as_view()),
    path('api/platform/login/', PlatformLoginView.as_view()),
    path('api/platform/master-catalog/', PlatformMasterCatalogView.as_view()),
    path('api/platform/', include(platform_router.urls)),
    path('api/erp/', include('erp.urls')),
    path('api/lms/auth/', include(lms_auth_urlpatterns)),
    path('api/lms/settings/', include(lms_settings_urlpatterns)),
    path('api/lms/settings/', include('apps.librarysettings.urls')),
    path('api/lms/student/', include('apps.circulation.student_urls')),
    path('api/lms/reports/', include('apps.reports.urls')),
    path('api/lms/', include('apps.accounts.urls')),
    path('api/lms/', include('apps.catalogue.urls')),
    path('api/lms/', include('apps.members.urls')),
    path('api/lms/', include('apps.circulation.urls')),
    path('api/lms/', include('apps.notifications.urls')),
    path('api/lms/', include('apps.notices.urls')),
    path('api/lms/', include('apps.journals.urls')),
    path('api/', include(router.urls)),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
