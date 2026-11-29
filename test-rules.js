// node test-rules.js  -- asserts bible section 8 scores and cross-checks against sim2.py
'use strict';
var assert = require('assert');
var path = require('path');
var cp = require('child_process');
var R = require('./rules.js');

var SIM_DIR = process.env.PC_SIM_DIR ||
  '/tmp/claude-1000/-home-kilian-dev/63c5b9ce-97bb-4bc3-9dde-aa19566f7565/scratchpad/sim';

var pass = 0;
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); pass++; }

// 1. Reference scores (bible 8)
eq(R.resolveCourse(['gaz', 'alfie', 'nan', 'clive', 'jess', 'kev'], []).L, 384, 'W1 best');
eq(R.resolveCourse(['gaz', 'graham', 'pauline', 'linda', 'clive', 'brenda'], []).L, 934, 'W2 peace');
eq(R.resolveCourse(['derek', 'nan', 'kev', 'clive', 'pauline', 'jess'], []).L, 10, 'W1 draft');
eq(R.resolveCourse(['gaz', 'nan', 'alfie', 'clive', 'pauline', 'jess'], []).L, 168, 'W1 first fix');

// 2. Helpers
eq(R.formatNum(999999), '999,999'); eq(R.formatNum(1234), '1,234'); eq(R.formatNum(7), '7');
eq(R.formatNum(1234567), '1.2 million'); eq(R.formatNum(3456789012), '3.4 billion');
eq(R.opposite(1, 6), 4); eq(R.dist(0, 7, 8), 1); eq(R.dist(1, 5, 8), 4);
eq(R.isPeace(['gaz', 'graham', 'pauline', 'linda', null, null]), true);
eq(R.offerBook([], R.mulberry32(4471)), ['fenwick', 'openbar', 'sue']);
var off = R.offerBook(['fenwick'], R.mulberry32(4471));
eq(off.length, 3); eq(off.indexOf('fenwick'), -1);
eq(R.reactions(['gaz', 'nan', 'alfie', 'derek', 'graham', 'linda']),
   ['grin', 'grin', 'grin', 'neutral', 'glare', 'glare']);
eq(R.reactions(['gaz', 'graham', 'pauline', 'linda', 'derek', null]),
   ['grin', 'soft', 'smile', 'soft', 'neutral', null]);
eq(R.reactions(['derek', 'nan', null, null, null, 'kev']), ['neutral', 'glazed', null, null, null, 'glazed']);

// Event-stream sanity: bank L values are a running sum ending in end.L
function checkEvents(res) {
  var L = 0, ev = res.events;
  assert.strictEqual(ev[0].type, 'start');
  ev.forEach(function (e) { if (e.type === 'bank') { L += e.v * e.times; assert.strictEqual(e.L, L); } });
  assert.strictEqual(ev[ev.length - 1].type, 'end');
  assert.strictEqual(ev[ev.length - 1].L, res.L); assert.strictEqual(L, res.L);
}

// 3. Cross-check vs sim2.py
var SIMNAME = { gaz: 'Gaz', nan: 'Nan', clive: 'Clive', alfie: 'Alfie', brenda: 'Brenda', kev: 'Kev',
  jess: 'Jess', derek: 'Derek', graham: 'Graham', linda: 'Linda', pauline: 'Pauline',
  fenwick: 'Fenwick', maureen: 'Maureen', sue: 'Sue' };
var SIMTRICK = { openbar: 'openbar', speeches: 'speeches', lazysusan: 'susan', pencil: 'pencil' };
var rng = R.mulberry32(20261128);
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
var cases = [];
for (var k = 0; k < 300; k++) {
  var w = R.WEDDINGS[Math.floor(rng() * 4)];
  var pool = w.guests.slice();
  ['fenwick', 'maureen', 'sue'].forEach(function (p) { if (rng() < 0.6) pool.push(p); });
  if (rng() < 0.15) pool.push('maureen'); // occasionally two Maureens
  shuffle(pool);
  var seats = pool.slice(0, w.chairs);
  var tricks = ['openbar', 'speeches', 'lazysusan', 'pencil'].filter(function () { return rng() < 0.4; });
  cases.push({ seats: seats, tricks: tricks });
}
var py = [
  'import sys, json',
  'sys.path.insert(0, sys.argv[1])',
  'from sim2 import course',
  'cases = json.load(sys.stdin)',
  'print(json.dumps([course(c["seats"], tuple(c["tricks"])) for c in cases]))'
].join('\n');
var input = JSON.stringify(cases.map(function (c) {
  return { seats: c.seats.map(function (g) { return SIMNAME[g]; }), tricks: c.tricks.map(function (t) { return SIMTRICK[t]; }) };
}));
var out = cp.spawnSync('python3', ['-I', '-c', py, SIM_DIR], { input: input, encoding: 'utf8' });
if (out.status !== 0) { console.error(out.stderr); process.exit(1); }
var simL = JSON.parse(out.stdout);
var fails = 0, capHits = 0;
cases.forEach(function (c, i) {
  var r = R.resolveCourse(c.seats, c.tricks, { cap: 40 }); // sim2.py uses a 40-trigger cap
  checkEvents(r);
  if (r.events.some(function (e) { return e.type === 'cap'; })) capHits++;
  if (r.L !== simL[i]) { fails++; if (fails < 6) console.error('MISMATCH', JSON.stringify(c), r.L, simL[i]); }
  else pass++;
  checkEvents(R.resolveCourse(c.seats, c.tricks)); // default cap
});
assert.strictEqual(fails, 0, fails + ' sim mismatches');
console.log('OK: ' + pass + ' assertions passed (' + cases.length + ' sim cross-checks, ' + capHits + ' hit the 40 cap)');
