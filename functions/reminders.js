// Who should be told, right now, that practice is coming up. Kept apart
// from index.js so it can be tested without Firebase:
// `node reminders.test.js`.
//
// Works from what the coach saved: training/{Monday's date} for the plan
// and attendance/{date} for a day that is canceled or postponed. A week no
// coach has saved gets no reminders. The app shows its standing pattern
// there, but that pattern runs straight through winter break, and a phone
// buzzing at 5:30 AM for a practice that isn't on is worse than silence.
const TZ = 'America/Detroit';   // practice times are written in campus time
const EVERY = 5;                // minutes between runs
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

// Same as sessionStart in scotswim-core.js, which can't be deployed with
// the functions. reminders.test.js checks the two agree.
function sessionStart(text) {
  const m = String(text || '').match(/(\d{1,2})(?::(\d{2}))?\s*(?:([ap])\.?m\.?)?\s*(?:(?:-|–|—|to)\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m|$|\s)/i);
  if (!m || !(m[3] || m[6])) return null;
  const minutes = (h, min, half) => (h % 12 + (half.toLowerCase() === 'p' ? 12 : 0)) * 60 + Number(min || 0);
  if (m[3]) return minutes(+m[1], m[2], m[3]);
  // One AM or PM after a range belongs to its end. The start shares it,
  // unless that would put the start after the end.
  const start = minutes(+m[1], m[2], m[6]);
  return start < minutes(+m[4], m[5], m[6]) ? start : (start + 720) % 1440;
}

// The date, weekday and minute it is on campus, and the Monday that names
// the week's training document.
function campusClock(ms) {
  const p = {};
  new Intl.DateTimeFormat('en-US', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(ms))
    .forEach((x) => { p[x.type] = x.value; });
  const day = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
  const back = (day.getUTCDay() + 6) % 7;
  return {
    date: day.toISOString().slice(0, 10),
    day: DAYS[back],
    week: new Date(day - back * 864e5).toISOString().slice(0, 10),
    minute: +p.hour * 60 + +p.minute,
  };
}

function clockLabel(m) {
  return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
}

// Today's practices still ahead: [{tag, start}], start in minutes.
function practicesToday(week, attendance, clock) {
  if (attendance && attendance.dayStatus) return [];
  const sessions = (week && week.days && week.days[clock.day]) || [];
  return sessions.filter((s) => s && (s.tag === 'POOL' || s.tag === 'DIVE'))
    .map((s) => ({tag: s.tag, start: sessionStart(s.t)}))
    .filter((s) => s.start !== null && s.start > clock.minute);
}

// What this person's phone should say now, or null. Quiet hours don't
// apply: someone who asks to be told 30 minutes before a 6 AM practice
// means 5:30. Pause, in-app only and "No reminder" do.
function reminderFor(user, practices, clock, now) {
  const p = user.notifPrefs || {};
  const lead = p.notifReminderMins === undefined ? 30 : p.notifReminderMins;
  if (user.role !== 'athlete' || !lead) return null;
  if (p.notifDelivery === 'inapp' || p.notifPausedUntil > now) return null;
  const slot = Math.floor(clock.minute / EVERY) * EVERY;
  const due = practices.find((s) => s.tag === (p.practiceTag || 'POOL')
    && s.start - lead >= slot && s.start - lead < slot + EVERY);
  return due ? {type: 'reminder', tab: 'train', msg: `Practice starts at ${clockLabel(due.start)}`} : null;
}

module.exports = {EVERY, sessionStart, campusClock, practicesToday, reminderFor};
