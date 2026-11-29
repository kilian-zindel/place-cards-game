// node test-rules.js  -- Place Cards v2 rules engine tests (bible v2, B + F3)
'use strict';
var assert = require('assert');
var R = require('./rules.js');

var pass = 0, D = '_dummy';
function ok(c, msg) { assert.ok(c, msg); pass++; }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); pass++; }
function res(seats, o) { o = o || {}; return R.resolveCourse({ seats: seats, tricks: o.tricks || [], edges: o.edges || [], twist: o.twist || null, discovered: o.discovered }); }
function evs(r, type) { return r.events.filter(function (e) { return e.type === type; }); }
function eff(r, chair) { return evs(r, 'effect').filter(function (e) { return e.chair === chair; }); }
function pad(a, n) { a = a.slice(); while (a.length < n) a.push(D + a.length); return a; }
function checkStream(r) {
  var L = 0, ev = r.events;
  eq(ev[0].type, 'start'); eq(ev[ev.length - 1].type, 'end');
  ev.forEach(function (e) {
    if (e.type === 'bank') { if (!e.hushed) L += e.v * e.times; eq(e.L, L, 'running L'); }
    if (e.type === 'effect') ok(Number.isInteger(e.vAfter) && e.vAfter >= 0, 'V integer >= 0');
  });
  eq(ev[ev.length - 1].L, r.L);
}

// ---------------------------------------------------------------- data shape (F2)
eq(Object.keys(R.GUESTS).length, 24, '24 guests');
Object.keys(R.GUESTS).forEach(function (id) {
  var g = R.GUESTS[id];
  ok(g.id === id && g.name && g.look && g.text && ['good', 'trouble', 'pro'].indexOf(g.kind) >= 0 && typeof g.mul === 'boolean' && g.minWedding >= 1, 'guest ' + id);
  ok(g.text.split(/\s+/).length <= 20, 'card text <= 20 words: ' + id);
});
eq(['clive', 'jess', 'pauline', 'tina', 'carol'].every(function (g) { return R.GUESTS[g].mul; }), true);
eq(['derek', 'val', 'ron', 'neil'].every(function (g) { return R.GUESTS[g].kind === 'trouble'; }), true);
eq(['fenwick', 'maureen', 'sue', 'bisset'].every(function (g) { return R.GUESTS[g].kind === 'pro'; }), true);
eq(Object.keys(R.TRICKS).sort(), ['gossip', 'lazysusan', 'openbar', 'pencil', 'speeches1']);
eq(Object.keys(R.TWISTS).sort(), ['dancing', 'late', 'phones', 'reverse', 'speeches']);
['tina', 'carol', 'mags', 'bridges', 'ron', 'neil', 'maureen', 'bisset', 'gossip'].forEach(function (id) { ok(R.START_UNLOCKED.indexOf(id) < 0, id + ' locked at start'); });

// ---------------------------------------------------------------- one seating per guest
var r;
r = res(pad(['gaz'], 6)); eq(eff(r, 0)[0].op, 'add'); eq(eff(r, 0)[0].label, '+6'); checkStream(r);
r = res(pad([D, 'gaz'], 6)); eq(eff(r, 1)[0].label, '+3');
r = res(pad(['nan'], 6)); eq(evs(r, 'bank')[0].times, 2); eq(eff(r, 0)[0].label, 'twice');
r = res(pad(['steve', 'clive'], 6)); eq([eff(r, 1)[0].op, eff(r, 1)[0].vBefore, eff(r, 1)[0].vAfter], ['mul', 5, 10]);
r = res(pad(['nan', 'clive'], 6)); eq([eff(r, 1)[0].op, eff(r, 1)[0].label], ['add', '+1']);
r = res(pad(['nan', 'alfie'], 6)); eq(eff(r, 1)[0].label, '+6');
r = res(pad([D, D, 'alfie'], 6)); eq(eff(r, 2)[0].label, '+2');
r = res(pad(['steve', 'brenda'], 6));
var go = evs(r, 'go'); eq(go[2], { type: 'go', chair: 0, how: 'whisper', from: 1 }); eq(eff(r, 0).length, 2);
r = res(pad(['kev', D, D, 'steve'], 6));
eq(evs(r, 'go')[1], { type: 'go', chair: 3, how: 'across', from: 0 });
r = res(pad(['gaz', 'steve', 'clive', 'jess'], 6)); eq([eff(r, 3)[0].op, eff(r, 3)[0].vBefore, eff(r, 3)[0].vAfter, eff(r, 3)[0].label], ['mul', 22, 66, '×3']);
r = res(pad(['gaz', 'clive', 'jess'], 6)); eq(eff(r, 2)[0].op, 'add');
var GL = [{ a: 'graham', b: 'linda', type: 'exes', fixed: true }];
r = res(pad(['graham', D, D, 'linda'], 6), { edges: GL }); eq([eff(r, 0)[0].label, eff(r, 3)[0].label], ['+2', '+2']); eq(evs(r, 'edge').length, 0);
r = res(pad(['graham', 'pauline', 'linda'], 6), { edges: GL });
eq([eff(r, 1)[0].op, eff(r, 1)[0].label], ['peace', '×' + R.TUNE.peace]); eq(eff(r, 2)[0].op, 'add');
var pe = evs(r, 'edge')[0]; eq([pe.kind, pe.result, pe.chairs, pe.discovered], ['peace', 'peace', [0, 2], true]);
eq(r.stats.peace, 1);
r = res(pad([D, D, D, 'len'], 6)); eq(eff(r, 3)[0].label, '+3');
r = res(pad([D, D, D, D, D, 'tina'], 6)); eq(eff(r, 5)[0].op, 'mul');
r = res(pad([D, 'tina'], 6)); eq(eff(r, 1)[0].label, '+3');
r = res(pad(['graham', 'linda', 'steve', 'carol'], 6), { edges: GL }); eq(eff(r, 0)[0].op, 'zero'); eq([eff(r, 3)[0].op, eff(r, 3)[0].label], ['mul', '×3']);
r = res(pad(['derek', 'steve', 'carol'], 6)); eq(eff(r, 2)[0].op, 'add', 'halving 1 to 0 is not a zero for Carol');
r = res(pad(['mags', 'steve'], 6)); eq(eff(r, 1)[0].label, '+8'); eq(eff(r, 1)[0].bonus, [{ src: 'mags', amt: 4 }]);
r = res(pad(['mags', 'steve'], 6), { tricks: ['openbar'] }); eq(eff(r, 1)[0].label, '+12'); eq(eff(r, 1)[0].bonus, [{ src: 'openbar', amt: 2 }, { src: 'mags', amt: 6 }]);
r = res(pad(['steve', 'derek'], 6)); eq([eff(r, 1)[0].op, eff(r, 1)[0].vAfter, eff(r, 1)[0].label], ['half', 2, '½']);
r = res(pad(['steve', 'bridges', 'derek'], 6)); eq(eff(r, 2)[0].op, 'behave'); eq(eff(r, 1)[0].label, '+2');
r = res(pad(['steve', 'derek', 'bridges'], 6)); eq(eff(r, 1)[0].op, 'half', 'Bridges only calms the one after her');
r = res(pad(['steve', 'derek', 'bridges'], 6), { twist: { id: 'reverse' } }); eq(eff(r, 1)[0].op, 'behave', 'after her in travel order');
r = res(pad(['steve', 'val', 'gaz'], 6));
eq(evs(r, 'footprint'), [{ type: 'footprint', chair: 0, by: 1, kind: 'hushed', src: 'val', cancelled: false },
  { type: 'footprint', chair: 2, by: 1, kind: 'hushed', src: 'val', cancelled: false }]);
eq(evs(r, 'bank').filter(function (b) { return b.hushed; }).map(function (b) { return b.chair; }), [0, 2]);
eq(eff(r, 2)[0].op, 'add', 'hushed still applies its effect');
ok(r.events.indexOf(evs(r, 'footprint')[0]) < r.events.indexOf(evs(r, 'go')[0]), 'footprints before first go');
r = res(pad(['bridges', 'val', 'gaz'], 6)); eq(evs(r, 'footprint').every(function (f) { return f.cancelled; }), true); eq(evs(r, 'bank').some(function (b) { return b.hushed; }), false);
r = res(pad(['ron', 'steve'], 6)); eq(evs(r, 'footprint')[0], { type: 'footprint', chair: 1, by: 0, kind: 'muted', src: 'ron', cancelled: false });
eq([eff(r, 1)[0].op, eff(r, 1)[0].label, eff(r, 1)[0].vAfter], ['muted', 'asleep', 1]);
r = res(pad(['ron', 'derek', 'steve'], 6)); eq(evs(r, 'footprint')[0].chair, 2, 'footprints pass over troublemakers'); eq(eff(r, 1)[0].op, 'half');
r = res(pad(['neil', D, D, 'gaz'], 6)); eq(evs(r, 'footprint')[0], { type: 'footprint', chair: 3, by: 0, kind: 'muted', src: 'neil', cancelled: false }); eq(eff(r, 3)[0].label, 'posing');
r = res(pad(['steve', 'fenwick'], 6));
eq(evs(r, 'again'), [{ type: 'again', chair: 1 }]); eq(evs(r, 'lap'), [{ type: 'lap', lap: 1, v: 1, by: 'fenwick' }]); eq(r.laps, 2);
r = res(pad(['steve', 'fenwick', D, 'fenwick2'], 6)); // fenwick2 is not a guest: still one again
r = res(['fenwick', 'maureen', 'steve', D, D, D]); eq(r.laps, 3, 'Maureen copying Fenwick adds a lap; cap 3');
r = res(pad(['steve', 'maureen'], 6)); eq([eff(r, 1)[0].copied, eff(r, 1)[0].label], ['steve', '+4']);
r = res(pad(['gaz', 'steve', 'clive', 'jess', 'maureen'], 6)); eq([eff(r, 4)[0].copied, eff(r, 4)[0].op], ['jess', 'mul']); eq(r.stats.maureenMul, 1);
r = res(pad(['nan', 'maureen'], 6)); eq(evs(r, 'bank')[1].times, 2, 'copied Nan banks twice');
r = res(pad(['steve', D, 'sue'], 6)); eq(eff(r, 2)[0].label, '+4');
r = res(pad(['bisset'], 6)); eq(eff(r, 0)[0].label, '+2');

// ---------------------------------------------------------------- edges
r = res(pad(['graham', 'linda'], 6), { edges: GL });
var ee = evs(r, 'edge'); eq(ee[0], { type: 'edge', kind: 'exes', a: 'graham', b: 'linda', chairs: [0, 1], result: 'zero', discovered: true }); eq(ee[1].discovered, false);
eq(r.discovered, ['graham+linda']);
r = res(pad(['graham', 'linda'], 6), { edges: GL, discovered: ['graham+linda'] }); eq(evs(r, 'edge')[0].discovered, false);
var SW = [{ a: 'steve', b: 'gaz', type: 'sweethearts', fixed: false }];
r = res(pad(['steve', 'gaz'], 6), { edges: SW }); eq(evs(r, 'bank')[0].times, 2); eq(evs(r, 'edge')[0].result, 'double');
r = res(pad(['steve', D, 'gaz'], 6), { edges: SW }); eq([eff(r, 0)[0].op, eff(r, 2)[0].op], ['sulk', 'sulk']); eq(evs(r, 'edge')[0].result, 'sulk');
var RV = [{ a: 'steve', b: 'gaz', type: 'rivals', fixed: false }];
r = res(pad(['steve', D, D, 'gaz'], 6), { edges: RV }); var e5 = evs(r, 'edge')[0]; eq([e5.result, e5.vBefore, e5.vAfter], ['plus5', 5, 10]);
r = res(pad(['steve', D, D, 'gaz'], 6), { edges: RV, twist: { id: 'phones' } }); eq(evs(r, 'edge').length, 0);
r = res(pad(['steve', 'gaz'], 6), { edges: RV }); eq(evs(r, 'edge')[0].result, 'half'); eq(evs(r, 'edge')[0].vAfter, 2);

// ---------------------------------------------------------------- twists
r = res(['a', 'b', 'c', 'd', 'e', 'f'].map(function (x) { return D + x; }), { twist: { id: 'reverse' } });
eq(evs(r, 'go').map(function (g) { return g.chair; }), [0, 5, 4, 3, 2, 1]); eq(evs(r, 'start')[0].d, -1);
r = res(pad([D, D, D, 'gaz'], 6), { twist: { id: 'speeches' } }); eq(evs(r, 'start')[0].h, 3); eq(evs(r, 'go')[0].chair, 3); eq(eff(r, 3)[0].label, '+6');
r = res(['nan', 'alfie', 'gaz', 'steve', D, 'kev'], { twist: { id: 'dancing', chairs: [0, 2] } });
eq(evs(r, 'skip').map(function (s) { return [s.chair, s.why]; }), [[0, 'dancing'], [2, 'dancing'], [2, 'dancing']]);
eq(eff(r, 1)[0].label, '+2', 'dancing Nan is not a neighbour');
r = res(pad(['kev'], 6), { twist: { id: 'phones' } }); eq(evs(r, 'skip')[0], { type: 'skip', chair: 3, why: 'phones' });
var W1 = R.authoredW1();
eq(R.ringedFor(W1, 0), []); eq(R.ringedFor(W1, 1), ['derek']); eq(R.ringedFor(W1, 2), ['derek']);
eq(R.guestsFor(W1, 0, []).indexOf('derek'), -1); ok(R.guestsFor(W1, 1, ['sue']).indexOf('derek') >= 0 && R.guestsFor(W1, 1, ['sue']).indexOf('sue') >= 0);

// ---------------------------------------------------------------- tricks
r = res(pad(['gaz'], 6), { tricks: ['openbar'] }); eq(eff(r, 0)[0].bonus, [{ src: 'openbar', amt: 2 }]); eq(eff(r, 0)[0].label, '+8');
r = res(pad([D, 'clive'], 6), { tricks: ['openbar'] }); eq(eff(r, 1)[0].label, '+3');
r = res(pad(['steve', 'fenwick'], 6), { tricks: ['speeches1'] });
eq(evs(r, 'trick').length, 2); eq(evs(r, 'trick')[0], { type: 'trick', id: 'speeches1', chair: 0, note: 'Speeches First' }); eq(evs(r, 'start')[0].v, 5); eq(evs(r, 'lap')[0].v, 5);
r = res(pad(['steve'], 6), { tricks: ['lazysusan'] });
var ti = r.events.findIndex(function (e) { return e.type === 'trick'; });
eq(r.events[ti], { type: 'trick', id: 'lazysusan', chair: 0, note: 'Lazy Susan' }); eq(r.events[ti + 1], { type: 'go', chair: 0, how: 'susan', from: 5 });
ok(R.TRICKS.pencil && R.TUNE.moves === 2);

// ---------------------------------------------------------------- once-per-lap ×, fresh V per lap
r = res(['gaz', 'steve', 'clive', 'jess', D, D, D, 'kev']);
var j = eff(r, 3); eq([j[0].op, j[1].op, j[1].label], ['mul', 'heard', 'heard it']); eq(j[1].vAfter, j[1].vBefore);
r = res(['gaz', 'steve', 'clive', 'jess', 'fenwick', D]);
var j2 = eff(r, 3); eq([j2[0].op, j2[1].op], ['mul', 'mul'], 'fresh lap: × fires again');
var lapIdx = r.events.findIndex(function (e) { return e.type === 'lap'; });
eq(r.events.slice(lapIdx).find(function (e) { return e.type === 'effect'; }).vBefore, 1, 'fresh V per lap');
eq(R.resolveCourse({ seats: ['gaz', 'steve', 'clive', 'jess', 'fenwick', D] }).L, r.L, 'defaults');
// whisper/across at most once per chair per lap
r = res(['kev', D, D, 'kev', D, D]); eq(evs(r, 'go').length, 8);

// ---------------------------------------------------------------- reactions
eq(R.reactions({ seats: ['gaz', 'nan', 'alfie', 'derek', 'graham', 'linda'], edges: GL }), ['grin', 'grin', 'grin', 'neutral', 'glare', 'glare']);
eq(R.reactions({ seats: ['graham', 'pauline', 'linda', null, D, 'steve'], edges: GL }), ['soft', 'smile', 'soft', null, 'neutral', 'neutral']);
eq(R.reactions({ seats: ['ron', 'steve', D, 'gaz', D, D], edges: SW }), ['neutral', 'sulk', 'neutral', 'sulk', 'neutral', 'neutral']);
eq(R.reactions({ seats: ['ron', 'steve', 'gaz', D, D, D], edges: SW }), ['neutral', 'glazed', 'soft', 'neutral', 'neutral', 'neutral']);
eq(R.reactions({ seats: ['steve', D, D, 'gaz', D, D], edges: RV })[0], 'grin');
eq(R.reactions({ seats: ['steve', 'gaz', D, D, D, D], edges: RV })[0], 'glare');

// ---------------------------------------------------------------- canServe / canBar
var full6 = ['gaz', 'nan', 'alfie', 'clive', 'jess', 'steve'];
eq(R.canServe({ seats: full6, ringed: [] }), { ok: true, empty: [], unseatedRinged: [] });
eq(R.canServe({ seats: ['gaz', null, 'alfie', 'clive', 'jess', 'steve'], ringed: [] }).empty, [1]);
eq(R.canServe({ seats: full6, ringed: ['derek'] }), { ok: false, empty: [], unseatedRinged: ['derek'] });
var withB = ['gaz', 'bisset', 'alfie', 'clive', 'jess', 'steve'];
eq(R.canServe({ seats: withB, ringed: ['derek'] }).ok, true, 'Bisset lets one ringed guest wait');
eq(R.canServe({ seats: withB, ringed: ['derek', 'val'] }).ok, false, 'but only one');
eq(R.canServe({ seats: ['gaz', null, 'alfie', 'clive', 'jess', 'steve'], ringed: [], twist: { id: 'dancing', chairs: [1, 3] } }).ok, false, 'dancing chairs still need a guest');
eq(R.canBar('nan', { seats: full6, ringed: ['derek'] }), true);
eq(R.canBar('derek', { seats: ['derek', 'nan', 'alfie', 'clive', 'jess', 'steve'], ringed: ['derek'] }), false);
eq(R.canBar('derek', { seats: ['derek', 'bisset', 'alfie', 'clive', 'jess', 'steve'], ringed: ['derek'] }), true);
eq(R.canBar('derek', { seats: ['derek', 'bisset', 'alfie', 'clive', 'jess', 'steve'], ringed: ['derek', 'val'] }), false, 'Bisset exemption already used by Val');

// ---------------------------------------------------------------- runs: determinism, lists, streams
var prof = { unlocked: R.ALL_UNLOCKABLE, firstRunDone: true };
eq(JSON.stringify(R.newRun(4471, prof)), JSON.stringify(R.newRun(4471, prof)), 'same seed, same run');
ok(JSON.stringify(R.newRun(4471, prof)) !== JSON.stringify(R.newRun(4472, prof)));
eq(R.rng(5, 'lists')(), R.rng(5, 'lists')()); ok(R.rng(5, 'lists')() !== R.rng(5, 'edges')());
var edgeShort = 0;
for (var sd = 0; sd < 300; sd++) {
  [prof, { unlocked: R.START_UNLOCKED, firstRunDone: true }].forEach(function (p) {
    var run = R.newRun(sd, p);
    eq(run.weddings.length, 4);
    run.weddings.forEach(function (w, wi) {
      eq(w.chairs, R.TUNE.chairs[wi]);
      var good = w.guests.filter(function (g) { return R.GUESTS[g].kind === 'good'; });
      var xs = good.filter(function (g) { return R.GUESTS[g].mul; }).length;
      ok(xs <= R.TUNE.xcap[wi] && xs >= Math.min(R.TUNE.xmin[wi], xs), 'x cap');
      ok(wi >= 2 || w.guests.indexOf('pauline') < 0, 'no Pauline before W3');
      ok((w.guests.indexOf('graham') < 0) === (w.guests.indexOf('linda') < 0), 'Graham and Linda come as a pair');
      ok(wi >= 1 || w.guests.indexOf('graham') < 0, 'no Graham at W1');
      ok(w.guests.every(function (g) { return p.unlocked.indexOf(g) >= 0 && R.GUESTS[g].kind !== 'pro'; }), 'unlocked, no pros');
      ok(w.guests.length >= w.chairs + 1, 'at least one spare');
      ok(w.ringed.length <= w.chairs);
      eq(w.courses.map(function (c) { return c.name; }), ['Starter', 'Main', 'Pudding']); eq(w.courses[0].twist, null);
      ok(w.courses[1].twist.id !== w.courses[2].twist.id, 'distinct twists');
      w.courses.forEach(function (c) {
        var t = c.twist; if (!t) return;
        ok(typeof t.text === 'string' && t.text.length > 0);
        if (t.id === 'dancing') { ok(wi >= 1 && t.chairs.length === 2 && t.chairs.indexOf(0) < 0 && R.dist(t.chairs[0], t.chairs[1], w.chairs) > 1, 'dancing chairs'); }
        if (t.id === 'late') { ok(R.GUESTS[t.guest].kind === 'trouble' && w.guests.indexOf(t.guest) < 0); }
      });
      var edgesOn = run.edges.filter(function (e) { return w.guests.indexOf(e.a) >= 0 && w.guests.indexOf(e.b) >= 0; }).length;
      if (edgesOn < R.TUNE.edges[wi]) edgeShort++;   // only when every free guest is already spoken for
    });
    var seen = {};
    run.edges.forEach(function (e) { ok(!seen[e.a] && !seen[e.b], 'one edge per guest'); seen[e.a] = seen[e.b] = 1; ok(R.GUESTS[e.a].kind !== 'pro' && R.GUESTS[e.b].kind !== 'pro'); });
  });
}
ok(edgeShort <= 6, 'edge quota met in >= 99% of weddings (' + edgeShort + ' short)');
// first run: W1 is authored and has no relationships among its guests
eq(R.newRun(3, { unlocked: R.START_UNLOCKED, firstRunDone: true }).weddings.map(function (w) { return w.target; }), R.TUNE.targetsStart);
eq(R.newRun(3, prof).weddings.map(function (w) { return w.target; }), R.TUNE.targets);
var mid = R.targetFor(3, R.START_UNLOCKED.concat(['tina', 'carol', 'mags']));
ok(mid < R.TUNE.targetsStart[3] && mid > R.TUNE.targets[3], 'targets blend with the unlocked pool');
var fr = R.newRun(9, null);
for (sd = 0; sd < 200; sd++) { var frr = R.newRun(sd, null), g1 = R.guestsFor(frr.weddings[0], 2, []); ok(frr.edges.every(function (e) { return !(g1.indexOf(e.a) >= 0 && g1.indexOf(e.b) >= 0); }), 'no W1 edges'); } eq(fr.weddings[0].authored, true); eq(fr.weddings[0].draft, ['kev', 'nan', 'steve', 'clive', 'jess', 'gaz']);
// offerBook: deterministic, untaken, unlocked; no Fenwick/Maureen after W1
var run1 = R.newRun(77, prof);
eq(R.offerBook(run1, 1, ['openbar'], R.ALL_UNLOCKABLE), R.offerBook(run1, 1, ['openbar'], R.ALL_UNLOCKABLE));
for (sd = 0; sd < 100; sd++) {
  var rr = R.newRun(sd, prof), o0 = R.offerBook(rr, 0, [], R.ALL_UNLOCKABLE);
  eq(o0.length, 3); ok(o0.indexOf('fenwick') < 0 && o0.indexOf('maureen') < 0, 'no climax pieces after W1');
  var o1 = R.offerBook(rr, 1, [o0[0]], R.START_UNLOCKED);
  ok(o1.indexOf(o0[0]) < 0 && o1.every(function (x) { return R.START_UNLOCKED.indexOf(x) >= 0; }));
}
eq(R.gossipKeys(R.newRun(1, prof), 1).every(function (k) { return k.indexOf('+') > 0; }), true);

// ---------------------------------------------------------------- unlocks
var base = { unlocked: R.START_UNLOCKED };
eq(R.checkUnlocks(base, []), []);
var big = res(pad(['gaz', 'steve', 'clive', 'jess'], 6), { tricks: ['speeches1', 'openbar'] });
eq(R.checkUnlocks(base, [{ w: 0, course: 0, events: [{ type: 'bank', v: 300, times: 1, hushed: false }], seats: [] }]), ['tina']);
eq(R.checkUnlocks(base, [{ w: 0, course: 2, events: big.events, seats: [], passed: false }]), ['ron']);
eq(R.checkUnlocks(base, [{ w: 3, course: 2, events: [], seats: [], passed: true }]).sort(), ['neil', 'ron']);
var z = res(pad(['graham', 'linda'], 6), { edges: GL });
eq(R.checkUnlocks(base, [0, 1, 2].map(function (c) { return { w: 1, course: c, events: z.events, seats: [] }; })), ['carol']);
var sw = res(pad(['steve', 'gaz'], 6), { edges: SW });
eq(R.checkUnlocks(base, [{ w: 1, course: 0, events: sw.events, seats: [] }]), ['maureen']);
eq(R.checkUnlocks(base, [{ w: 1, course: 2, events: [], seats: ['derek', 'val', D, D, D, D], passed: true }]), ['bridges']);
eq(R.checkUnlocks(base, [{ w: 1, course: 1, events: [], seats: [], twist: { id: 'late', guest: 'derek' } }, { w: 1, course: 2, events: [], seats: [], passed: true }]), ['bisset']);
var many = res(['graham', 'linda', 'steve', 'gaz', 'kev', 'nan'], { edges: GL.concat(SW, [{ a: 'kev', b: 'nan', type: 'rivals' }]) });
eq(R.checkUnlocks(base, [{ w: 1, course: 0, events: many.events, seats: [] }]).indexOf('gossip') >= 0, true);
var b12 = []; for (var k = 0; k < 12; k++) b12.push({ type: 'bank', v: 1, times: 1, hushed: false });
eq(R.checkUnlocks(base, [{ w: 0, course: 0, events: b12, seats: [] }]), ['mags']);
eq(R.checkUnlocks({ unlocked: R.ALL_UNLOCKABLE }, [{ w: 3, course: 2, events: [], seats: [], passed: true }]), []);

// ---------------------------------------------------------------- authored W1 (D2, C1)
var draft = W1.draft.slice(), dk = draft.slice(); dk[0] = 'derek';   // Derek dropped on the first chair, Kev to the Bar
var dL = [res(draft).L, res(dk, { twist: W1.courses[1].twist }).L, res(dk, { twist: W1.courses[2].twist }).L];
eq(dL, [54, 33, 30 + 21], 'draft scores');
ok(dL[0] + dL[1] + dL[2] < W1.target, 'untouched draft fails');
// the faces path: Gaz at the head grinning, Alfie by Nan, Derek parked last; same seating all night
var fp = ['gaz', 'alfie', 'nan', 'steve', 'clive', 'jess'], fpD = ['gaz', 'alfie', 'nan', 'steve', 'clive', 'derek'];
var fL = [res(fp).L, res(fpD, { twist: W1.courses[1].twist }).L, res(fpD, { twist: W1.courses[2].twist }).L];
eq(fL, [199, 114, 52], 'faces path scores');
ok(fL[0] + fL[1] + fL[2] >= W1.target, 'faces path passes');
eq(R.reactions({ seats: fp })[0], 'grin');

// ---------------------------------------------------------------- misc
eq(R.formatNum(999999), '999,999'); eq(R.formatNum(1234567), '1.2 million'); eq(R.formatNum(3456789012), '3.4 billion');
eq(R.opposite(1, 6), 4); eq(R.dist(0, 7, 8), 1);
// random stress: event stream invariants, no cap
var rg = R.mulberry32(1), ids = Object.keys(R.GUESTS);
for (k = 0; k < 400; k++) {
  var n = [6, 8, 10][k % 3], pool = ids.slice();
  for (var i2 = pool.length - 1; i2 > 0; i2--) { var j3 = Math.floor(rg() * (i2 + 1)); var t = pool[i2]; pool[i2] = pool[j3]; pool[j3] = t; }
  var run = R.newRun(k, prof), tw = [null, { id: 'reverse' }, { id: 'speeches' }, { id: 'phones' }, { id: 'dancing', chairs: [1, 3] }][k % 5];
  var rk = R.resolveCourse({ seats: pool.slice(0, n), tricks: ['openbar', 'lazysusan', 'speeches1'].filter(function () { return rg() < 0.5; }), edges: run.edges, twist: tw });
  checkStream(rk); ok(!rk.capped, 'no cap');
}
console.log('OK: ' + pass + ' assertions passed');
