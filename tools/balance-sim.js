#!/usr/bin/env node
/* Place Cards v2 balance harness (run: node tools/balance-sim.js).
 *   node tools/balance-sim.js [--seeds 200] [--best 60] [--climb 20] [--workers 8] [--set both|all|start]
 * Reuses rules.js directly. Prints the one-screen report and the acceptance checks; exits 1 on a failed check.
 */
'use strict';
var path = require('path');
var wt = require('worker_threads');
var R = require(path.join(__dirname, '..', 'rules.js'));

function arg(name, def) {
  var i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
var CFG = {
  seeds: +arg('seeds', 200), best: +arg('best', 60), climb: +arg('climb', 20),
  workers: +arg('workers', require('os').cpus().length), set: arg('set', 'both'), seed0: +arg('seed0', 1000),
  tune: JSON.parse(arg('tune', '{}'))
};
Object.assign(R.TUNE, wt.isMainThread ? CFG.tune : wt.workerData.tune);

// ------------------------------------------------------------------ search helpers
function has(a, x) { return a.indexOf(x) !== -1; }
function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

function Ctx(w, c, run, pros, tricks) {
  var twist = w.courses[c].twist;
  return {
    n: w.chairs, pool: R.guestsFor(w, c, pros), ringed: R.ringedFor(w, c), twist: twist,
    edges: run.edges, tricks: tricks, target: w.target
  };
}
function evalL(ctx, seats) {
  return R.resolveCourse({ seats: seats, tricks: ctx.tricks, edges: ctx.edges, twist: ctx.twist, quiet: true }).L;
}
function full(ctx, seats) { return R.resolveCourse({ seats: seats, tricks: ctx.tricks, edges: ctx.edges, twist: ctx.twist, quiet: true }); }

function randomSeating(ctx, r) {
  var n = ctx.n, seats = new Array(n).fill(null);
  var chairs = shuffle(Array.from({ length: n }, function (_, i) { return i; }), r);
  var ring = shuffle(ctx.pool.filter(function (g) { return has(ctx.ringed, g); }), r);
  var rest = shuffle(ctx.pool.filter(function (g) { return !has(ctx.ringed, g); }), r);
  var k = 0, i;
  for (i = 0; i < ring.length && k < n; i++) seats[chairs[k++]] = ring[i];
  for (i = 0; k < n; i++) seats[chairs[k++]] = rest[i];
  return seats;
}
function benchOf(ctx, seats) { return ctx.pool.filter(function (g) { return !has(seats, g); }); }

// all legal single Moves: chair<->chair, chair<->Bar (ringed never to the Bar)
function moves(ctx, seats, bench) {
  var out = [], n = ctx.n, i, j;
  for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) out.push([0, i, j]);
  for (i = 0; i < n; i++) {
    if (has(ctx.ringed, seats[i])) continue;
    for (j = 0; j < bench.length; j++) out.push([1, i, j]);
  }
  return out;
}
function apply(seats, bench, m) {
  var s = seats.slice(), b = bench.slice(), t;
  if (m[0] === 0) { t = s[m[1]]; s[m[1]] = s[m[2]]; s[m[2]] = t; }
  else { t = s[m[1]]; s[m[1]] = b[m[2]]; b[m[2]] = t; }
  return [s, b];
}
function hillClimb(ctx, seats, r, scoreFn) {
  scoreFn = scoreFn || evalL;
  var bench = benchOf(ctx, seats), cur = scoreFn(ctx, seats), improved = true;
  while (improved) {
    improved = false;
    var ms = shuffle(moves(ctx, seats, bench), r);
    for (var k = 0; k < ms.length; k++) {
      var nb = apply(seats, bench, ms[k]), sc = scoreFn(ctx, nb[0]);
      if (sc > cur) { seats = nb[0]; bench = nb[1]; cur = sc; improved = true; break; }
    }
  }
  return { seats: seats, L: cur };
}
function greedySeating(ctx) {
  var n = ctx.n, geo = R.courseGeom(ctx.twist, n), seats = new Array(n).fill(null);
  var left = ctx.pool.slice();
  for (var k = 0; k < n; k++) {
    var c = geo.order[k], chairsLeft = n - k;
    var ringLeft = left.filter(function (g) { return has(ctx.ringed, g); });
    var cands = ringLeft.length >= chairsLeft ? ringLeft : left;
    var best = null, bestL = -Infinity;
    for (var i = 0; i < cands.length; i++) {
      seats[c] = cands[i];
      var L = evalL(ctx, seats);
      if (L > bestL) { bestL = L; best = cands[i]; }
    }
    seats[c] = best; left.splice(left.indexOf(best), 1);
  }
  return seats;
}
// iterated local search: kick the incumbent with a few random Moves, re-climb, keep if better
function ils(ctx, start, iters, r) {
  var best = hillClimb(ctx, start, r);
  for (var k = 0; k < iters; k++) {
    var s = best.seats, b = benchOf(ctx, s), kicks = 2 + Math.floor(r() * 3);
    for (var j = 0; j < kicks; j++) { var ms = moves(ctx, s, b), nb = apply(s, b, ms[Math.floor(r() * ms.length)]); s = nb[0]; b = nb[1]; }
    var h = hillClimb(ctx, s, r);
    if (h.L >= best.L) best = h;
  }
  return best;
}
function climbStarter(ctx, restarts, r) {
  var best = hillClimb(ctx, greedySeating(ctx), r);
  for (var k = 1; k < restarts; k++) {
    var h = hillClimb(ctx, randomSeating(ctx, r), r);
    if (h.L > best.L) best = h;
  }
  return best;
}
// free (late arrival) placement: seat any newly-ringed guest not on the table
function placeLate(ctx, seats) {
  var missing = ctx.ringed.filter(function (g) { return !has(seats, g); });
  missing.forEach(function (g) {
    var best = null, bestL = -Infinity;
    for (var i = 0; i < ctx.n; i++) {
      if (has(ctx.ringed, seats[i])) continue;
      var s = seats.slice(); s[i] = g;
      var L = evalL(ctx, s);
      if (L > bestL) { bestL = L; best = s; }
    }
    seats = best;
  });
  return seats;
}
// best sequence of up to k Moves (beam search)
function bestMoves(ctx, seats, k, beamW) {
  beamW = beamW || 8;
  var beam = [{ s: seats, b: benchOf(ctx, seats), L: evalL(ctx, seats) }], best = beam[0];
  for (var step = 0; step < k; step++) {
    var next = [];
    beam.forEach(function (st) {
      moves(ctx, st.s, st.b).forEach(function (m) {
        var nb = apply(st.s, st.b, m);
        next.push({ s: nb[0], b: nb[1], L: evalL(ctx, nb[0]) });
      });
    });
    next.sort(function (a, b) { return b.L - a.L; });
    beam = next.slice(0, beamW);
    if (beam.length && beam[0].L > best.L) best = beam[0];
  }
  return { seats: best.s, L: best.L };
}
// faces objective: what the UI teaches (no numbers)
function facesScore(ctx, seats) {
  var f = R.reactions({ seats: seats, edges: ctx.edges, twist: ctx.twist }), sc = 0, geo = R.courseGeom(ctx.twist, ctx.n);
  for (var i = 0; i < f.length; i++) {
    if (f[i] === 'grin' || f[i] === 'soft' || f[i] === 'smile') sc += 1;
    if (f[i] === 'glare' || f[i] === 'glazed' || f[i] === 'sulk') sc -= 2;
    var g = R.GUESTS[seats[i]];
    if (g && g.kind === 'trouble' && (geo.pos[i] === 0 || geo.pos[i] === ctx.n - 1)) sc += 1;
  }
  return sc;
}
function facesSeating(ctx, r) {
  var best = null;
  for (var k = 0; k < 8; k++) {
    var h = hillClimb(ctx, randomSeating(ctx, r), r, facesScore);
    if (!best || h.L > best.L) best = h;
  }
  return best.seats;
}

// ------------------------------------------------------------------ one run
function trickList(held) { return held.filter(function (id) { return R.TRICKS[id]; }); }
function proList(held) { return held.filter(function (id) { return R.GUESTS[id]; }); }

function playWedding(run, wi, held, models, r, opts) {
  var w = run.weddings[wi], tricks = trickList(held), pros = proList(held);
  var nMoves = R.TUNE.moves + (has(tricks, 'pencil') ? 1 : 0);
  var out = {};
  var ctxs = [0, 1, 2].map(function (c) { return Ctx(w, c, run, pros, tricks); });
  function record(name, seatsArr) {
    var res = seatsArr.map(function (s, c) { return full(ctxs[c], s); });
    var Ls = res.map(function (x) { return x.L; });
    out[name] = { L: Ls, T: Ls[0] + Ls[1] + Ls[2], seats: seatsArr, res: res };
  }
  if (has(models, 'random')) record('random', ctxs.map(function (c) { return randomSeating(c, r); }));
  if (has(models, 'faces')) record('faces', ctxs.map(function (c) { return facesSeating(c, r); }));
  if (has(models, 'greedy')) record('greedy', ctxs.map(function (c) { return greedySeating(c); }));
  if (has(models, 'climb')) {
    var st = climbStarter(ctxs[0], opts.climb, r).seats, arr = [st], unchanged = [st];
    var cur = st;
    for (var c = 1; c < 3; c++) {
      var placed = placeLate(ctxs[c], cur);
      cur = bestMoves(ctxs[c], placed, nMoves).seats;
      arr.push(cur);
      unchanged.push(placeLate(ctxs[c], unchanged[c - 1]));
    }
    record('climb', arr);
    out.climb.unchangedL = unchanged.map(function (s, c) { return evalL(ctxs[c], s); });
  }
  if (has(models, 'best')) {
    var seed = out.climb ? out.climb.seats : null;
    // best: free reseat each course; iterated local search (opts.best kicks) from the climb seating + a fresh climb
    record('best', ctxs.map(function (cx, c) {
      var b = climbStarter(cx, 3, r);
      if (seed) { var h = hillClimb(cx, seed[c], r); if (h.L > b.L) b = h; }
      return ils(cx, b.seats, opts.best, r).seats;
    }));
  }
  return out;
}

function pickBook(run, wi, held, unlocked, mode, r, opts) {
  var offers = R.offerBook(run, wi, held, unlocked);
  if (!offers.length) return null;
  if (mode === 'random') return offers[Math.floor(r() * offers.length)];
  var best = null, bestT = -1;
  offers.forEach(function (o) {
    var res = playWedding(run, wi + 1, held.concat([o]), ['climb'], r, { climb: opts.pickClimb });
    if (res.climb.T > bestT) { bestT = res.climb.T; best = o; }
  });
  return best;
}

function summarise(w, wres, run) {
  var o = {};
  Object.keys(wres).forEach(function (m) {
    var x = wres[m];
    o[m] = { L: x.L, T: x.T, trig: x.res.map(function (q) { return q.triggers; }), cap: x.res.some(function (q) { return q.capped; }),
      peace: x.res.map(function (q) { return q.stats.peace > 0; }) };
    if (x.unchangedL) o[m].unchangedL = x.unchangedL;
    if (m === 'best') {
      var contrib = {}, marg = {};   // contrib = laughs banked; marg = L minus L with a +0 dummy in that seat
      x.res.forEach(function (q, c) {
        x.seats[c].forEach(function (g, i) {
          var d = x.seats[c].slice(); d[i] = '_dummy';
          var de = run.edges.map(function (e) { return { a: e.a === g ? '_dummy' : e.a, b: e.b === g ? '_dummy' : e.b, type: e.type }; });
          var Ld = R.resolveCourse({ seats: d, tricks: x.tricks, edges: de, twist: w.courses[c].twist, quiet: true }).L;
          marg[g] = (marg[g] || 0) + (q.L - Ld);
        });
        q.stats.contrib.forEach(function (v, i) { var g = x.seats[c][i]; contrib[g] = (contrib[g] || 0) + v; });
      });
      o[m].marg = marg;
      o[m].contrib = contrib;
      o[m].climax = x.res.map(function (q) { return { L: q.L, peace: q.stats.peace > 0, fen: q.stats.fenwick > 0, mau: q.stats.maureenMul > 0 }; });
      // trouble cost: replace each T guest by a +0 dummy in the same seat
      var tc = {}, rr = R.mulberry32(run.seed + 5);
      x.seats.forEach(function (s, c) {
        s.forEach(function (g, i) {
          if (!R.GUESTS[g] || R.GUESTS[g].kind !== 'trouble') return;
          var d = s.slice(); d[i] = '_dummy';
          // the dummy keeps the guest's relationships and must be seated (ringed); only the trouble mechanic is removed
          var de = run.edges.map(function (e) { return { a: e.a === g ? '_dummy' : e.a, b: e.b === g ? '_dummy' : e.b, type: e.type }; });
          var ctxD = Ctx(w, c, run, proList(x.held), x.tricks);
          ctxD.edges = de;
          ctxD.pool = ctxD.pool.map(function (z) { return z === g ? '_dummy' : z; });
          ctxD.ringed = ctxD.ringed.map(function (z) { return z === g ? '_dummy' : z; });
          var a = x.res[c].L, same = evalL(ctxD, d), b = hillClimb(ctxD, d, rr).L;
          tc[g] = tc[g] || [0, 0, 0]; tc[g][0] += a; tc[g][1] += b; tc[g][2] += same;
        });
      });
      o[m].tcost = tc;
    }
  });
  return o;
}

function simSeed(seed, setName, opts) {
  var unlocked = setName === 'all' ? R.ALL_UNLOCKABLE : R.START_UNLOCKED;
  var run = R.newRun(seed, { unlocked: unlocked, firstRunDone: true });
  var out = { seed: seed, set: setName, rand: [], best3: [] };
  ['random', 'best3'].forEach(function (mode) {
    var r = R.mulberry32(seed * 7 + (mode === 'random' ? 1 : 2));
    var held = [];
    for (var wi = 0; wi < 4; wi++) {
      var models = mode === 'random' ? ['random', 'faces', 'greedy', 'climb', 'best'] : ['climb'];
      var wres = playWedding(run, wi, held, models, r, opts);
      Object.keys(wres).forEach(function (m) { wres[m].tricks = trickList(held); wres[m].held = held.slice(); });
      var s = summarise(run.weddings[wi], wres, run);
      s.target = run.weddings[wi].target; s.held = held.slice();
      out[mode === 'random' ? 'rand' : 'best3'].push(s);
      if (wi < 3) { var p = pickBook(run, wi, held, unlocked, mode === 'random' ? 'random' : 'best', r, opts); if (p) held.push(p); }
    }
  });
  return out;
}

// ------------------------------------------------------------------ authored W1 (criterion 1)
function authoredCheck() {
  var run = R.newRun(1, null), w = run.weddings[0], r = R.mulberry32(99);
  var ctxs = [0, 1, 2].map(function (c) { return Ctx(w, c, run, [], []); });
  // draft served three times; Derek dropped on the first chair (Kev to the Bar)
  var draft = w.draft.slice(), withD = draft.slice(); withD[0] = 'derek';
  var draftL = [evalL(ctxs[0], draft), evalL(ctxs[1], withD), evalL(ctxs[2], withD)];
  // worst/best draft variants: Derek in each chair
  var variants = [];
  for (var i = 0; i < 6; i++) { var s = draft.slice(); s[i] = 'derek'; variants.push(draftL[0] + evalL(ctxs[1], s) + evalL(ctxs[2], s)); }
  var faces = ctxs.map(function (c) { return facesSeating(c, r); });
  var facesL = faces.map(function (s, c) { return evalL(ctxs[c], s); });
  // faces with Moves: Starter by faces, then the faces-best 2 moves
  return { target: w.target, draftL: draftL, draftT: draftL[0] + draftL[1] + draftL[2], draftVariants: variants,
    facesL: facesL, facesT: facesL[0] + facesL[1] + facesL[2], faces: faces };
}

// ------------------------------------------------------------------ worker / main
if (!wt.isMainThread) {
  var d = wt.workerData, res = [];
  d.seeds.forEach(function (s) { d.sets.forEach(function (set) { res.push(simSeed(s, set, d.opts)); }); });
  wt.parentPort.postMessage(res);
  return;
}

function q(a, f) { if (!a.length) return NaN; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.min(b.length - 1, Math.floor(f * (b.length - 1) + 1e-9))]; }
function pct(x) { return (100 * x).toFixed(0) + '%'; }
function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n)); }
function pad(s, k) { s = String(s); while (s.length < k) s += ' '; return s; }

function main() {
  var t0 = Date.now();
  var seeds = []; for (var i = 0; i < CFG.seeds; i++) seeds.push(CFG.seed0 + i);
  var sets = CFG.set === 'both' ? ['all', 'start'] : [CFG.set];
  var opts = { best: CFG.best, climb: CFG.climb, pickClimb: 4 };
  var W = Math.max(1, CFG.workers), chunks = [];
  for (i = 0; i < W; i++) chunks.push([]);
  seeds.forEach(function (s, k) { chunks[k % W].push(s); });
  var pending = 0, all = [];
  chunks.forEach(function (ch) {
    if (!ch.length) return;
    pending++;
    var w = new wt.Worker(__filename, { workerData: { seeds: ch, sets: sets, opts: opts, tune: CFG.tune } });
    w.on('message', function (m) { all = all.concat(m); });
    w.on('error', function (e) { console.error(e); process.exit(2); });
    w.on('exit', function () { if (--pending === 0) report(all, sets, t0); });
  });
}

function report(all, sets, t0) {
  var lines = [], checks = [];
  function P(s) { lines.push(s); }
  function C(name, ok, detail) { checks.push({ name: name, ok: ok, detail: detail }); }
  var au = authoredCheck();
  P('Place Cards v2 balance  seeds=' + CFG.seeds + ' best restarts=' + CFG.best + ' climb restarts=' + CFG.climb + '  targets all=' + R.TUNE.targets.join('/') + ' start=' + R.TUNE.targetsStart.join('/') + ' tutorial=' + R.TUNE.tutorialTarget);
  P('Authored W1: draft ' + au.draftL.join('+') + '=' + au.draftT + ' (Derek in chair k: ' + au.draftVariants.join(',') + ')  faces ' + au.facesL.join('+') + '=' + au.facesT + '  target ' + au.target);
  C('1 authored W1', au.facesT >= au.target && au.draftT < au.target, 'faces ' + au.facesT + ' >= ' + au.target + ' > draft ' + au.draftT);

  sets.forEach(function (set) {
    var rs = all.filter(function (x) { return x.set === set; });
    P('');
    P('== unlocks: ' + set + ' (' + rs.length + ' seeds) ==   model: med/p90/best per course | total med  pass  best/target(med)');
    var models = ['random', 'faces', 'greedy', 'climb', 'best'];
    for (var wi = 0; wi < 4; wi++) {
      var tgt = rs[0].rand[wi].target;
      P('W' + (wi + 1) + ' target ' + tgt);
      models.forEach(function (m) {
        var Ls = [], Ts = [], pass = 0;
        rs.forEach(function (x) { var y = x.rand[wi][m]; Ls = Ls.concat(y.L); Ts.push(y.T); if (y.T >= tgt) pass++; });
        P('  ' + pad(m, 7) + pad(fmt(q(Ls, .5)) + '/' + fmt(q(Ls, .9)) + '/' + fmt(Math.max.apply(null, Ls)), 18) + '| ' + pad(fmt(q(Ts, .5)), 7) + pad(pct(pass / rs.length), 6) + (q(Ts, .5) / tgt).toFixed(2));
      });
      var Tb = rs.map(function (x) { return x.rand[wi].best.T; }), Tc = rs.map(function (x) { return x.rand[wi].climb.T; });
      P('  best totals p1/p10/med ' + fmt(q(Tb, .01)) + '/' + fmt(q(Tb, .1)) + '/' + fmt(q(Tb, .5)) + '   climb p40/p60 ' + fmt(q(Tc, .4)) + '/' + fmt(q(Tc, .6)) + ' p15/p35 ' + fmt(q(Tc, .15)) + '/' + fmt(q(Tc, .35)) + ' p5 ' + fmt(q(Tc, .05)));
      var Tb3 = rs.map(function (x) { return x.best3[wi].climb.T; });
      P('  climb (best picks) pass ' + pct(Tb3.filter(function (t) { return t >= tgt; }).length / rs.length) + '  med ' + fmt(q(Tb3, .5)));
      // per-wedding extras
      var top = {}, trig = [], peace = 0, courses = 0;
      rs.forEach(function (x) {
        var b = x.rand[wi].best, mx = null;
        Object.keys(b.contrib).forEach(function (g) { if (!mx || b.contrib[g] > b.contrib[mx]) mx = g; });
        top[mx] = (top[mx] || 0) + 1;
        trig = trig.concat(b.trig); b.peace.forEach(function (p) { courses++; if (p) peace++; });
      });
      var topG = Object.keys(top).sort(function (a, b) { return top[b] - top[a]; }).slice(0, 3).map(function (g) { return g + ' ' + pct(top[g] / rs.length); });
      var eng = {};
      rs.forEach(function (x) { var b = x.rand[wi].best.marg, mx = null; Object.keys(b).forEach(function (g) { if (!mx || b[g] > b[mx]) mx = g; }); eng[mx] = (eng[mx] || 0) + 1; });
      var engG = Object.keys(eng).sort(function (a, b) { return eng[b] - eng[a]; }).slice(0, 3).map(function (g) { return g + ' ' + pct(eng[g] / rs.length); });
      P('  top contributor: ' + topG.join(', ') + '   top engine (marginal): ' + engG.join(', '));
      P('  ' + '' + '   trig p99 ' + q(trig, .99) + '   peace ' + pct(peace / courses));
    }

    // ---- acceptance
    var tag = ' [' + set + ']';
    var climbTarget = [0.95, 0.85, 0.65, 0.40];
    var cr = [];
    var okc = true;
    for (wi = 0; wi < 4; wi++) {
      var p = rs.filter(function (x) { return x.rand[wi].climb.T >= x.rand[wi].target; }).length / rs.length;
      cr.push(pct(p)); if (p < climbTarget[wi]) okc = false;
    }
    var p4b = rs.filter(function (x) { return x.best3[3].climb.T >= x.best3[3].target; }).length / rs.length;
    if (p4b < 0.6) okc = false;
    C('2 climb pass' + tag, okc, cr.join(' / ') + ', W4 best picks ' + pct(p4b) + ' (need 95/85/65/40, 60)');

    var ranges = [[1.5, 5], [1.5, 5], [2, 8], [2.5, 12]], rr = [], okr = true, maxT = 0;
    for (wi = 0; wi < 4; wi++) {
      var ratio = q(rs.map(function (x) { return x.rand[wi].best.T / x.rand[wi].target; }), .5);
      rr.push(ratio.toFixed(2)); if (ratio < ranges[wi][0] || ratio > ranges[wi][1]) okr = false;
      rs.forEach(function (x) { maxT = Math.max(maxT, x.rand[wi].best.T, x.best3[wi].climb.T); });
    }
    C('3 best/target' + tag, okr && maxT <= 1e6, rr.join(' / ') + ' (need [1.5,5]x2,[2,8],[2.5,12]); max total ' + fmt(maxT));

    var w4 = []; rs.forEach(function (x) { w4 = w4.concat(x.rand[3].best.climax); });
    w4.sort(function (a, b) { return b.L - a.L; });
    var dec = w4.slice(0, Math.max(1, Math.ceil(w4.length / 10)));
    var cl = dec.filter(function (z) { return z.peace || z.fen || z.mau; }).length / dec.length;
    var w2peace = rs.some(function (x) { return x.rand[1].best.peace.some(Boolean) || x.rand[1].climb.peace.some(Boolean); });
    if (set === 'all') C('4 climax' + tag, cl >= 0.7 && !w2peace, 'W4 top decile with Peace/Fenwick/Maureen-x ' + pct(cl) + '; W2 peace seen: ' + w2peace);
    else C('4 climax' + tag, !w2peace, 'W4 top decile ' + pct(cl) + ' (info: start set); W2 peace seen: ' + w2peace);

    var loss = [];
    rs.forEach(function (x) { x.rand.forEach(function (w) { var c = w.climb; for (var k = 1; k < 3; k++) if (c.L[k] > 0) loss.push(1 - c.unchangedL[k] / c.L[k]); }); });
    C('5 twists bite' + tag, q(loss, .5) >= 0.25, 'median loss re-serving Starter seating ' + pct(q(loss, .5)));

    var tc = {}, tcs = {};
    rs.forEach(function (x) { x.rand.forEach(function (w) { var t = w.best.tcost; Object.keys(t).forEach(function (g) { if (t[g][1] > 0) { (tc[g] = tc[g] || []).push(1 - t[g][0] / t[g][1]); (tcs[g] = tcs[g] || []).push(1 - t[g][0] / t[g][2]); } }); }); });
    // pooled median over every seated troublemaker in 10-50%; each guest's own median in 5-70%
    var okt = true, td = [], pool = [];
    Object.keys(tc).forEach(function (g) {
      var m = q(tc[g], .5); pool = pool.concat(tc[g]);
      td.push(g + ' ' + pct(m) + ' (same-seat ' + pct(q(tcs[g], .5)) + ')');
      if (m < 0.05 || m > 0.70) okt = false;
    });
    var pm = q(pool, .5); if (!(pm >= 0.10 && pm <= 0.50)) okt = false;
    C('6 trouble cost' + tag, okt, 'pooled ' + pct(pm) + '; ' + td.join('; '));

    var top = {};
    rs.forEach(function (x) {
      var c = {}; x.rand.forEach(function (w) { Object.keys(w.best.contrib).forEach(function (g) { c[g] = (c[g] || 0) + w.best.contrib[g]; }); });
      var mx = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0]; top[mx] = (top[mx] || 0) + 1;
    });
    var tg = Object.keys(top).sort(function (a, b) { return top[b] - top[a]; });
    // gated on the full address book; the 12-guest start pool is reported for information
    C('7 variety' + tag + (set === 'all' ? '' : ' (info)'), set !== 'all' || top[tg[0]] / rs.length <= 0.35, 'top contributor ' + tg.slice(0, 3).map(function (g) { return g + ' ' + pct(top[g] / rs.length); }).join(', '));

    var w8 = [], ok8 = true;
    for (wi = 0; wi < 4; wi++) {
      var f = rs.filter(function (x) { return x.rand[wi].best.T >= 1.2 * x.rand[wi].target; }).length / rs.length;
      w8.push(pct(f)); if (f < 0.99) ok8 = false;
    }
    C('8 winnable' + tag, ok8, w8.join(' / '));
    var caps = rs.filter(function (x) { return x.rand.concat(x.best3).some(function (w) { return Object.keys(w).some(function (m) { return w[m] && w[m].cap; }); }); }).length;
    C('9 no cap' + tag, caps === 0, caps + ' seeds hit the cap');
  });
  P('');
  checks.forEach(function (c) { P((c.ok ? 'PASS ' : 'FAIL ') + pad(c.name, 22) + c.detail); });
  P('time ' + ((Date.now() - t0) / 1000).toFixed(0) + 's');
  console.log(lines.join('\n'));
  process.exitCode = checks.every(function (c) { return c.ok; }) ? 0 : 1;
}

if (require.main === module) main();
else module.exports = { ils: ils, simSeed: simSeed, playWedding: playWedding, climbStarter: climbStarter, hillClimb: hillClimb, Ctx: Ctx, evalL: evalL, randomSeating: randomSeating, CFG: CFG };
