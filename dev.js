/* Place Cards: dev.js — canned states for screenshots and the "every trick visibly fires" check (bible E4).
 *
 * Loaded by index.html only when the URL has ?dev. Never loaded in normal play.
 *   ?dev=tricks   tricks + hires (Open Bar, Speeches First, Lazy Susan, Spare Pencil, Gossip, Fenwick, Maureen, Sue, Bisset)
 *   ?dev=twists   menu twists (late, reverse, speeches, dancing, phones) + troublemaker footprints
 *   ?dev=edges    relationships (exes, Peace, sweethearts together/apart, rivals across/adjacent, discovered labels)
 *   ?dev=guests   one scene per guest with a special rule
 *   ?dev          all of the above
 * Extra params: &scene=N|id (load that scene), &serve (tap the glass after loading), &clean (hide the panel),
 *               &fresh (PCProfile.reset() first), &seed=N.
 * Keys: [ and ] prev/next scene, Enter serve, H hide/show panel.
 * window.__DEV = {mode, scenes, results, load(i|id), serve(), next(), prev(), check()} for screenshot scripts.
 *
 * Self-check: every scene is first run through PCRules.resolveCourse / canServe (pure) and its expected
 * event asserted, so a missing event shows red in the panel and in console.table before anyone looks.
 * Driving the game uses window.__PC: __PC.devState(state) if game.js provides it, else a best-effort
 * fallback that writes __PC.S directly. This file only reads game.js's hooks; it never patches game.js.
 */
(function () {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var MODE = (qs.get('dev') || 'all').toLowerCase();
  var log = function () { try { console.log.apply(console, ['[dev]'].concat([].slice.call(arguments))); } catch (e) { /* */ } };

  /* ---------------------------------------------------------------- */
  /* Scene helpers                                                      */
  /* ---------------------------------------------------------------- */

  // neutral fillers: plain + guests, no follow-ups, no relationships unless a scene adds one
  var FILL = ['gaz', 'steve', 'alfie', 'len', 'nan', 'graham', 'tina', 'carol', 'jess', 'clive'];

  function fill(n, fixed) {
    // fixed: {chair: id}. Remaining chairs get fillers not already used.
    var seats = new Array(n).fill(null), used = {};
    Object.keys(fixed || {}).forEach(function (k) { seats[+k] = fixed[k]; used[fixed[k]] = 1; });
    var f = FILL.filter(function (g) { return !used[g]; }), j = 0;
    for (var i = 0; i < n; i++) if (!seats[i]) seats[i] = f[j++];
    return seats;
  }
  function ev(type, pred) {
    return function (events) {
      return events.some(function (e) { return e && e.type === type && (!pred || pred(e)); });
    };
  }
  function all() {
    var ps = [].slice.call(arguments);
    return function (events, sc) { return ps.every(function (p) { return p(events, sc); }); };
  }
  function none(type, pred) { var f = ev(type, pred); return function (events) { return !f(events); }; }
  var COURSE_OF = { late: 1, reverse: 2, speeches: 1, dancing: 1, phones: 2 };
  function twist(id, extra) {
    var t = { id: id, text: '' };
    var R = window.PCRules;
    try { if (R && R.TWISTS && R.TWISTS[id]) t.text = R.TWISTS[id].text || ''; } catch (e) { /* */ }
    Object.keys(extra || {}).forEach(function (k) { t[k] = extra[k]; });
    return t;
  }

  /* Each scene: {id, group, label, n, seats, bar?, tricks?, pros?, edges?, twist?, course?, ringed?,
                  phase?, movesMax?, discovered?, expect(events, scene) | ui:'what to look for'} */
  var SCENES = [];
  function S(o) { o.n = o.n || (o.seats ? o.seats.length : 8); SCENES.push(o); }

  // ---- tricks
  S({ id: 'openbar', group: 'tricks', label: 'Open Bar: "+3 +2", the +2 underlined',
    seats: fill(8), tricks: ['openbar'],
    expect: ev('effect', function (e) { return (e.bonus || []).some(function (b) { return b.src === 'openbar'; }); }) });
  S({ id: 'speeches1', group: 'tricks', label: 'Speeches First: bubble born at 5',
    seats: fill(8), tricks: ['speeches1'],
    expect: all(ev('trick', function (e) { return e.id === 'speeches1'; }), ev('start', function (e) { return e.v === 5; })) });
  S({ id: 'lazysusan', group: 'tricks', label: 'Lazy Susan: turntable round the glass, head goes again',
    seats: fill(8), tricks: ['lazysusan'],
    expect: all(ev('trick', function (e) { return e.id === 'lazysusan'; }), ev('go', function (e) { return e.how === 'susan'; })) });
  S({ id: 'pencil', group: 'tricks', label: 'Spare Pencil: third Moves tick in red (between courses)',
    seats: fill(8), tricks: ['pencil'], phase: 'between', course: 1, movesMax: 3,
    ui: 'three Moves ticks, the third red' });
  S({ id: 'gossip', group: 'tricks', label: 'Gossip: edges written in at intro with a pen sound',
    seats: fill(8, { 1: 'graham', 3: 'linda', 5: 'kev', 6: 'brenda' }), tricks: ['gossip'], phase: 'intro',
    edges: [{ a: 'graham', b: 'linda', type: 'exes', fixed: true }, { a: 'kev', b: 'brenda', type: 'rivals', fixed: false }],
    discovered: 'all', ui: 'red labels under Graham/Linda and Kev/Brenda from the intro' });
  // ---- hires
  S({ id: 'fenwick', group: 'tricks', label: 'Fenwick: gavel, "from the top", ledger "ii"',
    seats: fill(8, { 3: 'fenwick' }),
    expect: all(ev('again'), ev('lap', function (e) { return e.by === 'fenwick'; })) });
  S({ id: 'maureen', group: 'tricks', label: 'Maureen copies Jess (x3) from the chair before',
    seats: fill(8, { 0: 'gaz', 1: 'steve', 2: 'clive', 3: 'jess', 4: 'maureen' }),
    expect: ev('effect', function (e) { return e.guest === 'maureen' && !!e.copied; }) });
  S({ id: 'sue', group: 'tricks', label: 'Big Sue: +2 per laugh so far',
    seats: fill(8, { 6: 'sue' }),
    expect: ev('effect', function (e) { return e.guest === 'sue' && e.vAfter > e.vBefore + 2; }) });
  S({ id: 'bisset', group: 'tricks', label: 'Bisset: Derek (ringed) may wait at the Bar',
    seats: fill(8, { 2: 'bisset' }), bar: ['derek'], ringed: ['derek'],
    expect: function (events, sc) {
      var R = window.PCRules; if (!R || !R.canServe) return false;
      var guests = sc.seats.concat(sc.bar);
      var withB = R.canServe({ seats: sc.seats, guests: guests, ringed: sc.ringed, twist: null });
      var noB = R.canServe({ seats: sc.seats.map(function (g) { return g === 'bisset' ? 'steve' : g; }), guests: guests, ringed: sc.ringed, twist: null });
      return !!(withB && withB.ok) && !!(noB && !noB.ok);
    } });

  // ---- twists
  S({ id: 'late', group: 'twists', label: 'Late: Derek drops in from the top, ringed, "late"',
    seats: fill(8), bar: ['derek'], ringed: ['derek'], course: 1, phase: 'between', twist: twist('late', { guest: 'derek' }),
    expect: function (events, sc) {
      var R = window.PCRules; if (!R || !R.canServe) return false;
      var r = R.canServe({ seats: sc.seats, guests: sc.seats.concat(sc.bar), ringed: sc.ringed, twist: sc.twist });
      return !!r && !r.ok && (r.unseatedRinged || []).indexOf('derek') >= 0;
    } });
  S({ id: 'reverse', group: 'twists', label: 'Reverse: red arrow anticlockwise round the rim',
    seats: fill(8), course: 2, twist: twist('reverse'),
    expect: ev('start', function (e) { return e.d === -1; }) });
  S({ id: 'speeches', group: 'twists', label: 'Speeches: bow scribbled out at 0, redrawn at n/2',
    seats: fill(8), course: 1, twist: twist('speeches'),
    expect: ev('start', function (e) { return e.h === 4; }) });
  S({ id: 'dancing', group: 'twists', label: 'Dancing: chairs 2 and 6 crossed through, guests in pencil grey',
    seats: fill(8), course: 1, twist: twist('dancing', { chairs: [2, 6] }),
    expect: ev('skip', function (e) { return e.why === 'dancing' && (e.chair === 2 || e.chair === 6); }) });
  S({ id: 'phones', group: 'twists', label: 'Phones out: across-diameter dashed and crossed',
    seats: fill(8, { 1: 'kev' }), course: 2, twist: twist('phones'),
    expect: all(none('go', function (e) { return e.how === 'across'; }), ev('skip', function (e) { return e.why === 'phones'; })) });
  // ---- footprints (trouble that hurts by geometry)
  S({ id: 'ron', group: 'twists', label: 'Ron: arrow to the next chair, "asleep"',
    seats: fill(8, { 2: 'ron' }),
    expect: ev('footprint', function (e) { return e.src === 'ron' && e.chair === 3 && e.kind === 'muted'; }) });
  S({ id: 'neil', group: 'twists', label: 'Neil: dashed line across, "posing"',
    seats: fill(8, { 1: 'neil' }),
    expect: ev('footprint', function (e) { return e.src === 'neil' && e.chair === 5 && e.kind === 'muted'; }) });
  S({ id: 'val', group: 'twists', label: 'Val: ticks either side, "tut"; neighbours bank 0',
    seats: fill(8, { 3: 'val' }),
    expect: all(ev('footprint', function (e) { return e.src === 'val' && e.kind === 'hushed'; }), ev('bank', function (e) { return e.hushed; })) });
  S({ id: 'bridges', group: 'twists', label: 'Mrs Bridges: Val\'s hatch drawn then struck out',
    seats: fill(8, { 3: 'val', 4: 'bridges' }),
    expect: ev('footprint', function (e) { return e.src === 'val' && e.cancelled; }) });
  S({ id: 'derek', group: 'twists', label: 'Derek in the middle: halves it',
    seats: fill(8, { 4: 'derek' }),
    expect: ev('effect', function (e) { return e.guest === 'derek' && e.op === 'half'; }) });

  // ---- relationships
  var EX = [{ a: 'graham', b: 'linda', type: 'exes', fixed: true }];
  S({ id: 'exes', group: 'edges', label: 'Exes within two: zero, glare, red line "exes"',
    seats: fill(8, { 1: 'graham', 3: 'linda' }), edges: EX,
    expect: ev('edge', function (e) { return e.kind === 'exes' && e.result === 'zero'; }) });
  S({ id: 'peace', group: 'edges', label: 'Rev. Pauline between exes: Peace x10, gold ring',
    seats: fill(8, { 1: 'graham', 2: 'pauline', 3: 'linda' }), edges: EX,
    expect: ev('effect', function (e) { return e.guest === 'pauline' && e.op === 'peace'; }) });
  S({ id: 'sweet', group: 'edges', label: 'Sweethearts side by side: both bank twice',
    seats: fill(8, { 1: 'steve', 2: 'alfie' }), edges: [{ a: 'steve', b: 'alfie', type: 'sweethearts', fixed: false }],
    expect: ev('edge', function (e) { return e.kind === 'sweethearts' && e.result === 'double'; }) });
  S({ id: 'sulk', group: 'edges', label: 'Sweethearts apart: both sulk (new face)',
    seats: fill(8, { 1: 'steve', 5: 'alfie' }), edges: [{ a: 'steve', b: 'alfie', type: 'sweethearts', fixed: false }],
    expect: ev('edge', function (e) { return e.kind === 'sweethearts' && e.result === 'sulk'; }) });
  S({ id: 'rivals5', group: 'edges', label: 'Rivals opposite: showing off, +5 each',
    seats: fill(8, { 1: 'steve', 5: 'alfie' }), edges: [{ a: 'steve', b: 'alfie', type: 'rivals', fixed: false }],
    expect: ev('edge', function (e) { return e.kind === 'rivals' && e.result === 'plus5'; }) });
  S({ id: 'rivalshalf', group: 'edges', label: 'Rivals adjacent: words, each halves',
    seats: fill(8, { 1: 'steve', 2: 'alfie' }), edges: [{ a: 'steve', b: 'alfie', type: 'rivals', fixed: false }],
    expect: ev('edge', function (e) { return e.kind === 'rivals' && e.result === 'half'; }) });
  S({ id: 'labels', group: 'edges', label: 'Discovered: red labels under names ("Linda\'s ex", "sweet on Alfie")',
    seats: fill(8, { 0: 'graham', 4: 'linda', 1: 'steve', 2: 'alfie' }),
    edges: EX.concat([{ a: 'steve', b: 'alfie', type: 'sweethearts', fixed: false }]), discovered: 'all',
    ui: 'labels under Graham, Linda, Steve, Alfie' });

  // ---- guests with special rules
  S({ id: 'g-gaz', group: 'guests', label: 'Gaz at the Head: +6, grin', seats: fill(8),
    expect: ev('effect', function (e) { return e.guest === 'gaz' && e.vAfter - e.vBefore >= 6; }) });
  S({ id: 'g-nan', group: 'guests', label: 'Nan banks twice; Alfie by Nan +6', seats: fill(8, { 2: 'nan', 3: 'alfie' }),
    expect: ev('bank', function (e) { return e.times >= 2; }) });
  S({ id: 'g-clive', group: 'guests', label: 'Clive x2 after an add', seats: fill(8, { 1: 'steve', 2: 'clive' }),
    expect: ev('effect', function (e) { return e.guest === 'clive' && e.op === 'mul'; }) });
  S({ id: 'g-jess', group: 'guests', label: 'Jess x3 at 20+', seats: fill(8, { 0: 'gaz', 1: 'steve', 2: 'clive', 3: 'jess' }),
    expect: ev('effect', function (e) { return e.guest === 'jess' && e.op === 'mul'; }) });
  S({ id: 'g-brenda', group: 'guests', label: 'Brenda whispers back', seats: fill(8, { 3: 'brenda' }),
    expect: ev('go', function (e) { return e.how === 'whisper'; }) });
  S({ id: 'g-kev', group: 'guests', label: 'Kev shouts across', seats: fill(8, { 1: 'kev' }),
    expect: ev('go', function (e) { return e.how === 'across'; }) });
  S({ id: 'g-len', group: 'guests', label: 'Len: +1 per seat from the Head', seats: fill(8, { 6: 'len' }),
    expect: ev('effect', function (e) { return e.guest === 'len' && e.vAfter - e.vBefore >= 6; }) });
  S({ id: 'g-tina', group: 'guests', label: 'Tina last: x2', seats: fill(8, { 7: 'tina' }),
    expect: ev('effect', function (e) { return e.guest === 'tina' && e.op === 'mul'; }) });
  S({ id: 'g-carol', group: 'guests', label: 'Carol after a zero: x3',
    seats: fill(8, { 1: 'graham', 2: 'linda', 5: 'carol' }), edges: EX,
    expect: ev('effect', function (e) { return e.guest === 'carol' && e.op === 'mul'; }) });
  S({ id: 'g-mags', group: 'guests', label: 'Mags: the next one adds double',
    seats: fill(8, { 2: 'mags', 3: 'steve' }),
    expect: ev('effect', function (e) { return (e.bonus || []).some(function (b) { return b.src === 'mags'; }); }) });

  var GROUPS = { tricks: 1, twists: 1, edges: 1, guests: 1 };
  var scenes = SCENES.filter(function (s) { return !GROUPS[MODE] || s.group === MODE; });

  /* ---------------------------------------------------------------- */
  /* Pure self-check against rules.js                                   */
  /* ---------------------------------------------------------------- */

  var results = {};
  function check() {
    var R = window.PCRules;
    scenes.forEach(function (sc) {
      var r = { id: sc.id, group: sc.group, status: 'ui', events: 0, note: sc.ui || '' };
      if (sc.expect) {
        try {
          var res = R.resolveCourse({ seats: sc.seats.slice(), tricks: sc.tricks || [], edges: sc.edges || [], twist: sc.twist || null });
          var events = (res && res.events) || [];
          r.events = events.length;
          r.L = res && res.L;
          r.status = sc.expect(events, sc) ? 'ok' : 'MISSING';
          if (events.some(function (e) { return e.type === 'cap'; })) { r.status = 'CAP'; }
        } catch (e) { r.status = 'error'; r.note = String(e && e.message || e); }
      }
      results[sc.id] = r;
    });
    try { console.table(scenes.map(function (s) { return results[s.id]; })); } catch (e) { log(results); }
    render();
    return results;
  }

  /* ---------------------------------------------------------------- */
  /* Driving the game                                                   */
  /* ---------------------------------------------------------------- */

  var cur = -1;
  var missingHooks = {};

  function weddingFor(sc) {
    var courses = ['Starter', 'Main', 'Pudding'].map(function (name) { return { name: name, twist: null }; });
    var c = sc.course != null ? sc.course : (sc.twist ? COURSE_OF[sc.twist.id] || 1 : 0);
    if (sc.twist) courses[c].twist = sc.twist;
    var guests = sc.seats.concat(sc.bar || []).filter(Boolean);
    return {
      idx: sc.twist && sc.twist.id === 'dancing' ? 1 : 2, couple: 'Dev & Test', venue: 'dev.js: ' + sc.id,
      intro: sc.label, chairs: sc.n, guests: guests, ringed: (sc.ringed || []).slice(), target: 999999,
      draft: null, courses: courses, dev: true
    };
  }

  function stateFor(sc) {
    var w = weddingFor(sc);
    var c = sc.course != null ? sc.course : (sc.twist ? COURSE_OF[sc.twist.id] || 1 : 0);
    var edges = (sc.edges || []).map(function (e) {
      var o = {}; Object.keys(e).forEach(function (k) { o[k] = e[k]; });
      if (sc.discovered === 'all') o.discovered = true;
      return o;
    });
    var R = window.PCRules || {}, G = R.GUESTS || {};
    var pros = w.guests.filter(function (g) { return G[g] && G[g].kind === 'pro'; });
    return {
      scene: sc.id, seed: +(qs.get('seed') || 4242), wedding: w, course: c,
      seats: sc.seats.slice(), bar: (sc.bar || []).slice(), tricks: (sc.tricks || []).slice(), pros: pros,
      edges: edges, discovered: sc.discovered === 'all' ? edges.map(function (e) { return R.edgeKey ? R.edgeKey(e) : [e.a, e.b].sort().join('+'); }) : [],
      phase: sc.phase || 'seat', movesMax: sc.movesMax || ((sc.tricks || []).indexOf('pencil') >= 0 ? 3 : 2)
    };
  }

  function need(name) { if (!missingHooks[name]) { missingHooks[name] = 1; log('missing __PC hook:', name); } }

  function load(i) {
    if (typeof i === 'string') i = scenes.findIndex(function (s) { return s.id === i; });
    if (!(i >= 0 && i < scenes.length)) return false;
    cur = i;
    var sc = scenes[i], st = stateFor(sc), PC = window.__PC;
    try {
      if (PC && typeof PC.devState === 'function') {
        PC.devState(st);
      } else if (PC && PC.S) {
        need('devState');
        fallbackApply(PC, st);
      } else { need('__PC'); }
    } catch (e) { log('load failed', sc.id, e); }
    try { history.replaceState(null, '', setParam('scene', sc.id)); } catch (e) { /* */ }
    render();
    return true;
  }

  // Best effort when game.js has no devState: poke the state object the way startWedding would.
  function fallbackApply(PC, st) {
    var S = PC.S;
    if (typeof PC.startRun === 'function') { try { PC.startRun(st.seed); } catch (e) { log('startRun', e); } }
    if (S.run) { S.run.edges = st.edges; } else { S.run = { seed: st.seed, weddings: [st.wedding], edges: st.edges }; }
    S.edges = st.edges;
    if ('discovered' in S) {
      if (S.discovered instanceof Set) { S.discovered = new Set(st.discovered); } else { S.discovered = st.discovered.slice(); }
    } else { S.discovered = st.discovered.slice(); }
    S.wedding = st.wedding; S.course = st.course; S.ledger = [null, null, null];
    S.seats = st.seats; S.bar = st.bar; S.tricks = st.tricks; S.pros = st.pros;
    S.movesMax = st.movesMax; S.moves = st.movesMax; S.total = 0; S.tally = 0; S.tallyShown = 0;
    S.served = false; S.book = null; S.end = null; S.notes = [];
    S.phase = st.phase === 'intro' ? 'intro' : st.phase;
    if (st.phase === 'intro') S.intro = performance.now();
  }

  function serve() {
    var PC = window.__PC;
    if (!PC) { need('__PC'); return; }
    var f = PC.serve || PC.tryServe;
    if (typeof f === 'function') { try { f(); } catch (e) { log('serve failed', e); } }
    else need('serve');
  }

  function setParam(k, v) {
    var p = new URLSearchParams(location.search); p.set(k, v);
    return location.pathname + '?' + p.toString().replace(/=(?=&|$)/g, '');
  }

  /* ---------------------------------------------------------------- */
  /* Panel                                                              */
  /* ---------------------------------------------------------------- */

  var panel = null, hidden = qs.has('clean');
  function render() {
    if (!document.body) return;
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'pc-dev';
      panel.style.cssText = 'position:fixed;top:8px;right:8px;z-index:9;max-height:92vh;overflow:auto;width:300px;' +
        'background:rgba(242,235,221,.94);color:#1F2A44;font:12px/1.35 system-ui,sans-serif;border:1px solid #8C8A84;' +
        'border-radius:4px;padding:6px 8px;box-shadow:0 2px 8px rgba(0,0,0,.3)';
      panel.addEventListener('click', function (e) {
        var b = e.target.closest('[data-i]');
        if (b) { load(+b.dataset.i); if (e.shiftKey || b.dataset.serve) serve(); }
        if (e.target.dataset.act === 'serve') serve();
        if (e.target.dataset.act === 'check') check();
      });
      document.body.appendChild(panel);
    }
    panel.style.display = hidden ? 'none' : 'block';
    var col = { ok: '#2f7d32', MISSING: '#C2412D', error: '#C2412D', CAP: '#C2412D', ui: '#8C8A84' };
    var h = '<b>dev=' + MODE + '</b> &nbsp;<button data-act="serve">serve (Enter)</button> <button data-act="check">re-check</button>' +
      '<div style="color:#8C8A84">[ ] prev/next · shift-click loads+serves · H hides</div>';
    var grp = '';
    scenes.forEach(function (s, i) {
      var r = results[s.id] || { status: '?' };
      if (s.group !== grp) { grp = s.group; h += '<div style="margin-top:5px;font-weight:600">' + grp + '</div>'; }
      h += '<div data-i="' + i + '" style="cursor:pointer;padding:1px 3px;' + (i === cur ? 'background:#e6dcc6;' : '') + '">' +
        '<span style="display:inline-block;width:56px;color:' + (col[r.status] || '#1F2A44') + '">' + r.status + '</span>' +
        s.id + ' <span style="color:#8C8A84">' + esc(s.label) + '</span></div>';
    });
    var miss = Object.keys(missingHooks);
    if (miss.length) h += '<div style="margin-top:6px;color:#C2412D">game.js hooks missing: ' + miss.join(', ') + '</div>';
    panel.innerHTML = h;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  window.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === ']') load(Math.min(scenes.length - 1, cur + 1));
    else if (e.key === '[') load(Math.max(0, cur - 1));
    else if (e.key === 'Enter') serve();
    else if (e.key === 'h' || e.key === 'H') { hidden = !hidden; render(); }
  });

  window.__DEV = {
    mode: MODE, scenes: scenes, results: results, check: check, load: load, serve: serve,
    next: function () { return load(Math.min(scenes.length - 1, cur + 1)); },
    prev: function () { return load(Math.max(0, cur - 1)); },
    state: function (i) { return stateFor(scenes[i == null ? cur : i]); },
    missingHooks: missingHooks, ready: false
  };

  /* ---------------------------------------------------------------- */
  /* Boot: wait for rules.js + game.js hooks                            */
  /* ---------------------------------------------------------------- */

  var tries = 0;
  (function boot() {
    var R = window.PCRules, PC = window.__PC;
    if (!(R && typeof R.resolveCourse === 'function' && PC) && tries++ < 100) { setTimeout(boot, 100); return; }
    if (qs.has('fresh') && window.PCProfile) { try { window.PCProfile.reset(); } catch (e) { /* */ } }
    if (!R || typeof R.resolveCourse !== 'function') need('PCRules.resolveCourse');
    if (!PC) need('__PC');
    try { check(); } catch (e) { log('check failed', e); }
    var want = qs.get('scene');
    if (want != null && want !== '') load(/^\d+$/.test(want) ? +want : want);
    if (qs.has('serve') && cur >= 0) setTimeout(serve, 400);
    window.__DEV.ready = true;
    render();
  })();
})();
