// Who a notification goes to and what it says on the phone. Kept apart
// from index.js so it can be tested without Firebase:
// `node deliver.test.js`.
const TITLES = {
  announcement: 'Team announcement',
  schedule: 'Meet schedule updated',
  goal: 'New goal for you',
  lineup: 'Meet lineup posted',
  results: 'Meet results are in',
  meetUpdate: 'Meet update',
  attendance: 'Attendance',
  absence: 'Unexcused absence',
  pb: 'New personal best',
  goalHit: 'Goal reached',
  rosterJoin: 'New team member',
};

// Which switch on the settings screen covers each kind. Kinds not listed
// have no switch of their own; pause, quiet hours and in-app-only still
// apply to them. The app's bell uses the same switches (myNotifications).
const SWITCH = {
  attendance: 'notifAttendance',
  absence: 'notifAttendance',
  schedule: 'notifTraining',
  announcement: 'notifAnnouncements',
  pb: 'notifMilestones',
  goalHit: 'notifMilestones',
};

const COACH_ROLES = ['coach', 'dcoach'];

// The Firestore filter for the accounts a notification is meant for, or
// null for everyone. 'coaches' is a role; any other value is a roster id.
function audience(target) {
  if (!target || target === 'team') return null;
  if (target === 'coaches') return ['role', 'in', COACH_ROLES];
  return ['rosterId', '==', target];
}

function minutesOfDay(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
}

// The clock where the person is. Accounts that haven't opened a build that
// saves its time zone are assumed to be on campus.
function localMinutes(now, tz) {
  const read = (timeZone) => new Intl.DateTimeFormat('en-GB',
    {timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date(now));
  try {
    return minutesOfDay(read(tz || 'America/Detroit'));
  } catch (e) {
    return minutesOfDay(read('America/Detroit'));
  }
}

function inQuietHours(prefs, now) {
  // Same defaults the settings screen shows before anyone changes them.
  const start = minutesOfDay(prefs.notifQuietStart || '22:00');
  const end = minutesOfDay(prefs.notifQuietEnd || '06:00');
  const t = localMinutes(now, prefs.tz);
  return start > end ? (t >= start || t < end) : (t >= start && t < end);
}

// Whether this person's phone should buzz. A "no" loses nothing: the
// notification is still in the app's bell.
function allowsPush(type, prefs, now) {
  const p = prefs || {};
  if (p.notifDelivery === 'inapp') return false;
  if (p.notifPausedUntil > now) return false;
  if (SWITCH[type] && p[SWITCH[type]] === false) return false;
  return !inQuietHours(p, now);
}

// "Lock screen preview" off: say something arrived, not what.
function lockScreenText(n, prefs) {
  if (prefs && prefs.notifLockScreen === false) {
    return {title: 'ScotSwim', body: 'You have a new notification'};
  }
  return {title: TITLES[n.type] || 'ScotSwim', body: n.msg};
}

module.exports = {audience, allowsPush, lockScreenText};
