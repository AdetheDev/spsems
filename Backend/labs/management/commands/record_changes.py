"""Writes new Legend Labs changes (labs/changelog.py) to the audit log. Safe to run again."""

from django.core.management.base import BaseCommand

from labs.changelog import LABS
from labs.models import LabsAuditEntry

ACTOR = "Legend Labs update"


class Command(BaseCommand):
    help = __doc__

    def handle(self, *args, **options):
        done = set(LabsAuditEntry.objects.filter(actor_name=ACTOR).values_list("action", flat=True))
        actions = [f"{text} ({day:%d %B %Y})" for day, text in reversed(LABS)]
        new = [a for a in actions if a not in done]
        for action in new:
            LabsAuditEntry.objects.create(actor_name=ACTOR, action=action)
        self.stdout.write(f"Recorded {len(new)} change(s) in the Labs audit log.")
