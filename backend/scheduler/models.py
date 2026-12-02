from django.db import models


class Timetable(models.Model):
    """A saved school setup (the input) and its latest generated timetable (the result)."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        OPTIMAL = "optimal", "Optimal"
        FEASIBLE = "feasible", "Feasible"
        INFEASIBLE = "infeasible", "Infeasible"
        INVALID = "invalid", "Needs fixing"
        TIMEOUT = "timeout", "Timed out"

    name = models.CharField(max_length=120)
    spec = models.JSONField(help_text="Days, periods, teachers, rooms, classes and lessons")
    result = models.JSONField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.name
