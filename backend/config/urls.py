from django.contrib import admin
from django.urls import include, path, re_path
from django.views.generic import TemplateView
from rest_framework.routers import DefaultRouter

from scheduler import views

router = DefaultRouter()
router.register("timetables", views.TimetableViewSet, basename="timetable")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", views.health, name="health"),
    path("api/sample/", views.sample, name="sample"),
    path("api/solve/", views.solve, name="solve"),
    path("api/", include(router.urls)),
    # Everything else is the React app (built into frontend/dist/index.html).
    re_path(r"^(?!api/|admin/|static/).*$", TemplateView.as_view(template_name="index.html")),
]
