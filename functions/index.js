// Sends a push to the user's devices whenever a notification doc is created.
// Region: change REGION if deploy says it must match your Firestore location.
const REGION = 'asia-south1';

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

admin.initializeApp();

exports.pushOnNotification = onDocumentCreated(
  { document: 'notifications/{id}', region: REGION },
  async (event) => {
    const n = event.data && event.data.data();
    if (!n || !n.user_id) return;

    const db = admin.firestore();
    const snap = await db.collection('fcm_tokens').where('user_id', '==', n.user_id).get();
    if (snap.empty) return;

    const tokens = snap.docs.map((d) => d.id);
    const res = await admin.messaging().sendEachForMulticast({
      tokens,
      data: {
        title: String(n.title || 'Adv Sewa').slice(0, 200),
        body: String(n.message || '').slice(0, 300),
        url: '/notifications',
      },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });

    // Remove tokens that are no longer valid
    const dead = [];
    res.responses.forEach((r, i) => {
      const code = r.error && r.error.code;
      if (code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token') dead.push(tokens[i]);
    });
    await Promise.all(dead.map((t) => db.collection('fcm_tokens').doc(t).delete()));
  }
);
