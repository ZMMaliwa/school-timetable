from rest_framework import serializers

from .models import Timetable

# Size limits keep a public demo on a free server responsive.
LIMITS = {"days": 7, "periods": 12, "teachers": 80, "rooms": 60, "classes": 40, "lessons": 500}


def validate_spec(spec):
    if not isinstance(spec, dict):
        raise serializers.ValidationError("Expected an object.")
    days = spec.get("days")
    if not isinstance(days, list) or not all(isinstance(d, str) and d.strip() for d in days):
        raise serializers.ValidationError({"days": "A list of day names is required."})
    try:
        periods = int(spec.get("periods"))
    except (TypeError, ValueError):
        raise serializers.ValidationError({"periods": "A whole number is required."})
    if not 1 <= periods <= LIMITS["periods"]:
        raise serializers.ValidationError({"periods": f"Use between 1 and {LIMITS['periods']} periods."})
    if len(days) > LIMITS["days"]:
        raise serializers.ValidationError({"days": f"At most {LIMITS['days']} days."})
    for key in ("teachers", "rooms", "classes", "lessons"):
        items = spec.get(key, [])
        if not isinstance(items, list) or not all(isinstance(i, dict) for i in items):
            raise serializers.ValidationError({key: "A list of objects is required."})
        if len(items) > LIMITS[key]:
            raise serializers.ValidationError({key: f"At most {LIMITS[key]} {key}."})
    options = spec.get("options") or {}
    if not isinstance(options, dict):
        raise serializers.ValidationError({"options": "Expected an object."})
    # Never let a request run the solver for longer than 20 seconds.
    options["time_limit"] = max(1, min(float(options.get("time_limit") or 15), 20))
    spec["options"] = options
    return spec


class SpecSerializer(serializers.Serializer):
    spec = serializers.JSONField(validators=[validate_spec])


class TimetableSerializer(serializers.ModelSerializer):
    spec = serializers.JSONField(validators=[validate_spec])

    class Meta:
        model = Timetable
        fields = ["id", "name", "spec", "result", "status", "created_at", "updated_at"]
        read_only_fields = ["result", "status", "created_at", "updated_at"]


class TimetableListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Timetable
        fields = ["id", "name", "status", "updated_at"]
