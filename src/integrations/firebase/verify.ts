// Dev-only sanity check that Firebase App, Auth, and Firestore initialized.
// Imported once from main.tsx — does not render anything, does not change UI.

import { firebaseApp, auth, db, isFirebaseConfigured } from './config';

if (typeof window !== 'undefined') {
  if (!isFirebaseConfigured) {
    console.warn('[firebase] Not configured — skipping verification.');
  } else {
    const ok = {
      app: !!firebaseApp,
      auth: !!auth,
      firestore: !!db,
      projectId: firebaseApp?.options?.projectId,
    };
    if (ok.app && ok.auth && ok.firestore) {
      console.info('[firebase] ✅ Initialized', ok);
    } else {
      console.error('[firebase] ❌ Initialization incomplete', ok);
    }
  }
}
