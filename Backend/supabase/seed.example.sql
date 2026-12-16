-- First-run data. Copy, fill in the emails, and run it in the Supabase SQL editor after
-- `python manage.py migrate`. Create the two accounts first under Authentication -> Users -> Add user.

-- The first SPSEMS console team lead.
insert into public.console_members (user_id, name, role)
select id, 'Your name', 'team_lead' from auth.users where email = 'you@your-domain.com';

-- The first Legend Labs owner (can be the same account).
insert into public.labs_members (user_id, name, role)
select id, 'Your name', 'owner' from auth.users where email = 'you@your-domain.com';

-- Only addresses on this domain can be invited to Labs.
update public.labs_settings set allowed_email_domain = 'your-domain.com';

-- The SPSEMS project and its environments.
insert into public.labs_projects (id, name, description, summary, repo_url, stack, parts)
values (
  'spsems', 'SPSEMS',
  'Project supervision and evaluation for universities',
  'Smart project supervision and evaluation for universities.',
  'https://github.com/AdetheDev/spsems-staging',
  '["Next.js", "Django", "Flutter"]',
  '[{"name": "Web apps", "tech": "Next.js"}, {"name": "API", "tech": "Django"},
    {"name": "ML service", "tech": "Python"}, {"name": "Database", "tech": "PostgreSQL on Supabase"}]'
);
insert into public.labs_environments (id, project_id, name, kind) values
  ('staging', 'spsems', 'Staging', 'staging'),
  ('production', 'spsems', 'Production', 'production');
insert into public.labs_project_members (project_id, user_id)
select 'spsems', user_id from public.labs_members;
