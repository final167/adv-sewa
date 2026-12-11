import { backend } from '@/integrations/firebase/backend';
import { auth } from '@/integrations/firebase/config';

/**
 * Writes one line to the admin activity log ("who changed what, when").
 * Never blocks or breaks the action it is attached to: a failed log is ignored.
 */
export async function logActivity(action: string, summary: string, target?: { type: string; id?: string }) {
  try {
    await backend.from('activity_log').insert({
      actor_id: auth?.currentUser?.uid ?? null,
      action,
      summary,
      target_type: target?.type ?? null,
      target_id: target?.id ?? null,
      created_at: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('[activity] could not write log', e);
  }
}
