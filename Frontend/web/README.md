# SPSEMS web

Hey team, Aizen/Lanre here. This is the Next.js app for the SPSEMS frontend: sign in, setting up an institution, profiles, and the whole project office (admin) side on desktop and phone. Every screen is built from its Figma frame. Where I had to make something up (sample names, a bit of missing copy), I've noted it below.

Everything runs on sample data for now. Nothing talks to a backend yet.

## Running it

```bash
cd Frontend/web
npm install
npm run dev
```

Then open http://localhost:3000.

Every page works on desktop and on phones. To see the phone version, make the browser narrower than 768px (or use device mode in dev tools). On phones the sidebar turns into a tab bar, dialogs become bottom sheets, and some pages get their own phone layout.

Some pages take a `?state=` in the URL so you can jump straight to a step (a dialog open, a toast showing, and so on). Those are listed under each page.

## Pages

### Getting in

| Page | Link | Figma screens |
| --- | --- | --- |
| Splash | [/](http://localhost:3000/) | E0 |
| Sign in | [/sign-in](http://localhost:3000/sign-in) | E1, R1 (phone). `?created=1` shows E1a, the "account created" note |
| Sign in, in the university's own colours (KWASU) | [/sign-in/kwasu](http://localhost:3000/sign-in/kwasu) | E1k, R1k (phone). `?slide=1` (the crest) to `?slide=5` holds one slide still |
| Choose your role | [/create-account](http://localhost:3000/create-account) | R0 |
| Create account (student) | [/create-account/student](http://localhost:3000/create-account/student) | E2, R2 / SU (phone) |
| Create account (supervisor) | [/create-account/supervisor](http://localhost:3000/create-account/supervisor) | E2, phone version |
| Create account (project office) | [/create-account/admin](http://localhost:3000/create-account/admin) | E2, AD (phone) |
| Create account (coordinator) | [/create-account/coordinator](http://localhost:3000/create-account/coordinator) | E2, CO (phone) |
| Set up your institution | [/setup](http://localhost:3000/setup) | O1 to O4, OM1 to OM4 (phone). `?step=1` to `?step=4`, and `?step=2&edit=button` opens the colour editor |

### Profile and appearance

| Page | Link | Figma screens |
| --- | --- | --- |
| Supervisor profile | [/supervisor/profile](http://localhost:3000/supervisor/profile) | BP |
| Supervisor appearance | [/supervisor/profile/appearance](http://localhost:3000/supervisor/profile/appearance) | BA |
| Student profile | [/student/profile](http://localhost:3000/student/profile) | R15 (phone), D15 (desktop) |
| Student appearance | [/student/profile/appearance](http://localhost:3000/student/profile/appearance) | R16 (phone), D16 (desktop) |

The appearance pages have the 10 colour schemes plus light, dark and system mode. Your choice is saved in the browser and applied before the page draws, so there's no flash of the wrong colours.

### Project office (admin)

| Page | Link | Figma screens |
| --- | --- | --- |
| Cycle overview (home) | [/admin](http://localhost:3000/admin) | C1, plus AP1 on phone |
| Assign a supervisor | [/admin?state=assign](http://localhost:3000/admin?state=assign) | C2, AP2 (phone sheet) |
| Assign main and co-supervisor (postgraduate) | [/admin?state=assign-pg](http://localhost:3000/admin?state=assign-pg) | C2m, AP4 (phone sheet) |
| After assigning | [/admin?state=assigned](http://localhost:3000/admin?state=assigned) | C1b (toast showing), AP3 (phone) |
| After assigning, toast gone | [/admin?state=settled](http://localhost:3000/admin?state=settled) | C1c |
| After assigning two supervisors (phone) | [/admin?state=assigned-pg](http://localhost:3000/admin?state=assigned-pg) | AP5 |
| Clearance record | [/admin/clearance](http://localhost:3000/admin/clearance) | C3, AP6 (phone) |
| Halls for presentations | [/admin/halls](http://localhost:3000/admin/halls) | C4, AP12 (phone) |
| Add a hall | [/admin/halls?state=add](http://localhost:3000/admin/halls?state=add) | C4b, AP13 (phone sheet) |
| Hall saved | [/admin/halls?state=saved](http://localhost:3000/admin/halls?state=saved) | C4c, AP14 (phone) |
| Topics to approve | [/admin/topics](http://localhost:3000/admin/topics) | C5 |
| Topic approved and matched | [/admin/topics?state=approved](http://localhost:3000/admin/topics?state=approved) | C5b |
| Students without a topic | [/admin/topics/without](http://localhost:3000/admin/topics/without) | C6 |
| Groups confirmed | [/admin/topics/without?state=confirmed](http://localhost:3000/admin/topics/without?state=confirmed) | C6b |
| Student lists from supervisors | [/admin/students](http://localhost:3000/admin/students) | C7 |
| Smart matching | [/admin/matching](http://localhost:3000/admin/matching) | L1, AP7 (phone) |
| Training the model | [/admin/matching?state=training](http://localhost:3000/admin/matching?state=training) | L2, AP8 (phone sheet) |
| Suggestions ready | [/admin/matching?state=suggestions](http://localhost:3000/admin/matching?state=suggestions) | L3, AP9 (phone) |
| At-risk students | [/admin/matching/at-risk](http://localhost:3000/admin/matching/at-risk) | L4, AP11 (phone) |
| Assignments approved | [/admin/matching/approved](http://localhost:3000/admin/matching/approved) | L5, AP10 (phone) |
| Messages | [/admin/messages](http://localhost:3000/admin/messages) | AP15 |
| A message thread (Prof. Samuel Eze) | [/admin/messages/eze](http://localhost:3000/admin/messages/eze) | AP16 |

Most of these flows also work by clicking through, not just through the links. In smart matching, "Train model and suggest assignments" fills the progress bar and opens the suggestions on its own. "Approve 5 selected" then takes you to the overview with the new loads.

### Design system

| Page | Link | Figma screens |
| --- | --- | --- |
| Shared components | [/design-system](http://localhost:3000/design-system) | Design system page |
| States | [/design-system/states](http://localhost:3000/design-system/states) | S6 Clearance issued, S7 Supervisor at capacity, S9 No access to record |

### Not built yet (placeholders)

| Page | Link | Owner | Figma screens |
| --- | --- | --- | --- |
| Student home | [/student](http://localhost:3000/student) | Dee | R3 / D3 |
| Supervisor review queue | [/supervisor](http://localhost:3000/supervisor) | Teslim | B1 |
| Coordinator presentations | [/coordinator](http://localhost:3000/coordinator) | Teslim | K1 |

## Things worth knowing

- **Sample content I made up.** Most colour-scheme notes, the "area match" text for a few projects, and the phone assign-sheet options for every project except Bisi Adeyemi's are mine, not from Figma.
- **S6 and S7 only live on the states page for now.** The coordinator screens don't exist yet, and the real assign dialog still greys out supervisors at 42+ instead of showing the S7 warning.
- **Admin messages on desktop** has no Figma frame yet, so it uses the phone list at a sensible width.
- **`/admin/profile` doesn't exist yet**, so the Profile tab on admin phone screens goes nowhere.
- **Supervisor load bars** are drawn to true proportion (42 of 45 really is 93%). Figma had some of them full.

## Where things are

```
app/          routes (one folder per page)
components/   ui/ for shared pieces, then auth/, admin/, profile/, shell/, states/
lib/          sample data and small helpers (admin.ts, setup.ts, appearance.ts, ...)
public/       icons, the KWASU crest and campus photos
```

Shout if anything looks off against Figma. I'd rather fix it now than after the backend lands.

Aizen
