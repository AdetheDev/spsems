"""
Teams inside an app: which lead each person reports to, and who may manage whose tasks.

The owner is the Labs owner, in both apps: they arrange the teams and can manage everyone.
Leads (Labs admins, console team leads) manage the people placed under them. Someone with no
lead can be handled by any lead, so nobody's tasks get stuck. If the owner isn't on the
console team, its team leads arrange the console's teams between them.
"""

from dataclasses import dataclass

from django.http import HttpRequest, HttpResponse
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from .http import ApiError, methods, ok, parse_uuid, read_json
from .members import Member, _member_model, find_member
from .models import TeamPlacement
from .profile import _me

LEADS = {"labs": ("owner", "admin"), "console": ("team_lead",)}


@dataclass(frozen=True)
class Teams:
    app: str
    roles: dict[str, str]  # user_id -> role, for everyone on the team
    leads_of: dict[str, str]  # member user_id -> their lead's user_id (current leads only)
    owners: frozenset[str]  # Labs owners who are on this app's team

    def is_top(self, user_id: str) -> bool:
        return user_id in self.owners

    def is_lead(self, user_id: str) -> bool:
        return self.is_top(user_id) or self.roles.get(user_id) in LEADS[self.app]

    def lead_of(self, user_id: str) -> str | None:
        return self.leads_of.get(user_id)

    def can_arrange(self, user_id: str) -> bool:
        return self.is_top(user_id) if self.owners else self.is_lead(user_id)

    def can_manage(self, me: str, person: str | None) -> bool:
        """Can `me` assign `person` tasks and approve theirs?"""
        if self.is_top(me) or (person is not None and person == me and self.is_lead(me)):
            return True
        if not self.is_lead(me):
            return False
        if person is None or person not in self.roles:
            return True  # they've left the team: any lead can tidy up
        if self.is_lead(person):
            # Leads answer to the owner; with no owner on the team, leads work side by side.
            return not self.owners
        lead = self.lead_of(person)
        return lead is None or lead == me

    def team_of(self, lead: str) -> list[str]:
        return [member for member, their_lead in self.leads_of.items() if their_lead == lead]


def load(app: str) -> Teams:
    from labs.models import LabsMember

    roles = {str(u): r for u, r in _member_model(app).objects.values_list("user_id", "role")}
    owners = frozenset(
        u
        for u in map(str, LabsMember.objects.filter(role="owner").values_list("user_id", flat=True))
        if u in roles
    )
    leads_of = {}
    for member, lead in TeamPlacement.objects.filter(app=app).values_list("member_id", "lead_id"):
        member, lead = str(member), str(lead)
        # Ignore placements left over from someone who has left or is now a lead themselves,
        # and ones whose lead has left or stepped down.
        if (
            member in roles
            and member not in owners
            and roles[member] not in LEADS[app]
            and (roles.get(lead) in LEADS[app] or lead in owners)
        ):
            leads_of[member] = lead
    return Teams(app, roles, leads_of, owners)


class LeadBody(BaseModel):
    lead_id: str | None = None

    model_config = ConfigDict(alias_generator=to_camel)


@methods("POST")
def set_lead(request: HttpRequest, app: str, user_id: str) -> HttpResponse:
    """Puts a team member under a lead, or (leadId null) takes them out of any team."""
    me: Member = _me(request, app)
    teams = load(app)
    if not teams.can_arrange(me.user_id):
        who = "the owner" if teams.owners else "a team lead"
        raise ApiError(403, "forbidden", f"Only {who} can arrange the teams.")
    member = find_member(app, str(parse_uuid(user_id)))
    if member is None:
        raise ApiError(400, "invalid_input", "That person isn't on the team.")
    if teams.is_lead(member.user_id):
        raise ApiError(400, "invalid_input", "Leads aren't placed under another lead.")
    body = read_json(request, LeadBody)
    if body.lead_id is None:
        TeamPlacement.objects.filter(app=app, member_id=member.user_id).delete()
        return ok({"ok": True})
    lead = str(parse_uuid(body.lead_id))
    if not teams.is_lead(lead):
        raise ApiError(400, "invalid_input", "Pick someone who is a lead.")
    TeamPlacement.objects.update_or_create(app=app, member_id=member.user_id, defaults={"lead_id": lead})
    return ok({"ok": True})
