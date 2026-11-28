import type { Session } from '@supabase/supabase-js';
import { auth } from './auth';

// Strict Mode and simultaneous mounts share the same sign-in request.
let pending: Promise<Session> | null = null;
export function ensureSession(): Promise<Session> {
  if (pending) return pending;
  pending = (async () => {
    const client = auth();
    const current = await client.auth.getSession();
    if (current.error) throw current.error;
    if (current.data.session) return current.data.session;
    const created = await client.auth.signInAnonymously();
    if (created.error) throw created.error;
    if (!created.data.session) throw new Error('Chưa tạo được phiên sổ');
    return created.data.session;
  })().finally(() => { pending = null; });
  return pending;
}
