-- e-PTW full backend. Run once, after the profiles table already exists.

create function private.my_role() returns text
  language sql stable security definer set search_path = ''
  as $$ select role from public.profiles where id = (select auth.uid()) and status = 'Active' $$;
grant execute on function private.my_role() to authenticated;

-- Active staff need each other's names (approver lists, personnel pickers).
-- Added next to the existing policy; nothing is removed.
create policy "active staff read all profiles" on public.profiles for select to authenticated
  using ((select private.my_role()) is not null);

-- ---------- admin configuration ----------
create table public.app_config (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
create policy "staff read config" on public.app_config for select to authenticated using ((select private.my_role()) is not null);
create policy "admin adds config" on public.app_config for insert to authenticated with check ((select private.is_admin()));
create policy "admin edits config" on public.app_config for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
revoke all on public.app_config from anon, authenticated;
grant select, insert, update on public.app_config to authenticated;

-- ---------- permits ----------
create sequence public.permit_no;
revoke all on sequence public.permit_no from anon, authenticated;

create table public.permits (
  id text primary key,
  requester uuid not null references public.profiles(id),
  status text not null check (status in ('submitted','review','returned','hold','approved','active','suspended','completed','closed','rejected','cancelled')),
  stage int not null default 0,
  revision int not null default 1,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index permits_requester_idx on public.permits (requester);
alter table public.permits enable row level security;
create policy "own permits, or all for reviewers" on public.permits for select to authenticated
  using ((select private.my_role()) is not null
    and (requester = (select auth.uid()) or (select private.my_role()) not in ('Requester','Site Supervisor')));
-- Read only through the API; every change goes through the functions below
revoke all on public.permits from anon, authenticated;
grant select on public.permits to authenticated;

create function private.history_entry(p_action text, p_stage text, p_comment text, p_rev int) returns jsonb
  language sql stable set search_path = ''
  as $$ select jsonb_strip_nulls(jsonb_build_object('action', p_action, 'stage', p_stage, 'by', (select auth.uid()),
    'at', to_char(now() at time zone 'Asia/Manila', 'YYYY-MM-DD"T"HH24:MI'), 'comment', coalesce(p_comment, ''), 'rev', p_rev)) $$;

create function public.submit_permit(p_data jsonb, p_editing text default null) returns text
  language plpgsql security definer set search_path = ''
  as $$
declare
  me uuid := auth.uid();
  my_role text := private.my_role();
  old public.permits;
  stages jsonb;
  flow jsonb;
  body jsonb;
  new_id text;
  rev int;
begin
  if my_role is null or my_role not in ('Requester','Site Supervisor') then
    raise exception 'Only requesters can submit permits';
  end if;
  if coalesce(trim(p_data->>'title'), '') = '' or coalesce(p_data->>'start', '') = '' or coalesce(p_data->>'end', '') = '' then
    raise exception 'Title and dates are required';
  end if;

  select data->'workflow' into stages from public.app_config where id = 1;
  if stages is null or jsonb_array_length(stages) = 0 then
    stages := '[{"id":"s1","name":"Project Owner","role":"Project Owner","mandatory":false},
      {"id":"s2","name":"Area Owner","role":"Area Owner","mandatory":false},
      {"id":"s3","name":"Engineering Department","role":"Engineering","mandatory":true},
      {"id":"s4","name":"OSH Department","role":"OSH","mandatory":true},
      {"id":"s5","name":"Security Department","role":"Security","mandatory":true}]';
  end if;
  -- Keep the approver the admin assigned; otherwise take the first active account with the stage role
  select jsonb_agg(s || jsonb_build_object('userId', coalesce(
      (select p.id from public.profiles p where p.id::text = s->>'userId' and p.status = 'Active'),
      (select p.id from public.profiles p where p.role = s->>'role' and p.status = 'Active' order by p.created_at limit 1))) order by n)
    into flow from jsonb_array_elements(stages) with ordinality as t(s, n);

  select coalesce(jsonb_object_agg(key, value), '{}') into body from jsonb_each(p_data)
    where key in ('title','scope','building','floor','zone','asset','supervisor','personnel','start','end','from','to','activities','forms','docs','formDefs');
  body := body || jsonb_build_object('flow', flow);

  if p_editing is not null then
    select * into old from public.permits where id = p_editing for update;
    if old.id is null or old.requester <> me or old.status <> 'returned' then
      raise exception 'This permit cannot be revised';
    end if;
    rev := old.revision + 1;
    body := body || jsonb_build_object('history', (old.data->'history') || jsonb_build_array(private.history_entry('submitted', null, '', rev)));
    update public.permits set data = body, status = 'submitted', stage = 0, revision = rev, updated_at = now() where id = p_editing;
    return p_editing;
  end if;

  new_id := 'PTW-' || to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-' || lpad(nextval('public.permit_no')::text, 4, '0');
  body := body || jsonb_build_object('history', jsonb_build_array(private.history_entry('submitted', null, '', 1)));
  insert into public.permits (id, requester, status, data) values (new_id, me, 'submitted', body);
  return new_id;
end $$;

create function public.decide_permit(p_id text, p_action text, p_comment text default '', p_end date default null) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare
  my_role text := private.my_role();
  p public.permits;
  step jsonb;
  is_stage boolean;
  is_approver boolean;
  is_owner boolean;
  in_review boolean;
  new_status text;
  new_stage int;
  body jsonb;
begin
  if my_role is null then raise exception 'Your account is not active'; end if;
  select * into p from public.permits where id = p_id for update;
  if p.id is null then raise exception 'Permit not found'; end if;

  step := p.data->'flow'->p.stage;
  is_stage := coalesce(my_role = step->>'role', false) or coalesce(auth.uid()::text = step->>'userId', false);
  is_approver := my_role in ('Project Owner','Area Owner','Engineering','OSH','Security');
  is_owner := p.requester = auth.uid();
  in_review := p.status in ('submitted','review');
  new_status := p.status;
  new_stage := p.stage;
  body := p.data;

  if p_action in ('returned','rejected','hold','suspended','extended','cancelled') and coalesce(trim(p_comment), '') = '' then
    raise exception 'A reason is required';
  end if;

  if p_action = 'approved' and in_review and is_stage then
    new_stage := p.stage + 1;
    new_status := case when new_stage >= jsonb_array_length(p.data->'flow') then 'approved' else 'review' end;
  elsif p_action in ('returned','hold') and in_review and is_stage then new_status := p_action;
  elsif p_action = 'rejected' and (in_review or p.status = 'hold') and is_stage then new_status := 'rejected';
  elsif p_action = 'resumed' and p.status = 'hold' and is_stage then new_status := 'review';
  elsif p_action = 'cancelled' and is_owner and p.status in ('submitted','review','returned') then new_status := 'cancelled';
  elsif p_action = 'activated' and is_approver and p.status in ('approved','suspended') then new_status := 'active';
  elsif p_action = 'suspended' and is_approver and p.status = 'active' then new_status := 'suspended';
  elsif p_action = 'extended' and is_approver and p.status = 'active' and p_end > (p.data->>'end')::date then
    body := jsonb_set(body, '{end}', to_jsonb(p_end::text));
  elsif p_action = 'completed' and (is_owner or is_approver) and p.status = 'active' then new_status := 'completed';
  elsif p_action = 'closed' and is_approver and p.status = 'completed' then new_status := 'closed';
  else raise exception 'You are not allowed to do this on this permit right now';
  end if;

  body := jsonb_set(body, '{history}', (body->'history') || jsonb_build_array(private.history_entry(p_action,
    case when p_action in ('approved','returned','rejected','hold','resumed') then step->>'name' end, p_comment, p.revision)));
  update public.permits set status = new_status, stage = new_stage, data = body, updated_at = now() where id = p_id;
end $$;

-- A requester may add or replace files only while no approver has acted yet
create function public.attach_file(p_id text, p_doc text, p_file jsonb) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare p public.permits;
begin
  select * into p from public.permits where id = p_id for update;
  if p.id is null or p.requester <> auth.uid() or private.my_role() is null then raise exception 'Permit not found'; end if;
  if p.status <> 'submitted' then raise exception 'An approver has already acted, files can no longer be changed'; end if;
  if split_part(p_file->>'path', '/', 1) <> auth.uid()::text then raise exception 'Invalid file'; end if;
  update public.permits set data = jsonb_set(data, '{docs}', coalesce(data->'docs', '{}') || jsonb_build_object(p_doc, p_file)), updated_at = now() where id = p_id;
end $$;

-- ---------- gate log ----------
create table public.gate_entries (
  id bigint generated always as identity primary key,
  permit_id text not null references public.permits(id),
  user_id uuid not null references public.profiles(id),
  recorded_by uuid not null references public.profiles(id),
  time_in timestamptz not null default now(),
  time_out timestamptz
);
create index gate_entries_permit_idx on public.gate_entries (permit_id);
alter table public.gate_entries enable row level security;
create policy "reviewers read gate log" on public.gate_entries for select to authenticated
  using ((select private.my_role()) not in ('Requester','Site Supervisor') or user_id = (select auth.uid()));
revoke all on public.gate_entries from anon, authenticated;
grant select on public.gate_entries to authenticated;

create function public.gate_check_in(p_permit text, p_user uuid) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare
  p public.permits;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if coalesce(private.my_role() not in ('Security','Security Guard'), true) then raise exception 'Only security can record entry'; end if;
  select * into p from public.permits where id = p_permit;
  if p.id is null or p.status <> 'active' or today not between (p.data->>'start')::date and (p.data->>'end')::date then
    raise exception 'This permit does not allow entry today';
  end if;
  if not coalesce(p.data->'personnel' ? p_user::text, false) then raise exception 'This person is not listed on the permit'; end if;
  if exists (select 1 from public.gate_entries where permit_id = p_permit and user_id = p_user and time_out is null) then
    raise exception 'Already checked in';
  end if;
  insert into public.gate_entries (permit_id, user_id, recorded_by) values (p_permit, p_user, auth.uid());
end $$;

create function public.gate_check_out(p_entry bigint) returns void
  language plpgsql security definer set search_path = ''
  as $$
begin
  if coalesce(private.my_role() not in ('Security','Security Guard'), true) then raise exception 'Only security can record exit'; end if;
  update public.gate_entries set time_out = now() where id = p_entry and time_out is null;
end $$;

-- ---------- audit log for admin actions ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id),
  action text not null,
  target text not null default '',
  at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy "admin and auditors read" on public.audit_log for select to authenticated using ((select private.my_role()) in ('Admin','Auditor'));
create policy "staff add own entries" on public.audit_log for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.my_role()) is not null);
revoke all on public.audit_log from anon, authenticated;
grant select, insert on public.audit_log to authenticated;

create function public.update_my_profile(p_name text, p_department text) returns void
  language sql security definer set search_path = ''
  as $$ update public.profiles set full_name = coalesce(nullif(trim(p_name), ''), full_name), department = coalesce(p_department, department)
    where id = (select auth.uid()) and status = 'Active' $$;

revoke execute on function public.submit_permit(jsonb, text), public.decide_permit(text, text, text, date), public.attach_file(text, text, jsonb),
  public.gate_check_in(text, uuid), public.gate_check_out(bigint), public.update_my_profile(text, text) from public, anon;
grant execute on function public.submit_permit(jsonb, text), public.decide_permit(text, text, text, date), public.attach_file(text, text, jsonb),
  public.gate_check_in(text, uuid), public.gate_check_out(bigint), public.update_my_profile(text, text) to authenticated;

-- ---------- file attachments, 10 MB each ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['application/pdf','application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png','image/webp','image/heic']);

create policy "staff upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.my_role()) is not null);
create policy "own files, or all for reviewers" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (select private.my_role()) is not null
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.my_role()) not in ('Requester','Site Supervisor')));

-- ---------- realtime ----------
alter publication supabase_realtime add table public.permits, public.gate_entries;
