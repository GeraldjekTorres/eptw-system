// Public sign-up for requesters. The account works right away, unless the Admin turned on account approval;
// then it stays Pending, with no access, until an Admin approves it.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 100) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const input = await req.json().catch(() => ({}));
  const name = text(input.name), department = text(input.department), email = text(input.email).toLowerCase();
  const password = typeof input.password === 'string' ? input.password : '';
  if (!name || !department || !email.includes('@')) return reply({ error: 'Name and department are required' }, 400);
  if (password.length < 8) return reply({ error: 'Password needs at least 8 characters' }, 400);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Stop automated mass sign-ups
  const lastHour = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).gte('created_at', lastHour);
  if ((count ?? 0) >= 30) return reply({ error: 'Too many new accounts right now. Please try again later.' }, 429);
  const { data: config } = await db.from('app_config').select('data').maybeSingle();
  const pending = config?.data?.requireApproval === true;

  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return reply({ error: /already/i.test(error.message) ? 'That name or email is already registered' : error.message }, 400);
  const { error: profileError } = await db.from('profiles').insert({
    id: data.user.id, full_name: name, email, department, role: 'Requester', status: pending ? 'Pending' : 'Active',
  });
  if (profileError) {
    await db.auth.admin.deleteUser(data.user.id);
    return reply({ error: 'Could not create the account' }, 400);
  }
  return reply({ ok: true, pending });
});
