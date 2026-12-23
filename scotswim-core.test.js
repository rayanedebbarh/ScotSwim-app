// Tests for the pure helpers. No framework, no browser: `node
// scotswim-core.test.js`. These ran against a live app in a headless
// browser before the functions moved out here, which took about ninety
// seconds a round; this takes milliseconds.
const assert = require('assert');
const C = require('./scotswim-core.js');

let passed = 0;
const check = (label, actual, expected) => {
  assert.deepStrictEqual(actual, expected, `${label}\n  expected ${JSON.stringify(expected)}\n  got      ${JSON.stringify(actual)}`);
  passed++;
};

// --- fmtDuration: minutes -> human ---
check('under an hour drops the hours part', C.fmtDuration(45), '45m');
check('exactly an hour', C.fmtDuration(60), '1h 0m');
check('rounds to the nearest minute', C.fmtDuration(95.4), '1h 35m');
check('zero', C.fmtDuration(0), '0m');

// --- attStateOf: three attendance states, with the legacy value ---
check('missing entry counts as present', C.attStateOf(undefined), 'present');
check('true is present', C.attStateOf(true), 'present');
check('legacy false reads as unexcused', C.attStateOf(false), 'unexcused');
check('explicit unexcused', C.attStateOf('unexcused'), 'unexcused');
check('excused', C.attStateOf('excused'), 'excused');
check('anything unrecognised is present', C.attStateOf('nonsense'), 'present');

// --- ymd / seasonStartYear: date keys ---
check('ymd pads month and day', C.ymd(new Date(2026, 0, 5)), '2026-01-05');
check('ymd end of year', C.ymd(new Date(2026, 11, 31)), '2026-12-31');

// --- agoLabel: relative time ---
const now = Date.now();
check('just now', C.agoLabel(now - 30 * 1000), 'just now');
check('minutes', C.agoLabel(now - 5 * 60000), '5m ago');
check('hours', C.agoLabel(now - 3 * 3600000), '3h ago');
check('yesterday', C.agoLabel(now - 26 * 3600000), 'yesterday');
check('days', C.agoLabel(now - 3 * 86400000), '3d ago');

// --- isTransient: which auth failures are worth retrying ---
check('network failure is transient', C.isTransient('auth/network-request-failed'), true);
check('a wrong password is not', C.isTransient('auth/wrong-password'), false);

// --- authErrMsg: every message is human, never a raw code ---
for (const code of ['auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email',
                    'auth/too-many-requests', 'auth/network-request-failed']) {
  const msg = C.authErrMsg({ code });
  assert.ok(msg && !msg.includes('auth/'), `authErrMsg leaked the raw code for ${code}: ${msg}`);
  passed++;
}
const unknown = C.authErrMsg({ code: 'auth/something-new-apple-invented' });
assert.ok(unknown && !unknown.includes('auth/'), 'unknown codes must still get a human message');
passed++;

// --- niceTicks: axis numbers a person would have chosen ---
const ticks = C.niceTicks(0, 100, 5);
assert.ok(Array.isArray(ticks) && ticks.length >= 2, 'niceTicks returns a range');
assert.ok(ticks[0] <= 0 && ticks[ticks.length - 1] >= 100, 'ticks span the data');
const even = ticks.map((t, i) => i ? +(t - ticks[i - 1]).toFixed(6) : null).slice(1);
assert.ok(new Set(even).size === 1, `tick spacing must be uniform, got ${even}`);
passed += 3;

// --- fmt: the generic number formatter ---
check('fmt keeps two decimals', C.fmt(27.5), '27.50');

// --- isLiftSession: the Mark done button must find every lift ---
// The tag is the intended marker...
check('LIFT tag is a lift', C.isLiftSession({ tag: 'LIFT', n: 'Whatever' }), true);
check('a lowercase tag still counts', C.isLiftSession({ tag: 'lift', n: '' }), true);
// ...but coaches schedule lifts under other tags all the time, and the
// name is what gives them away. This is the case that was reported.
check('Team Lift in Sherm tagged DRY', C.isLiftSession({ tag: 'DRY', n: 'Team Lift in Sherm' }), true);
check('Lift — team', C.isLiftSession({ tag: 'POOL', n: 'Lift — team' }), true);
check('Lift on your own', C.isLiftSession({ tag: 'DRY', n: 'Lift on your own' }), true);
check('plural lifts', C.isLiftSession({ tag: 'DRY', n: 'Morning lifts' }), true);
check('lifting', C.isLiftSession({ tag: 'DRY', n: 'Lifting in Sherman' }), true);
// And it must not drag ordinary sessions in with them.
check('a pool set is not a lift', C.isLiftSession({ tag: 'POOL', n: 'Distance set' }), false);
check('dryland is not a lift', C.isLiftSession({ tag: 'DRY', n: 'Core + bands' }), false);
check('uplifting is not a lift', C.isLiftSession({ tag: 'POOL', n: 'Uplifting recovery swim' }), false);
check('a missing session is not a lift', C.isLiftSession(null), false);
check('an unnamed untagged session is not a lift', C.isLiftSession({}), false);

// --- lineupChange / lineupChangeMessage: say what the coach actually did ---
{
  const W = 'Coach Hamstra', M = 'Alma at Albion';
  const msg = (b, a) => C.lineupChangeMessage(C.lineupChange(b, a), W, M);
  const base = { pics: ['A', 'B'], pdf: null, notes: 'Bus 2:15' };
  check('first post', msg(null, base), 'Coach Hamstra posted the lineup for Alma at Albion');
  check('nothing changed -> no notification', msg(base, { ...base }), null);
  check('added one pic', msg(base, { ...base, pics: ['A', 'B', 'C'] }), 'Coach Hamstra added a pic to the lineup for Alma at Albion');
  check('added two pics', msg(base, { ...base, pics: ['A', 'B', 'C', 'D'] }), 'Coach Hamstra added 2 pics to the lineup for Alma at Albion');
  check('removed a pic', msg(base, { ...base, pics: ['A'] }), 'Coach Hamstra removed a pic from the lineup for Alma at Albion');
  check('reordered pics', msg(base, { ...base, pics: ['B', 'A'] }), 'Coach Hamstra updated the pics on the lineup for Alma at Albion');
  check('swapped a pic', msg(base, { ...base, pics: ['A', 'Z'] }), 'Coach Hamstra updated the pics on the lineup for Alma at Albion');
  check('note updated', msg(base, { ...base, notes: 'Bus 2:00' }), 'Coach Hamstra updated the note on the lineup for Alma at Albion');
  check('note removed', msg(base, { ...base, notes: '' }), 'Coach Hamstra removed the note from the lineup for Alma at Albion');
  check('note added', msg({ ...base, notes: '' }, base), 'Coach Hamstra added a note to the lineup for Alma at Albion');
  check('whitespace-only edit is not a change', msg(base, { ...base, notes: '  Bus 2:15 ' }), null);
  const pdf = { name: 'heat.pdf', pages: ['p1', 'p2'] };
  check('PDF added', msg(base, { ...base, pdf }), 'Coach Hamstra added a PDF to the lineup for Alma at Albion');
  check('PDF removed', msg({ ...base, pdf }, base), 'Coach Hamstra removed the PDF from the lineup for Alma at Albion');
  check('PDF replaced (same name, new pages)', msg({ ...base, pdf }, { ...base, pdf: { name: 'heat.pdf', pages: ['p1', 'p9'] } }),
    'Coach Hamstra replaced the PDF on the lineup for Alma at Albion');
  check('pics and note', msg(base, { ...base, pics: ['A'], notes: 'x' }), 'Coach Hamstra updated the pics and the note on the lineup for Alma at Albion');
  check('all three', msg(base, { pics: ['A'], pdf, notes: 'x' }), 'Coach Hamstra updated the pics, the PDF and the note on the lineup for Alma at Albion');
  check('removed PDF and note', msg({ ...base, pdf }, { ...base, notes: '' }),
    'Coach Hamstra removed the PDF and the note from the lineup for Alma at Albion');
  check('added pics and a PDF', msg(base, { ...base, pics: ['A', 'B', 'C', 'D'], pdf }),
    'Coach Hamstra added 2 pics and a PDF to the lineup for Alma at Albion');
  check('mixed kinds stay "updated"', msg({ ...base, pdf }, { ...base, pics: ['A', 'B', 'C'] }),
    'Coach Hamstra updated the pics and the PDF on the lineup for Alma at Albion');
  check('emptied lineup is flagged', C.lineupChange(base, { pics: [], pdf: null, notes: '' }).empty, true);
}

// --- fmtAnnDate: day, exact date and time, not just the date ---
{
  const ms = new Date('2026-09-23T16:12:00').getTime(); // a Wednesday
  const s = C.fmtAnnDate(ms);
  check('has the weekday', /^Wed,/.test(s), true);
  check('has the date', s.includes('Sep 23'), true);
  check('has a time', /\d{1,2}:\d{2}\s?[AP]M/i.test(s), true);
}

// --- goalTarget / goalReached / isNewPB: the coach-goal-hit and new-PB math ---
{
  // Swimmer: 0.988 under 60s, 0.991 at/over 60s, then rounded to the
  // nearest .5, plus the coach's adjustment.
  check('swim baseline under 60s', C.goalTarget(30, 0, false), 29.5);
  check('swim baseline at/over 60s', C.goalTarget(65, 0, false), 64.5);
  check('swim baseline plus a coach delta', C.goalTarget(30, -0.5, false), 29);
  // Diver: 1.05x, rounded to nearest .1, plus delta.
  check('dive baseline', C.goalTarget(200, 0, true), 210);
  check('dive baseline plus a coach delta', C.goalTarget(200, 2, true), 212);

  check('swim: faster than target reaches it', C.goalReached(29.4, 29.5, false), true);
  check('swim: slower than target misses it', C.goalReached(29.7, 29.5, false), false);
  check('dive: higher than target reaches it', C.goalReached(211, 210, true), true);
  check('dive: lower than target misses it', C.goalReached(209, 210, true), false);

  check('swim: a faster time is a new PB', C.isNewPB(30.0, 29.5, false), true);
  check('swim: a slower time is not a new PB', C.isNewPB(30.0, 30.5, false), false);
  check('dive: a higher score is a new PB', C.isNewPB(200, 205, true), true);
  check('dive: a lower score is not a new PB', C.isNewPB(200, 195, true), false);
  check('no prior best means nothing to beat', C.isNewPB(null, 29.5, false), false);
  check('no new value means no comparison', C.isNewPB(30.0, undefined, false), false);
}

// --- meet results PDF ---
{
  const team = [{id: 'Valerie Stone', name: 'Valerie Stone'}, {id: 'Amy Reed', name: 'Amy Reed'},
    {id: 'Sam Hill', name: 'Sam Hill'}, {id: 'Samantha Hill', name: 'Samantha Hill'}];
  const line = (y, ...cells) => cells.map(([x, str]) => ({x, y, str}));
  const head = (y, unit) => line(y, [23, 'Name'], [184, 'Team'], [525, unit], [568, 'Score']);
  const page1 = [
    ...line(700, [18, 'Event #1 - 200 Medley Relay Women']),
    ...line(690, [23, 'Name'], [525, 'Time'], [568, 'Score']), ...line(680, [58, 'Amy Reed'], [200, '31.44']),
    ...line(600, [18, 'Event #7 - 100 Back Women']), ...head(590, 'Time'),
    ...line(580, [43, '1'], [58, 'Val Stone'], [184, 'Alma'], [340, '33.81 (33.81)'], [420, '1:08.95 (35.14)'], [516, '1:08.95'], [585, '4']),
    ...line(570, [43, '2'], [58, 'Amy Reed'], [184, 'Albion'], [516, '1:09.00'], [585, '3']),
    ...line(560, [58, 'Amy Reed'], [184, 'Alma'], [528, 'DQ'], [587, '-']),
    ...line(550, [43, '4'], [58, 'New Person'], [184, 'Alma'], [516, '1:20.00'], [585, '1']),
  ];
  // Same y values as page 1, as real pages have.
  const page2 = [
    ...line(700, [18, 'Event #14 - 50 Free Women']), ...head(690, 'Time'),
    ...line(580, [38, '= 3'], [58, 'Amy Reed'], [184, 'Alma'], [523, '24.37'], [585, '2.5']),
    ...line(570, [127, '11.90'], [149, '(11.90)'], [258, '24.37']),
    ...line(500, [18, 'Event #15 - 1 M Diving Women']), ...head(490, 'Pts'),
    ...line(480, [43, '3'], [58, 'Valerie Stone'], [184, 'Alma'], [518, '153.60'], [585, '3']),
  ];
  const xSwim = [...line(700, [18, 'Event #29 - 200 IM Women']), ...head(690, 'Time'),
    ...line(580, [43, 'X'], [58, 'Amy Reed'], [184, 'Alma'], [516, '2:47.90'], [585, '-'])];
  check('results: an exhibition swim still counts as a time', C.parseMeetResults([xSwim], team, 'Alma').results.map(x => [x.athleteId, x.time]), [['Amy Reed', '2:47.90']]);
  check('Abigail is Abby', C.matchAthlete('Abigail Lane', [{id: 'Abby Lane', name: 'Abby Lane'}]).id, 'Abby Lane');
  const r = C.parseMeetResults([page1, page2], team, 'Alma');
  check('results: final times only, right event, our team only', r.results.map(x => [x.athleteId, x.eventId, x.time]),
    [['Valerie Stone', '100BK', '1:08.95'], ['Amy Reed', '50FR', '24.37'], ['Valerie Stone', 'DV1', '153.60']]);
  check('results: someone not on the roster is reported', r.unmatched, ['New Person']);
  check('results: an unknown layout gives nothing, not guesses',
    C.parseMeetResults([line(700, [18, 'Event 3 Women 50 Free']).concat(line(690, [58, 'Amy Reed'], [300, '24.37']))], team, 'Alma').results, []);
  check('an ambiguous short name matches nobody', C.matchAthlete('Sa Hill', team), null);
  check('an exact name wins over a longer one', C.matchAthlete('Sam Hill', team).id, 'Sam Hill');
  check('relay is not an individual event', C.meetEventId('200 Free Relay Men'), null);
  check('1000 free is not 100 free', C.meetEventId('1000 Free Women'), '1000FR');
  check('re-import keeps saved relay splits', C.keepRelays([{time: '1'}], [{time: '2', relay: 'A'}, {time: '3'}]), [{time: '1'}, {time: '2', relay: 'A'}]);
}

// --- mergeMeetResults, dropLoggedTwice ---
{
  const row = (athleteId, eventId, time, relay) => ({athleteId, eventId, time, ...(relay ? {relay} : {})});
  check('season file: fixes its own events, keeps everything it does not mention',
    C.mergeMeetResults([row('A', '50FR', '24.74'), row('A', '100BK', '1:05.00', 'lead-off')],
      [row('A', '50FR', '29.99'), row('A', '100FR', '55.27'), row('B', '50FR', '25.00'), row('A', '100BK', '1:05.00', 'A'), row('A', '50FR', '24.10', 'A')])
      .map(r => r.athleteId + r.eventId + r.time + (r.relay || '')),
    ['A50FR24.74', 'A100BK1:05.00lead-off', 'A100FR55.27', 'B50FR25.00', 'A50FR24.10A']);
  const official = {m: {eventId: '200FR', time: '2:03.00', date: '11/20/2026'}, r: {eventId: '50FR', time: '24.10', date: '11/19/2026', relay: 'A'}};
  check('a swim logged by hand and officially shows once; other swims stay',
    Object.keys(C.dropLoggedTwice({
      sameWrongDay: {eventId: '200FR', time: '2:03.0', date: '11/19/2026'}, noDate: {eventId: '200FR', time: '2:03.00', date: ''},
      lastYear: {eventId: '200FR', time: '2:03.00', date: '11/20/2025'}, slower: {eventId: '200FR', time: '2:04.00', date: '11/20/2026'},
      relaySplit: {eventId: '50FR', time: '24.10', date: '11/19/2026'}}, official)), ['lastYear', 'slower', 'relaySplit']);
}

// --- upcomingMeets ---
{
  const m = [{id: 'c', dateStart: '2027-01-30'}, {id: 'a', dateStart: '2026-10-09'},
    {id: 'b', dateStart: '2026-11-19', dateEnd: '2026-11-21'}];
  check('past meets are dropped, soonest first, a meet under way stays', C.upcomingMeets(m, '2026-11-20', 3).map(x => x.id), ['b', 'c']);
  check('none left', C.upcomingMeets(m, '2027-05-01', 3), []);
}

// --- groupSwims ---
{
  const w = (id, m, day) => ({id, m, date: new Date(2026, 10, day)});
  const show = g => g.map(x => x.key + ':' + x.swims.map(y => y.id).join(''));
  check('newest meet first, newest swim first, same day keeps its order',
    show(C.groupSwims([w('a', 'old', 7), w('b', 'new', 19), w('c', 'new', 21), w('d', 'new', 21)], x => x.m)), ['new:cdb', 'old:a']);
  check('no swims', C.groupSwims([], x => x.m), []);
}

{
  const ids = l => C.withSessionIds(l).map(s => s.aid);
  const day = [{t: '6:00 – 7:30 AM', n: 'Swim', tag: 'POOL'}, {t: '2:00 – 3:00 PM', n: 'Lift — team', tag: 'LIFT'}, {t: '4 - 6 PM', n: 'Swim', tag: 'POOL'}];
  check('sessions are numbered by kind', ids(day), ['swim-1', 'lift-1', 'swim-2']);
  check('ids stay when the first is removed', ids(C.withSessionIds(day).slice(1)), ['lift-1', 'swim-2']);
  check('a number in use is not given twice', ids([{tag: 'POOL'}, {tag: 'POOL', aid: 'swim-1'}]), ['swim-2', 'swim-1']);
  check('the first diving session is swim-1 too', ids([{tag: 'DIVE'}]), ['swim-1']);
  check('start times', C.attSessions(day).map(s => s.time), ['6:00 AM', '2:00 PM', '4:00 PM']);
  check('rest is not a session', C.attSessions([{tag: 'REST', n: 'Off'}]), []);
  const own = C.attSessions([{t: 'Anytime', n: 'Lift on your own', tag: 'LIFT'}, {t: '6 AM', n: 'Lift — team', tag: 'LIFT', solo: true}]);
  check('own-time lift', own.map(s => s.solo + ' ' + s.time), ['true Anytime', 'false 6:00 AM']);
  const mix = C.attSessions([{t: '6 AM', tag: 'POOL'}, {t: '6 AM', tag: 'DIVE'}]);
  check('pool and diving together', mix.map(s => [s.diversOnly, s.diversOptional].join()), ['false,true', 'true,false']);
  check('diving alone is for everyone', C.attSessions([{tag: 'DIVE'}])[0].diversOnly, false);
  check('empty day', C.attSessions(undefined), []);
}

console.log(`✓ ${passed} assertions passed`);
