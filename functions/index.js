// Sends a push notification when a notifications document is created.
//
// This runs on a server because it has to: the credential that sends push
// can't ship inside the app, or anyone who unzipped the app could message
// the whole team. The app writes the notification document; this turns it
// into a push.
//
// The in-app bell does not depend on this — it reads the same documents
// directly. If this function is down, or never deployed, athletes still
// see everything the next time they open the app. Push is an extra
// delivery channel, not the mechanism.
const {onDocumentCreated} = require('firebase-functions/v2/firestore');
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldValue} = require('firebase-admin/firestore');
const {getMessaging} = require('firebase-admin/messaging');
const {audience, allowsPush, pushMessage} = require('./deliver.js');
const {EVERY, campusClock, practicesToday, reminderFor} = require('./reminders.js');

initializeApp();
const db = getFirestore();

exports.sendTeamNotification = onDocumentCreated(
  {document: 'notifications/{notificationId}', region: 'us-central1'},
  async (event) => {
    const n = event.data && event.data.data();
    if (!n || !n.msg) return;
    let query = db.collection('users');
    const only = audience(n.target);
    if (only) query = query.where(...only);
    const now = Date.now();
    await send(n.type, await query.get(), (user) => {
      // Nobody needs their phone buzzing about something they just did.
      if (n.author && user.rosterId === n.author) return null;
      // Muted, paused or in quiet hours: it waits in the app's bell.
      return allowsPush(n.type, user.notifPrefs, now) ? n : null;
    });
  }
);

// Practice reminders. The app can only show one while it is open, so the
// ones that reach a locked phone come from here.
exports.sendPracticeReminders = onSchedule(
  {schedule: `every ${EVERY} minutes`, region: 'us-central1'},
  async (event) => {
    // The time it was due, not the time it started: a late start mustn't
    // skip a slot or send one twice.
    const now = Date.parse(event.scheduleTime) || Date.now();
    const clock = campusClock(now);
    const [week, attendance] = await db.getAll(
      db.doc(`training/${clock.week}`), db.doc(`attendance/${clock.date}`));
    const practices = practicesToday(week.data(), attendance.data(), clock);
    // Nearly every run ends here, two reads in. 2 hours is the longest
    // notice the settings offer.
    if (!practices.some((p) => p.start - clock.minute <= 120 + EVERY)) return;
    await send('reminder', await db.collection('users').get(),
      (user) => reminderFor(user, practices, clock, now));
  }
);

// Sends each phone what messageFor(its owner's account) returns, if anything.
async function send(label, users, messageFor) {
  // Every account listing each token. One phone can appear on several
  // accounts' lists: sign out of one and into another on the same phone
  // and the old listing can survive. Taken at face value, that phone
  // then receives every one of those accounts' notifications — a coach
  // got a banner for their own post, with nothing in their bell.
  const listedBy = new Map(); // token -> [{ref, uid, user}]
  users.forEach((doc) => {
    const u = doc.data() || {};
    (u.pushTokens || []).forEach((t) => {
      if (!listedBy.has(t)) listedBy.set(t, []);
      listedBy.get(t).push({ref: doc.ref, uid: doc.id, user: u});
    });
  });
  if (listedBy.size === 0) return;

  // pushTokens/{token} records who signed in on that phone most recently,
  // and that account alone owns it. A token with no record comes from a
  // build older than the record; it is trusted only when exactly one
  // account lists it, since otherwise there is no telling whose phone it is.
  const ownerDocs = await db.getAll(
    ...[...listedBy.keys()].map((t) => db.collection('pushTokens').doc(t)));
  const owners = new Map(); // token -> its owner's listing, for the send + cleanup
  const disowned = [];      // listings on accounts that no longer own the phone
  ownerDocs.forEach((snap) => {
    const t = snap.id;
    const listings = listedBy.get(t);
    const ownerUid = snap.exists ? (snap.data() || {}).uid : null;
    let owner = null;
    if (ownerUid) {
      owner = listings.find((l) => l.uid === ownerUid) || null;
      listings.filter((l) => l.uid !== ownerUid).forEach((l) => disowned.push({ref: l.ref, t}));
    } else if (listings.length === 1) {
      owner = listings[0];
    }
    // It's the phone's owner that decides what this phone is told.
    const n = owner && messageFor(owner.user);
    if (n) owners.set(t, {...owner, n});
  });
  if (disowned.length) {
    await Promise.all(disowned.map(({ref, t}) =>
      ref.update({pushTokens: FieldValue.arrayRemove(t)}).catch(() => {})));
  }

  const tokens = [...owners.keys()];
  if (tokens.length === 0) return;

  const res = await getMessaging().sendEach(tokens.map((token) => {
    const {n, user} = owners.get(token);
    return pushMessage(token, n, user.notifPrefs);
  }));

  // A token goes stale when someone reinstalls or signs out on a device.
  // Left in place they'd fail on every future send, so they're dropped.
  const dead = [];
  res.responses.forEach((r, i) => {
    const code = r.error && r.error.code;
    if (code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token') {
      dead.push(tokens[i]);
    }
  });
  await Promise.all(dead.map((t) =>
    owners.get(t).ref.set({pushTokens: FieldValue.arrayRemove(t)}, {merge: true})
  ));

  console.log(
    `${label} -> ${res.successCount}/${tokens.length} delivered` +
    (dead.length ? `, ${dead.length} stale token(s) removed` : '')
  );
}
