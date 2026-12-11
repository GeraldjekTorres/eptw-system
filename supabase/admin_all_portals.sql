-- Lets an Admin work in every portal

create or replace function public.submit_permit(p_data jsonb, p_editing text default null) returns text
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
  if my_role is null or my_role not in ('Requester','Site Supervisor','Admin') then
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

create or replace function public.decide_permit(p_id text, p_action text, p_comment text default '', p_end date default null) returns void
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
  is_stage := my_role = 'Admin' or coalesce(my_role = step->>'role', false) or coalesce(auth.uid()::text = step->>'userId', false);
  is_approver := my_role in ('Project Owner','Area Owner','Engineering','OSH','Security','Admin');
  is_owner := p.requester = auth.uid() or my_role = 'Admin';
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

create or replace function public.gate_check_in(p_permit text, p_user uuid) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare
  p public.permits;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if coalesce(private.my_role() not in ('Security','Security Guard','Admin'), true) then raise exception 'Only security can record entry'; end if;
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

create or replace function public.gate_check_out(p_entry bigint) returns void
  language plpgsql security definer set search_path = ''
  as $$
begin
  if coalesce(private.my_role() not in ('Security','Security Guard','Admin'), true) then raise exception 'Only security can record exit'; end if;
  update public.gate_entries set time_out = now() where id = p_entry and time_out is null;
end $$;
