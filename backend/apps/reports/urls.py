from django.urls import path

from . import views

urlpatterns = [
    path("dashboard-totals/", views.DashboardTotalsView.as_view(), name="reports-dashboard-totals"),
    path("category-distribution/", views.CategoryDistributionView.as_view(), name="reports-category-distribution"),
    path("department-usage/", views.DepartmentUsageView.as_view(), name="reports-department-usage"),
    path("monthly-circulation/", views.MonthlyCirculationView.as_view(), name="reports-monthly-circulation"),
    path("overdue-summary/", views.OverdueSummaryView.as_view(), name="reports-overdue-summary"),
    path("activity-feed/", views.ActivityFeedView.as_view(), name="reports-activity-feed"),
    path("holdings-summary/", views.HoldingsSummaryView.as_view(), name="reports-holdings-summary"),
    path("department-holdings/", views.DepartmentHoldingsView.as_view(), name="reports-department-holdings"),
    path("asset-valuation/", views.AssetValuationView.as_view(), name="reports-asset-valuation"),
    path("books/", views.ReportsBooksPageView.as_view(), name="reports-books-page"),
    path("usage-report/", views.UsageReportView.as_view(), name="reports-usage-report"),
]
