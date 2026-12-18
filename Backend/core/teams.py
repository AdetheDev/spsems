"""
Who leads whom inside an app, and so who may manage whose tasks.

Labs: people are on teams, per project, and each team has its own leads (labs/teams.py). A team
lead manages the people on the teams they lead. Admins manage the teams they lead, plus anyone
who has no team lead.

Console: team leads manage the people placed under them (TeamPlacement), and anyone placed under
nobody. The owner arranges this, or the team leads between them if the owner isn't on the team.

In both, the Labs owner can manage everyone.
"""

from dataclasses import dataclass

from django.http import HttpRequest, HttpResponse
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from .http import ApiError, methods, ok, parse_uuid, read_json
from .members import Member, _member_model, find_member
from .models import TeamPlacement
from .profile import _me

# Roles that lead whatever teams there are, and look after people who have no lead.
SENIOR = {"labs": ("owner", "admin"), "console": ("team_lead",)}


@dataclass(frozen=True)
class Teams:
    app: str
    roles: dict[str, str]  # user_id -> role, for everyone in the app
    leads_of: dict[str, frozenset[str]]  # user_id -> the people who lead them
    team_leads: frozenset[str]  # Labs: everyone who leads at least one team
    owners: frozenset[str]  # Labs owners who are in this app

    def is_top(self, user_id: str) -> bool:
        return user_id in self.owners

    def is_senior(self, user_id: str) -> bool:
        return self.is_top(user_id) or self.roles.get(user_id) in SENIOR[self.app]

    def is_lead(self, user_id: str) -> bool:
        return self.is_senior(user_id) or user_id in self.team_leads

    def lead_of(self, user_id: str) -> str | None:
        """The console's one lead per person."""
        return next(iter(self.leads_of.get(user_id, ())), None)

    def can_arrange(self, user_id: str) -> bool:
        """Place people under leads: the console only. Labs teams are arranged on each project."""
        if self.app != "console":
            return False
        return self.is_top(user_id) if self.owners else self.is_lead(user_id)

    def can_manage(self, me: str, person: str | None) -> bool:
        """Can `me` assign `person` tasks and approve theirs?"""
        if self.is_top(me) or (person is not None and person == me and self.is_lead(me)):
            return True
        if person is not None and me in self.leads_of.get(person, ()):
            return True
        if not self.is_senior(me):
            return False
        if person is None or person not in self.roles:
            return True  # they've left: any senior can tidy up
        if self.is_senior(person):
            # Seniors answer to the owner; with no owner here, they work side by side.
            return not self.owners
        return not self.leads_of.get(person)

    def team_of(self, lead: str) -> list[str]:
        return [member for member, leads in self.leads_of.items() if lead in leads]


def load(app: str) -> Teams:
    from labs.models import LabsMember

    roles = {str(u): r for u, r in _member_model(app).objects.values_list("user_id", "role")}
    owners = frozenset(
        u
        for u in map(str, LabsMember.objects.filter(role="owner").values_list("user_id", flat=True))
        if u in roles
    )
    if app == "labs":
        leads_of, team_leads = _labs_leads(owners)
    else:
        leads_of, team_leads = _console_leads(roles, owners), frozenset()
    return Teams(app, roles, leads_of, team_leads, owners)


def _labs_leads(owners: frozenset[str]) -> tuple[dict[str, frozenset[str]], frozenset[str]]:
    from labs.models import TeamMember

    leads: dict[str, set[str]] = {}  # team -> its leads
    members: dict[str, set[str]] = {}  # team -> everyone else on it
    for team, user, is_lead in TeamMember.objects.values_list("team_id", "member_id", "is_lead"):
        (leads if is_lead else members).setdefault(str(team), set()).add(str(user))
    leads_of: dict[str, frozenset[str]] = {}
    for team, people in members.items():
        for person in people - owners:  # nobody manages the owner's tasks
            leads_of[person] = leads_of.get(person, frozenset()) | leads.get(team, set())
    return leads_of, frozenset().union(*leads.values())


def _console_leads(roles: dict[str, str], owners: frozenset[str]) -> dict[str, frozenset[str]]:
    leads_of = {}
    placements = TeamPlacement.objects.filter(app="console").values_list("member_id", "lead_id")
    for member, lead in placements:
        member, lead = str(member), str(lead)
        # Ignore placements left over from someone who has left or is now a lead themselves,
        # and ones whose lead has left or stepped down.
        if (
            member in roles
            and member not in owners
            and roles[member] not in SENIOR["console"]
            and (roles.get(lead) in SENIOR["console"] or lead in owners)
        ):
            leads_of[member] = frozenset((lead,))
    return leads_of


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
