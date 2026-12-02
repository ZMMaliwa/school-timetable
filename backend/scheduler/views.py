import csv

from django.http import HttpResponse
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from . import solver
from .models import Timetable
from .sample import sample_spec
from .serializers import SpecSerializer, TimetableListSerializer, TimetableSerializer


class SolveThrottle(AnonRateThrottle):
    """Solving is CPU-heavy, so it has its own, lower per-IP limit."""

    scope = "solve"


def run_solver(spec: dict) -> dict:
    result = solver.solve(spec).as_dict()
    if result["entries"]:
        # Belt and braces: re-check the finished timetable independently of the model.
        result["issues"] = solver.verify(spec, result["entries"])
    return result


@api_view(["GET"])
@throttle_classes([])  # the host polls this constantly
def health(request):
    return Response({"ok": True})


@api_view(["GET"])
def sample(request):
    return Response(sample_spec())


@api_view(["POST"])
@throttle_classes([SolveThrottle])
def solve(request):
    """Solve a setup without saving it."""
    s = SpecSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    return Response(run_solver(s.validated_data["spec"]))


class TimetableViewSet(viewsets.ModelViewSet):
    queryset = Timetable.objects.all()

    def get_serializer_class(self):
        return TimetableListSerializer if self.action == "list" else TimetableSerializer

    @action(detail=True, methods=["post"], throttle_classes=[SolveThrottle])
    def solve(self, request, pk=None):
        timetable = self.get_object()
        result = run_solver(timetable.spec)
        timetable.result, timetable.status = result, result["status"]
        timetable.save(update_fields=["result", "status", "updated_at"])
        return Response(TimetableSerializer(timetable).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["get"], url_path="export")
    def export_csv(self, request, pk=None):
        timetable = self.get_object()
        entries = (timetable.result or {}).get("entries") or []
        if not entries:
            return Response({"detail": "Generate the timetable first."}, status=status.HTTP_400_BAD_REQUEST)
        spec = timetable.spec
        names = {
            kind: {str(i["id"]): i.get("name", i["id"]) for i in spec.get(kind, [])}
            for kind in ("teachers", "rooms", "classes")
        }
        response = HttpResponse(content_type="text/csv")
        safe = "".join(c for c in timetable.name if c.isalnum() or c in " -_").strip() or "timetable"
        response["Content-Disposition"] = f'attachment; filename="{safe}.csv"'
        writer = csv.writer(response)
        writer.writerow(["Day", "Period", "Class", "Subject", "Teacher", "Room"])
        for e in entries:
            writer.writerow(
                [
                    spec["days"][e["day"]],
                    e["period"] + 1,
                    names["classes"].get(e["class"], e["class"]),
                    e["subject"],
                    names["teachers"].get(e["teacher"], e["teacher"]),
                    names["rooms"].get(e["room"], e["room"]),
                ]
            )
        return response
