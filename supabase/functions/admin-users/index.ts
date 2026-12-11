// Create accounts and reset passwords. Only an active Admin may call this.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return reply({ error: 'Please sign in again' }, 401);
  const { data: me } = await db.from('profiles').select('role, status').eq('id', user.id).maybeSingle();
  if (me?.role !== 'Admin' || me.status !== 'Active') return reply({ error: 'Admins only' }, 403);

  const { action, id, email, password, name, department, role } = await req.json().catch(() => ({}));
  if (typeof password !== 'string' || password.length < 8) return reply({ error: 'Password needs at least 8 characters' }, 400);

  if (action === 'reset') {
    const { error } = await db.auth.admin.updateUserById(id, { password });
    return error ? reply({ error: error.message }, 400) : reply({ ok: true });
  }

  if (!email || !name || !role) return reply({ error: 'Name, email and role are required' }, 400);
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return reply({ error: error.message }, 400);
  const { error: profileError } = await db.from('profiles').insert({
    id: data.user.id, full_name: name, email: email.toLowerCase(), department: department ?? '', role, status: 'Active',
  });
  if (profileError) {
    await db.auth.admin.deleteUser(data.user.id); // do not leave a login without a profile
    return reply({ error: profileError.message }, 400);
  }
  return reply({ ok: true, id: data.user.id });
});
