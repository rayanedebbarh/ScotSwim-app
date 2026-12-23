// `node deliver.test.js`
const assert = require('assert');
const {audience, allowsPush, lockScreenText, pushMessage} = require('./deliver.js');

const noon = Date.parse('2026-12-22T17:00:00Z');      // 12:00 in Michigan
const night = Date.parse('2026-12-23T04:30:00Z');     // 23:30 in Michigan
const check = (label, actual, expected) => assert.deepStrictEqual(actual, expected, label);

check('team goes to everyone', audience('team'), null);
check('coaches is a role, not a roster id', audience('coaches'), ['role', 'in', ['coach', 'dcoach']]);
check('anything else is one person', audience('Amy Reed'), ['rosterId', '==', 'Amy Reed']);

check('no saved settings, daytime', allowsPush('announcement', undefined, noon), true);
check('default quiet hours apply', allowsPush('announcement', undefined, night), false);
check('quiet hours follow the person, not Michigan', allowsPush('goal', {tz: 'Africa/Casablanca'}, Date.parse('2026-12-22T23:30:00Z')), false);
check('an unknown time zone falls back', allowsPush('goal', {tz: 'Nowhere/Nope'}, noon), true);
check('daytime quiet window', allowsPush('goal', {notifQuietStart: '11:30', notifQuietEnd: '13:00'}, noon), false);
check('the end of quiet hours is not quiet', allowsPush('goal', {notifQuietStart: '11:00', notifQuietEnd: '12:00'}, noon), true);
check('same start and end means no quiet hours', allowsPush('goal', {notifQuietStart: '22:00', notifQuietEnd: '22:00'}, night), true);
check('paused', allowsPush('goal', {notifPausedUntil: noon + 1}, noon), false);
check('pause has run out', allowsPush('goal', {notifPausedUntil: noon - 1}, noon), true);
check('in-app only', allowsPush('goal', {notifDelivery: 'inapp'}, noon), false);
check('muted kind', allowsPush('announcement', {notifAnnouncements: false}, noon), false);
check('other kinds still come through', allowsPush('lineup', {notifAnnouncements: false}, noon), true);

check('titled by kind', lockScreenText({type: 'pb', msg: 'x'}, {}), {title: 'New personal best', body: 'x'});
check('preview off hides the message', lockScreenText({type: 'pb', msg: 'secret'}, {notifLockScreen: false}),
  {title: 'ScotSwim', body: 'You have a new notification'});
check('sound on by default', pushMessage('t', {type: 'pb', msg: 'x'}, undefined).apns.payload.aps, {sound: 'default', badge: 1});
check('sound off', pushMessage('t', {type: 'pb', msg: 'x'}, {notifVibrate: false}).apns.payload.aps, {badge: 1});
check('canceled practice follows Training updates', allowsPush('practice', {notifTraining: false}, noon), false);
console.log('✓ deliver tests passed');
