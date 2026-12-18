"""
What changed in the SPSEMS console and in Legend Labs, newest first, in words its users would use.

Add a line here with every change to either app:
- CONSOLE changes show in Labs, on the SPSEMS console's project ("Console changes").
- LABS changes go into the Labs audit log when `manage.py record_changes` next runs. Audit entries
  can't be edited, so don't reword a line once it has been recorded: it would be added again.
"""

from datetime import date

CONSOLE: list[tuple[date, str]] = [
    (date(2026, 12, 18), "Page views and errors are now counted on the project's Analytics page in Labs"),
    (date(2026, 12, 18), "Added a light and dark mode switch to the side panel"),
    (date(2026, 12, 18), "Only team leads see who each task on the task sheet is assigned to"),
    (date(2026, 12, 18), "The side panel collapses to its icons when you click the SPSEMS logo"),
    (date(2026, 12, 17), "Team leads have their own team members on the Tasks page"),
    (date(2026, 12, 17), "Tasks people add for themselves wait for a lead's approval"),
]

LABS: list[tuple[date, str]] = [
    (date(2026, 12, 18), "Added a light and dark mode switch to the side panel"),
    (date(2026, 12, 18), "Added teams to each project, with team leads chosen by owners and admins"),
    (date(2026, 12, 18), "New people choose their teams when they first open Labs"),
    (date(2026, 12, 18), "Only team leads see who each task on the task sheet is assigned to"),
    (date(2026, 12, 18), "Added a list of console changes to the SPSEMS console's project"),
    (date(2026, 12, 18), "The side panel collapses to its icons when you click the Legend Labs logo"),
]
