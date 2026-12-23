// `node reminders.test.js`
const assert = require('assert');
const {sessionStart, campusClock, practicesToday, reminderFor} = require('./reminders.js');
const core = require('../scotswim-core.js');
const check = (label, actual, expected) => assert.deepStrictEqual(actual, expected, label);

[['6:00 – 7:30 AM', 360], ['5:00 – 7:00 PM', 1020], ['11:00 – 1:00 PM', 660], ['11:30 AM - 1:00 PM', 690],
  ['10:00 PM – 12:30 AM', 1320], ['12:00 – 1:00 PM', 720], ['6:00 AM', 360], ['3pm', 900], ['3-5pm', 900],
  ['6 to 7:30 a.m.', 360], ['Anytime', null], ['6:00', null], ['', null], [undefined, null]].forEach(([text, want]) => {
  check(`start of ${text}`, sessionStart(text), want);
  check(`app agrees on ${text}`, core.sessionStart(text), want);
});

const at = (iso) => campusClock(Date.parse(iso));
check('winter time', at('2027-01-12T10:30:00Z'), {date: '2027-01-12', day: 'TUESDAY', week: '2027-01-11', minute: 330});
check('summer time', at('2026-10-13T09:30:00Z').minute, 330);
check('Sunday belongs to the week before', at('2027-01-18T04:00:00Z'), {date: '2027-01-17', day: 'SUNDAY', week: '2027-01-11', minute: 1380});

const week = {days: {TUESDAY: [{t: '6:00 – 7:30 AM', tag: 'POOL'}, {t: '7:00 – 8:00 AM', tag: 'DIVE'}, {t: '3:00 PM', tag: 'LIFT'}]}};
const due = (iso, prefs, role = 'athlete', plan = week, day = null) => {
  const n = reminderFor({role, notifPrefs: prefs}, practicesToday(plan, day, at(iso)), at(iso), Date.parse(iso));
  return n && n.msg;
};
const t530 = '2027-01-12T10:30:00Z';
check('30 minutes before by default, quiet hours or not', due(t530), 'Practice starts at 6:00 AM');
check('once only', [due('2027-01-12T10:25:00Z'), due('2027-01-12T10:35:00Z')], [null, null]);
check('an hour before', due('2027-01-12T10:00:00Z', {notifReminderMins: 60}), 'Practice starts at 6:00 AM');
check('divers get diving', due('2027-01-12T11:30:00Z', {practiceTag: 'DIVE'}), 'Practice starts at 7:00 AM');
check('no reminder', due(t530, {notifReminderMins: 0}), null);
check('paused', due(t530, {notifPausedUntil: 9999999999999}), null);
check('in-app only', due(t530, {notifDelivery: 'inapp'}), null);
check('coaches', due(t530, {}, 'coach'), null);
check('canceled day', due(t530, {}, 'athlete', week, {dayStatus: 'canceled'}), null);
check('a week no coach saved', due(t530, {}, 'athlete', null), null);
console.log('✓ reminder tests passed');
