/* Place Cards v2: pure rules engine. No DOM, no canvas, no audio.
 * Defines window.PCRules (and module.exports for node).
 * Spec: bible v2, sections B (rules), C (balance; tune only via TUNE), F2/F3 (API, events).
 */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------ tunables
  var TUNE = {
    targets: [120, 190, 290, 750],   // rolled W1..W4 targets with the whole address book unlocked
    targetsStart: [160, 235, 620, 2000], // ...and with only the start set (a new player); in between: geometric blend
    tutorialTarget: 200,             // authored first-run W1 (C1: faces passes, draft fails)
    peace: 6,                        // Rev. Pauline's ×
    jess: 20,                        // Jess threshold
    jessMul: 3,
    rival: 5,                        // rivals opposite: +5
    sue: 2,                          // Big Sue per laugh
    len: 1,                          // Grandad Len per seat
    steve: 4,
    openbar: 2,
    footprintsSkipTrouble: true,
    mutedBanks: false,
    start: 1,                        // every telling starts here
    speechesStart: 5,
    maxLaps: 3,
    cap: 60,                         // trigger cap (bug guard)
    spares: [1, 1, 1, 2],            // spare good guests per wedding (beyond chairs)
    chairs: [6, 8, 8, 10],
    trouble: [1, 2, 2, 3],
    edges: [0, 1, 2, 3],
    xcap: [2, 2, 3, 3],
    xmin: [1, 1, 2, 2],
    exesNeedPauline: true,
    bridgesBothSides: false,
    ringedGood: [0, 0, 1, 1],
    moves: 2
  };

  // ------------------------------------------------------------------ guests
  function G(id, name, role, look, kind, mul, minWedding, text) {
    return { id: id, name: name, role: role, look: look, kind: kind, mul: !!mul, minWedding: minWedding, text: text };
  }
  var GUESTS = {
    gaz:     G('gaz', 'Gaz', 'best man', 'quiff', 'good', 0, 1, "+3. At the head of the table, +6. He's been practising."),
    nan:     G('nan', 'Nan', '', 'perm', 'good', 0, 1, "Didn't catch a word. Laughs twice anyway."),
    clive:   G('clive', 'Uncle Clive', '', 'bald', 'good', 1, 1, 'Says it again, louder. ×2, if the last guest added to it.'),
    alfie:   G('alfie', 'Little Alfie', 'page boy', 'bowtie', 'good', 0, 1, "+2. Next to Nan, +6. She thinks he's hilarious."),
    brenda:  G('brenda', 'Aunt Brenda', '', 'hat', 'good', 0, 1, 'Whispers it back. The guest before her goes again. Once a lap.'),
    kev:     G('kev', 'Cousin Kev', '', 'spiky', 'good', 0, 1, "Shouts it across the table. Whoever's opposite goes too."),
    jess:    G('jess', 'Jess', 'bridesmaid', 'bun', 'good', 1, 1, "+1. If it's 20 or more, she's in pieces. ×3."),
    graham:  G('graham', 'Graham', '', 'glasses', 'good', 0, 2, '+2. Still not over Linda.'),
    linda:   G('linda', 'Linda', '', 'bob', 'good', 0, 2, '+2. Still not over Graham.'),
    pauline: G('pauline', 'Rev. Pauline', '', 'collar', 'good', 1, 3, '+1. Sat between two exes: peace. ×' + TUNE.peace + '.'),
    steve:   G('steve', 'Steve', 'plus-one', 'lanyard', 'good', 0, 1, "Nobody's sure who he came with. +4."),
    len:     G('len', 'Grandad Len', '', 'flatcap', 'good', 0, 1, '+1 for every seat between him and the Head. Took the long way round.'),
    tina:    G('tina', 'Tina', "bride's sister", 'ponytail', 'good', 1, 1, '+3. Last to hear it: ×2.'),
    carol:   G('carol', 'Carol', 'mother of the bride', 'crop', 'good', 1, 1, "+3. If the story's hit 0 this course, ×3. She's seen worse."),
    mags:    G('mags', 'Auntie Mags', '', 'wine', 'good', 0, 1, 'Tops everyone up. Whoever goes next adds double.'),
    bridges: G('bridges', 'Mrs Bridges', "bride's old teacher", 'specs', 'good', 0, 1, '+2. The troublemaker after her behaves himself.'),
    derek:   G('derek', 'Derek', "groom's boss", 'parting', 'trouble', 0, 1, 'Talks about his boat. Halves it.'),
    val:     G('val', 'Auntie Val', '', 'beehive', 'trouble', 0, 1, 'Tuts at everything. Both her neighbours laugh for nothing.'),
    ron:     G('ron', 'Great-Uncle Ron', '', 'tufts', 'trouble', 0, 1, "Nods off. Whoever's after him doesn't hear it."),
    neil:    G('neil', 'Neil', 'photographer', 'camera', 'trouble', 0, 1, "Wanders off for photos. Whoever's opposite is busy posing."),
    fenwick: G('fenwick', 'Mr Fenwick', 'toastmaster', 'tophat', 'pro', 0, 3, 'Calls for order. Once a course, it goes round again from the top.'),
    maureen: G('maureen', 'Maureen', 'professional aunt', 'headscarf', 'pro', 0, 3, "Copies whoever's before her. Nobody's sure whose side she's on."),
    sue:     G('sue', 'Big Sue', 'karaoke', 'mic', 'pro', 0, 2, '+2 for every laugh so far this course.'),
    bisset:  G('bisset', 'Mr Bisset', 'doorman', 'earpiece', 'pro', 0, 2, '+2. While he\'s seated, one ringed guest may wait at the Bar.')
  };
  var GUEST_IDS = Object.keys(GUESTS);

  var TRICKS = {
    openbar:   { id: 'openbar',   name: 'Open Bar',       text: "Everyone's had one. Every + adds 2 more." },
    speeches1: { id: 'speeches1', name: 'Speeches First', text: "They're warmed up. Every telling starts at 5." },
    lazysusan: { id: 'lazysusan', name: 'Lazy Susan',     text: 'After each lap, the head of the table goes again.' },
    pencil:    { id: 'pencil',    name: 'Spare Pencil',   text: 'One more move between courses.' },
    gossip:    { id: 'gossip',    name: 'Gossip',         text: 'Word gets round. Every falling-out is written down in advance.' }
  };

  // {name} = late guest's name, {course} = course name
  var TWISTS = {
    late:     { id: 'late',     text: "{name}'s here. Traffic, apparently." },
    reverse:  { id: 'reverse',  text: '{course} goes the other way round.' },
    speeches: { id: 'speeches', text: 'Speeches. The Head moves to the far end.' },
    dancing:  { id: 'dancing',  text: "The band's started. Two chairs are dancing." },
    phones:   { id: 'phones',   text: 'Phones out. Nothing crosses the table.' }
  };
  var TWIST_IDS = ['late', 'reverse', 'speeches', 'dancing', 'phones'];

  var START_UNLOCKED = ['gaz', 'nan', 'clive', 'alfie', 'brenda', 'kev', 'jess', 'graham', 'linda', 'pauline',
    'steve', 'len', 'derek', 'val', 'fenwick', 'sue', 'openbar', 'speeches1', 'lazysusan', 'pencil'];
  var ALL_UNLOCKABLE = GUEST_IDS.concat(Object.keys(TRICKS));

  var UNLOCKS = {
    carol:   'The Story hits 0 three times at one wedding.',
    bridges: 'Pass a wedding with two ringed guests side by side.',
    tina:    'A single laugh of 300 or more.',
    mags:    '12 or more laughs in one course.',
    maureen: 'Seat a pair of sweethearts together.',
    bisset:  'Pass a wedding that had a late arrival.',
    gossip:  'Discover 3 relationships in one run.',
    ron:     'Finish any run.',
    neil:    'Win a run.'
  };

  var COURSE_NAMES = ['Starter', 'Main', 'Pudding'];
  var COUPLES = ['Priya & Tom', 'Mo & Jules', 'Kelly & Shaun', 'Aisha & Ben', 'Donna & Craig', 'Lauren & Ade',
    'Hannah & Raj', 'Bev & Terry', 'Chloe & Marcus', 'Gemma & Lee', 'Zoe & Dan', 'Sian & Rhys', 'Nadia & Joe',
    'Becky & Liam', 'Fiona & Stuart', 'Yasmin & Kyle'];
  var VENUES = ["St Anne's Hall", 'a marquee in a field', 'The Railway Club', 'the Golf Club', 'The Royal Oak',
    'the Cricket Pavilion', 'a barn near Ludlow', 'The Grand (function room 2)', 'the Rugby Club', 'Holy Trinity hall'];
  var DAYS = ['Saturday', 'Friday', 'Sunday', 'Bank holiday Monday', 'Saturday, in the rain', 'Thursday, oddly'];

  // ------------------------------------------------------------------ helpers
  function mod(a, n) { return ((a % n) + n) % n; }
  function opposite(i, n) { return mod(i + n / 2, n); }
  function dist(i, j, n) { var d = mod(i - j, n); return Math.min(d, n - d); }
  function has(arr, x) { return arr.indexOf(x) !== -1; }
  function edgeKey(e) { return e.a < e.b ? e.a + '+' + e.b : e.b + '+' + e.a; }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(seed, salt) {            // FNV-1a over seed bytes + salt chars
    var h = 0x811c9dc5, s = seed >>> 0, i;
    for (i = 0; i < 4; i++) { h ^= (s >>> (i * 8)) & 255; h = Math.imul(h, 0x01000193); }
    salt = String(salt);
    for (i = 0; i < salt.length; i++) { h ^= salt.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function rng(seed, salt) { return mulberry32(hash(seed, salt)); }
  function shuffle(a, r) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(a, r) { return a[Math.floor(r() * a.length)]; }

  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function oneDp(x) { var s = (Math.floor(x * 10) / 10).toFixed(1); return s.replace(/\.0$/, ''); }
  function formatNum(n) {
    n = Math.floor(n);
    if (n < 1e6) return commas(n);
    if (n < 1e9) return oneDp(n / 1e6) + ' million';
    return commas(oneDp(n / 1e9)) + ' billion';
  }

  /* Course geometry from its twist: head h, direction d, dancing chairs, travel order, pos. */
  function courseGeom(twist, n) {
    var h = 0, d = 1, dancing = [];
    if (twist) {
      if (twist.id === 'reverse') d = -1;
      if (twist.id === 'speeches') h = n / 2;
      if (twist.id === 'dancing' && twist.chairs) dancing = twist.chairs.slice();
    }
    var order = [], pos = [];
    for (var k = 0; k < n; k++) { var c = mod(h + k * d, n); order.push(c); pos[c] = k; }
    return { h: h, d: d, dancing: dancing, order: order, pos: pos, phones: !!(twist && twist.id === 'phones') };
  }

  // Index of relationships among present guests. present[i] = guest id or null (dancing/empty => null)
  function relIndex(present, edges, n) {
    var rel = new Array(n), any = false;   // rel[chair] = {edge, type, other, oc}
    for (var i = 0; i < (edges ? edges.length : 0); i++) {
      var e = edges[i], ca = present.indexOf(e.a);
      if (ca < 0) continue;
      var cb = present.indexOf(e.b);
      if (cb < 0) continue;
      rel[ca] = { edge: e, type: e.type, other: e.b, oc: cb };
      rel[cb] = { edge: e, type: e.type, other: e.a, oc: ca };
      any = true;
    }
    return { rel: rel, any: any };
  }

  // Peace: Pauline at p with both neighbours an exes pair. Returns [{p, edge, chairs}]
  function peaceList(present, ri, n) {
    var out = [];
    for (var p = 0; p < n; p++) {
      if (present[p] !== 'pauline') continue;
      var a = present[mod(p - 1, n)], b = present[mod(p + 1, n)];
      if (!a || !b) continue;
      var r = ri.rel[mod(p - 1, n)];
      if (r && r.type === 'exes' && r.other === b) out.push({ p: p, edge: r.edge, chairs: [mod(p - 1, n), mod(p + 1, n)] });
    }
    return out;
  }

  function isTrouble(g) { return !!(GUESTS[g] && GUESTS[g].kind === 'trouble'); }

  // RULE (v2 tuning): Mrs Bridges calms the troublemaker straight after her in travel order (one, not both sides)
  function calmed(present, i, d, n) {
    if (TUNE.bridgesBothSides) return present[mod(i - 1, n)] === 'bridges' || present[mod(i + 1, n)] === 'bridges';
    return present[mod(i - d, n)] === 'bridges';
  }

  /* Footprints: [{chair, by, kind, src, cancelled}] computed from seats + geometry. */
  function footprints(present, geo, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var g = present[i];
      if (g !== 'val' && g !== 'ron' && g !== 'neil') continue;
      var cancelled = calmed(present, i, geo.d, n);
      var targets = g === 'val' ? [mod(i - 1, n), mod(i + 1, n)] : g === 'ron' ? [mod(i + geo.d, n)] : [opposite(i, n)];
      var steps = g === 'val' ? [-1, 1] : [geo.d];
      for (var k = 0; k < targets.length; k++) {
        var t = targets[k], guard = 0;
        // RULE (v2 tuning): a footprint passes over troublemakers to the next guest along
        while (TUNE.footprintsSkipTrouble && present[t] && isTrouble(present[t]) && guard++ < n) t = mod(t + steps[k], n);
        if (!present[t] || t === i || isTrouble(present[t])) continue;
        out.push({ type: 'footprint', chair: t, by: i, kind: g === 'val' ? 'hushed' : 'muted', src: g, cancelled: cancelled });
      }
    }
    return out;
  }

  function presentSeats(seats, geo) {
    var p = seats.slice();
    for (var k = 0; k < geo.dancing.length; k++) p[geo.dancing[k]] = null;
    for (var i = 0; i < p.length; i++) if (!p[i]) p[i] = null;
    return p;
  }

  // ------------------------------------------------------------------ resolution
  /* resolveCourse({seats, tricks, edges, twist, discovered, quiet}) -> {L, events, ...}
   *   discovered: [edgeKey] already discovered this run (edge events then carry discovered:false)
   *   quiet: true skips building the event list (sim speed); stats still returned. */
  function resolveCourse(o) {
    var seats = o.seats, n = seats.length;
    var tricks = o.tricks || [], edges = o.edges || [], twist = o.twist || null;
    var E = o.quiet ? null : [];
    var cap = o.cap || TUNE.cap;
    var geo = courseGeom(twist, n), h = geo.h, d = geo.d, order = geo.order, pos = geo.pos;
    var present = presentSeats(seats, geo);
    var danceAt = {}; for (var q = 0; q < geo.dancing.length; q++) danceAt[geo.dancing[q]] = 1;
    var ri = relIndex(present, edges, n), rel = ri.rel;
    var peaces = peaceList(present, ri, n), peaceKey = {}, i;
    for (i = 0; i < peaces.length; i++) peaceKey[edgeKey(peaces[i].edge)] = 1;
    var ob = has(tricks, 'openbar') ? TUNE.openbar : 0;
    var susan = has(tricks, 'lazysusan');
    var sp1 = has(tricks, 'speeches1');
    var startV = sp1 ? TUNE.speechesStart : TUNE.start;
    var known = {}, disc = (o.discovered || []);
    for (i = 0; i < disc.length; i++) known[disc[i]] = 1;
    var newly = [];

    // footprints and behaving
    var fps = footprints(present, geo, n), muted = [], hushed = [], behave = [];
    for (i = 0; i < fps.length; i++) {
      var f = fps[i];
      if (!f.cancelled) { if (f.kind === 'muted') muted[f.chair] = f.src; else hushed[f.chair] = f.src; }
    }
    for (i = 0; i < n; i++) {
      if (isTrouble(present[i]) && calmed(present, i, d, n)) behave[i] = 1;
    }

    var V = startV, L = 0, laps = 1, banks = 0, trig = 0, capped = false, last = -1;
    var mulUsed, brendaUsed, gotWhisper, gotAcross, lastOp;
    var fenUsed = {}, magsPending = false, zeroSeen = false, zeroCount = 0;
    var st = { peace: 0, fenwick: 0, maureenMul: 0, contrib: new Array(n).fill(0), maxBank: 0, heard: 0 };

    if (E) {
      E.push({ type: 'start', h: h, d: d, v: startV, laps: 1 });
      for (i = 0; i < fps.length; i++) E.push(fps[i]);
    }

    function edgeEv(r, chair, kind, result, extra) {
      var key = edgeKey(r.edge), isNew = !known[key];
      if (isNew) { known[key] = 1; newly.push(key); }
      if (E) {
        var ev = { type: 'edge', kind: kind, a: seats[chair], b: r.other, chairs: [chair, r.oc], result: result, discovered: isNew };
        if (extra) for (var k in extra) ev[k] = extra[k];
        E.push(ev);
      }
    }

    function plusAmt(base, mags, bonus) {
      var amt = base;
      if (amt > 0 && ob) { amt += ob; if (bonus) bonus.push({ src: 'openbar', amt: ob }); }
      if (amt > 0 && mags) { if (bonus) bonus.push({ src: 'mags', amt: amt }); amt *= 2; }
      return amt;
    }

    // Own effect of guest `who` performed at chair s. Returns {op,label,nan,follow}
    function own(s, who, mags, bonus) {
      var a;
      function add(base, lbl) { a = plusAmt(base, mags, bonus); V += a; return { op: 'add', label: '+' + a }; }
      function mul(k, lbl, op) {
        if (mulUsed[s]) { st.heard++; return { op: 'heard', label: 'heard it' }; }
        mulUsed[s] = 1; V *= k; return { op: op || 'mul', label: lbl || ('×' + k) };
      }
      switch (who) {
        case 'gaz': return add(s === h ? 6 : 3);
        case 'nan': return { op: 'none', label: 'twice', nan: 1 };
        case 'clive': return lastOp === 'add' ? mul(2) : add(1);
        case 'alfie': return add(present[mod(s - 1, n)] === 'nan' || present[mod(s + 1, n)] === 'nan' ? 6 : 2);
        case 'brenda': return { op: 'none', label: 'psst', follow: 'whisper' };
        case 'kev': return { op: 'none', label: 'oi', follow: 'across' };
        case 'jess': return V >= TUNE.jess ? mul(TUNE.jessMul) : add(1);
        case 'graham': case 'linda': case 'bridges': case 'bisset': return add(2);
        case 'pauline': {
          var na = present[mod(s - 1, n)], nb = present[mod(s + 1, n)], r = na && rel[mod(s - 1, n)];
          if (nb && r && r.type === 'exes' && r.other === nb) {
            var res = mul(TUNE.peace, '×' + TUNE.peace, 'peace');
            if (res.op === 'peace') {
              st.peace++;
              var key = edgeKey(r.edge), isNew = !known[key];
              if (isNew) { known[key] = 1; newly.push(key); }
              if (E) E.push({ type: 'edge', kind: 'peace', a: na, b: nb, chairs: [mod(s - 1, n), mod(s + 1, n)], result: 'peace', discovered: isNew, by: s });
            }
            return res;
          }
          return add(1);
        }
        case 'steve': return add(TUNE.steve);
        case 'len': return add(pos[s] * TUNE.len);
        case 'tina': return pos[s] === n - 1 ? mul(2) : add(3);
        case 'carol': return zeroSeen ? mul(3) : add(3);
        case 'mags': return { op: 'none', label: 'top-up', mags: 1 };
        case 'sue': return add(TUNE.sue * banks);
        case 'derek': V = Math.floor(V / 2); return { op: 'half', label: '½' };
        case 'val': return { op: 'none', label: 'tut' };
        case 'ron': return { op: 'none', label: 'zzz' };
        case 'neil': return { op: 'none', label: 'click' };
        case 'fenwick':
          if (!fenUsed[s] && laps < TUNE.maxLaps) return { op: 'none', label: 'order!', again: 1 };
          return { op: 'none', label: '' };
        default: return { op: 'none', label: '' };
      }
    }

    function trigger(s, how, from) {
      if (capped) return;
      if (danceAt[s]) { if (E) E.push({ type: 'skip', chair: s, why: 'dancing' }); return; }
      var g = present[s];
      if (!g) return;
      trig++;
      if (trig > cap) { capped = true; if (E) E.push({ type: 'cap' }); return; }
      if (E) E.push({ type: 'go', chair: s, how: how, from: from });
      last = s;
      var mags = magsPending; magsPending = false;
      var vBefore = V, times = 1, bonus = E ? [] : null, r = null, applied = false, copied = null;
      var myRel = rel[s];
      var effEv = null;
      if (muted[s]) r = { op: 'muted', label: muted[s] === 'ron' ? 'asleep' : 'posing' };
      else if (myRel && myRel.type === 'sweethearts' && dist(s, myRel.oc, n) !== 1) r = { op: 'sulk', label: 'sulking', sulkEdge: 1 };
      else if (behave[s]) r = { op: 'behave', label: 'behaving' };
      else if (myRel && myRel.type === 'exes' && dist(s, myRel.oc, n) <= 2 && !peaceKey[edgeKey(myRel.edge)]) {
        V = 0; r = { op: 'zero', label: '0', zeroEdge: 1 };
      } else {
        var who = g;
        if (g === 'maureen') {
          copied = present[mod(s - d, n)] || null;
          who = copied === 'maureen' ? null : copied;
        }
        r = who ? own(s, who, mags, bonus) : { op: 'none', label: 'copies' };
        if (g === 'maureen' && (r.op === 'mul' || r.op === 'peace')) st.maureenMul++;
        applied = true;
      }
      if (r.op === 'zero') { zeroSeen = true; zeroCount++; }   // RULE: only a real zero (exes) counts for Carol, not halving 1 to 0
      if (E) {
        effEv = { type: 'effect', chair: s, guest: g, op: r.op, vBefore: vBefore, vAfter: V, label: r.label, bonus: bonus };
        if (g === 'maureen') effEv.copied = copied || null;
        E.push(effEv);
      }
      lastOp = r.op;
      if (r.sulkEdge) edgeEv(myRel, s, 'sweethearts', 'sulk');
      if (r.zeroEdge) edgeEv(myRel, s, 'exes', 'zero');
      // rivals modifier (after own effect)
      if (applied && myRel && myRel.type === 'rivals') {
        var vb = V;
        if (myRel.oc === opposite(s, n)) {
          if (!geo.phones) { V += plusAmt(TUNE.rival, false, null); edgeEv(myRel, s, 'rivals', 'plus5', { vBefore: vb, vAfter: V }); }
        } else if (dist(s, myRel.oc, n) === 1) {
          V = Math.floor(V / 2); edgeEv(myRel, s, 'rivals', 'half', { vBefore: vb, vAfter: V });
        }
      }
      if (applied && r.nan) times++;
      if (myRel && myRel.type === 'sweethearts' && dist(s, myRel.oc, n) === 1) { times++; edgeEv(myRel, s, 'sweethearts', 'double'); }
      var hu = !!hushed[s] || (!!muted[s] && !TUNE.mutedBanks);   // RULE (v2 tuning): muted guests didn't hear it, so they don't laugh either
      var amt = hu ? 0 : V * times;
      L += amt; banks++;
      st.contrib[s] += amt; if (amt > st.maxBank) st.maxBank = amt;
      if (E) E.push({ type: 'bank', chair: s, v: V, times: times, hushed: hu, L: L });
      if (!applied) return;
      if (r.mags) magsPending = true;
      if (r.again) {
        fenUsed[s] = 1; laps = Math.min(TUNE.maxLaps, laps + 1); st.fenwick++;
        if (E) E.push({ type: 'again', chair: s });
      }
      if (r.follow === 'whisper' && !brendaUsed[s]) {
        brendaUsed[s] = 1;
        var t = mod(s - d, n);
        if (!gotWhisper[t]) { gotWhisper[t] = 1; trigger(t, 'whisper', s); }
      } else if (r.follow === 'across') {
        var t2 = opposite(s, n);
        if (geo.phones) { if (E) E.push({ type: 'skip', chair: t2, why: 'phones' }); }
        else if (!gotAcross[t2]) { gotAcross[t2] = 1; trigger(t2, 'across', s); }
      }
    }

    for (var lap = 0; lap < laps && !capped; lap++) {
      mulUsed = {}; brendaUsed = {}; gotWhisper = {}; gotAcross = {}; lastOp = null;
      if (lap > 0) { V = startV; if (E) E.push({ type: 'lap', lap: lap, v: V, by: 'fenwick' }); }
      if (sp1 && E) E.push({ type: 'trick', id: 'speeches1', chair: h, note: 'Speeches First' });
      for (var k = 0; k < n && !capped; k++) trigger(order[k], 'normal', last);
      if (susan && !capped && present[h]) {
        if (E) E.push({ type: 'trick', id: 'lazysusan', chair: h, note: 'Lazy Susan' });
        trigger(h, 'susan', last);
      }
    }
    if (E) E.push({ type: 'end', L: L });
    return { L: L, events: E, triggers: trig, capped: capped, laps: laps, zeros: zeroCount,
      banks: banks, discovered: newly, stats: st };
  }

  // ------------------------------------------------------------------ faces
  /* reactions({seats, edges, twist}) -> face|null per chair.
   * faces: neutral grin glare soft smile sulk glazed */
  function reactions(o) {
    var seats = o.seats, n = seats.length, geo = courseGeom(o.twist || null, n);
    var present = presentSeats(seats, geo), ri = relIndex(present, o.edges || [], n), rel = ri.rel;
    var peaces = peaceList(present, ri, n), peaceChair = {}, paulineAt = {}, i;
    for (i = 0; i < peaces.length; i++) { paulineAt[peaces[i].p] = 1; peaceChair[peaces[i].chairs[0]] = 1; peaceChair[peaces[i].chairs[1]] = 1; }
    var fps = footprints(present, geo, n), glazed = {};
    for (i = 0; i < fps.length; i++) if (!fps[i].cancelled) glazed[fps[i].chair] = 1;
    var out = [];
    for (i = 0; i < n; i++) {
      var g = seats[i];
      if (!g) { out.push(null); continue; }
      if (!present[i]) { out.push('neutral'); continue; }      // dancing
      if (paulineAt[i]) { out.push('smile'); continue; }
      if (peaceChair[i]) { out.push('soft'); continue; }
      var r = rel[i], a = present[mod(i - 1, n)], b = present[mod(i + 1, n)], dd = r ? dist(i, r.oc, n) : 0;
      if (r && r.type === 'exes' && dd <= 2) { out.push('glare'); continue; }
      if (r && r.type === 'rivals' && dd === 1) { out.push('glare'); continue; }
      if (r && r.type === 'sweethearts' && dd !== 1) { out.push('sulk'); continue; }
      if (glazed[i]) { out.push('glazed'); continue; }
      if (r && r.type === 'sweethearts') { out.push('soft'); continue; }
      if (r && r.type === 'rivals' && r.oc === opposite(i, n) && !geo.phones) { out.push('grin'); continue; }
      if (g === 'gaz' && i === geo.h) { out.push('grin'); continue; }
      if ((g === 'alfie' && (a === 'nan' || b === 'nan')) || (g === 'nan' && (a === 'alfie' || b === 'alfie'))) { out.push('grin'); continue; }
      out.push('neutral');
    }
    return out;
  }

  // ------------------------------------------------------------------ serving
  function bissetSeated(seats) { return has(seats, 'bisset'); }
  /* canServe({seats, guests, ringed, twist}) -> {ok, empty:[chair], unseatedRinged:[id]} */
  function canServe(o) {
    var seats = o.seats, empty = [], unseated = [], i;
    for (i = 0; i < seats.length; i++) if (!seats[i]) empty.push(i);
    var ringed = o.ringed || [];
    for (i = 0; i < ringed.length; i++) if (!has(seats, ringed[i])) unseated.push(ringed[i]);
    var allow = bissetSeated(seats) ? 1 : 0;
    return { ok: empty.length === 0 && unseated.length <= allow, empty: empty, unseatedRinged: unseated };
  }
  /* canBar(id, {seats, ringed}) -> may this guest go to (or stay at) the Bar? */
  function canBar(id, o) {
    var ringed = o.ringed || [], seats = o.seats || [];
    if (!has(ringed, id)) return true;
    if (!bissetSeated(seats)) return false;
    for (var i = 0; i < ringed.length; i++) {
      if (ringed[i] !== id && !has(seats, ringed[i])) return false;   // Bisset's one exemption is taken
    }
    return true;
  }

  // ------------------------------------------------------------------ run generation
  function firstName(couple) { return couple.split(' & ')[0]; }

  function ringedFor(w, courseIdx) {
    var out = w.ringed.slice();
    for (var c = 1; c <= courseIdx && c < 3; c++) {
      var t = w.courses[c].twist;
      if (t && t.id === 'late' && !has(out, t.guest)) out.push(t.guest);
    }
    return out;
  }
  /* guestsFor(w, courseIdx, pros) -> everyone available this course (list + arrived lates + hires) */
  function guestsFor(w, courseIdx, pros) {
    var out = w.guests.slice();
    for (var c = 1; c <= courseIdx && c < 3; c++) {
      var t = w.courses[c].twist;
      if (t && t.id === 'late' && !has(out, t.guest)) out.push(t.guest);
    }
    (pros || []).forEach(function (p) { if (!has(out, p)) out.push(p); });
    return out;
  }

  function twistText(id, course, guest) {
    return TWISTS[id].text.replace('{course}', course).replace('{name}', guest ? GUESTS[guest].name : '');
  }

  function authoredW1() {
    var target = TUNE.tutorialTarget;
    return {
      idx: 0, couple: 'Sharon & Dean', venue: 'The Old Bell', intro: 'Sharon & Dean. The Old Bell. Saturday.',
      chairs: 6, guests: ['gaz', 'nan', 'alfie', 'clive', 'jess', 'kev', 'steve'], ringed: [], target: target,
      draft: ['kev', 'nan', 'steve', 'clive', 'jess', 'gaz'], authored: true,
      courses: [
        { name: 'Starter', twist: null },
        { name: 'Main', twist: { id: 'late', guest: 'derek', text: twistText('late', 'Main', 'derek') } },
        { name: 'Pudding', twist: { id: 'reverse', text: twistText('reverse', 'Pudding') } }
      ]
    };
  }

  function rollList(wi, unlocked, r) {
    var good = shuffle(GUEST_IDS.filter(function (g) { return GUESTS[g].kind === 'good' && has(unlocked, g); }), r);
    var need = TUNE.chairs[wi] - TUNE.trouble[wi] + TUNE.spares[wi];
    var list = [], xs = 0, i;
    // RULE (v2 tuning): every list carries at least xmin × guests (before filling), so no booking is engine-less
    for (i = 0; i < good.length && xs < TUNE.xmin[wi]; i++) {
      if (GUESTS[good[i]].mul && GUESTS[good[i]].minWedding <= wi + 1) { list.push(good[i]); xs++; }
    }
    for (i = 0; i < good.length && list.length < need; i++) {
      var g = good[i], gd = GUESTS[g];
      if (has(list, g)) continue;
      if (gd.mul && xs >= TUNE.xcap[wi]) continue;
      if (gd.minWedding > wi + 1) continue;
      if (g === 'graham' || g === 'linda') {
        var other = g === 'graham' ? 'linda' : 'graham';
        if (!has(unlocked, other) || list.length + 2 > need) continue;
        list.push(g, other); continue;
      }
      if (gd.mul) xs++;
      list.push(g);
    }
    // RULE (v2 tuning): from W3 Graham and Linda only come if Rev. Pauline is there to keep the peace
    if (TUNE.exesNeedPauline && wi >= 2 && has(list, 'graham') && !has(list, 'pauline')) {
      list = list.filter(function (g) { return g !== 'graham' && g !== 'linda'; });
      for (i = 0; i < good.length && list.length < need; i++) {
        var g2 = good[i];
        if (has(list, g2) || g2 === 'graham' || g2 === 'linda' || GUESTS[g2].minWedding > wi + 1) continue;
        if (GUESTS[g2].mul) { if (xs >= TUNE.xcap[wi]) continue; xs++; }
        list.push(g2);
      }
    }
    var tr = shuffle(GUEST_IDS.filter(function (g) { return GUESTS[g].kind === 'trouble' && has(unlocked, g); }), r);
    var trouble = tr.slice(0, TUNE.trouble[wi]);
    return { good: list, trouble: trouble };
  }

  /* Target for wedding wi given the unlocked pool: blends targetsStart -> targets by how much of the book is unlocked. */
  function targetFor(wi, unlocked) {
    var extra = ALL_UNLOCKABLE.filter(function (id) { return !has(START_UNLOCKED, id); });
    var got = extra.filter(function (id) { return has(unlocked, id); }).length;
    var f = extra.length ? got / extra.length : 1;
    var t = Math.pow(TUNE.targetsStart[wi], 1 - f) * Math.pow(TUNE.targets[wi], f);
    return Math.round(t / 5) * 5;
  }

  /* newRun(seed, profile) -> Run. profile: {unlocked, firstRunDone} (null => brand-new player) */
  function newRun(seed, profile) {
    seed = seed >>> 0;
    profile = profile || {};
    var unlocked = profile.unlocked || START_UNLOCKED;
    var first = !profile.firstRunDone;
    var rl = rng(seed, 'lists'), re = rng(seed, 'edges'), rt = rng(seed, 'twists'), rd = rng(seed, 'dance'), rn = rng(seed, 'names');
    var weddings = [], lists = [], wi, i;
    var couples = shuffle(COUPLES.slice(), rn), venues = shuffle(VENUES.slice(), rn);
    for (wi = 0; wi < 4; wi++) {
      var ls = rollList(wi, unlocked, rl);
      var ringedGood = null;
      if (TUNE.ringedGood[wi] > 0 && ls.good.length) ringedGood = pick(ls.good, rl);
      lists.push({ good: ls.good, trouble: ls.trouble, ringedGood: ringedGood });
    }
    // edges
    var edges = [{ a: 'graham', b: 'linda', type: 'exes', fixed: true }];
    var edged = { graham: 1, linda: 1 };
    var w1list = first ? authoredW1().guests.concat(['derek']) : lists[0].good.concat(lists[0].trouble);
    for (wi = 1; wi < 4; wi++) {
      var lst = lists[wi].good.concat(lists[wi].trouble);
      var count = function () { return edges.filter(function (e) { return has(lst, e.a) && has(lst, e.b); }).length; };
      var guard = 0;
      while (count() < TUNE.edges[wi] && guard++ < 50) {
        var roll = re() * 5, type = roll < 2 ? 'exes' : roll < 4 ? 'sweethearts' : 'rivals';
        var free = lst.filter(function (g) { return !edged[g] && GUESTS[g].kind !== 'pro'; });
        if (free.length < 2) break;
        shuffle(free, re);
        // W1 has no relationships among its list (B6), so never join two W1 guests
        var a0 = free[0], b0 = null;
        for (i = 1; i < free.length; i++) if (!(has(w1list, a0) && has(w1list, free[i]))) { b0 = free[i]; break; }
        if (b0 === null) { edged[a0] = 1; continue; }
        edges.push({ a: a0, b: b0, type: type, fixed: false });
        edged[a0] = 1; edged[b0] = 1;
      }
    }
    for (wi = 0; wi < 4; wi++) {
      if (wi === 0 && first) { weddings.push(authoredW1()); continue; }
      var L2 = lists[wi], guests = L2.good.concat(L2.trouble), n = TUNE.chairs[wi];
      var couple = couples[wi % couples.length], venue = venues[wi % venues.length];
      var ringed = L2.trouble.slice();
      if (L2.ringedGood) ringed.push(L2.ringedGood);
      var intro = couple + '. ' + venue.charAt(0).toUpperCase() + venue.slice(1) + '. ' + pick(DAYS, rn) + '.';
      if (L2.ringedGood) intro += ' ' + firstName(couple) + "'s mum insists on " + GUESTS[L2.ringedGood].name + '.';
      var courses = [{ name: 'Starter', twist: null }];
      var used = {}, lateUsed = false;
      for (var c = 1; c < 3; c++) {
        var elig = TWIST_IDS.filter(function (t) {
          if (used[t]) return false;
          if (t === 'late') return !lateUsed && GUEST_IDS.some(function (g) { return GUESTS[g].kind === 'trouble' && has(unlocked, g) && !has(guests, g); });
          if (t === 'dancing') return wi >= 1;
          if (t === 'phones') return has(guests, 'kev') || edges.some(function (e) { return e.type === 'rivals' && has(guests, e.a) && has(guests, e.b); });
          return true;
        });
        var tid = pick(elig, rt), tw = { id: tid, text: '' };
        used[tid] = 1;
        if (tid === 'late') {
          lateUsed = true;
          var cand = GUEST_IDS.filter(function (g) { return GUESTS[g].kind === 'trouble' && has(unlocked, g) && !has(guests, g); });
          tw.guest = pick(cand, rt);
        }
        if (tid === 'dancing') {
          var a, b, tries = 0;
          do { a = 1 + Math.floor(rd() * (n - 1)); b = 1 + Math.floor(rd() * (n - 1)); tries++; }
          while ((a === b || dist(a, b, n) === 1) && tries < 100);
          tw.chairs = a < b ? [a, b] : [b, a];
        }
        tw.text = twistText(tid, COURSE_NAMES[c], tw.guest);
        courses.push({ name: COURSE_NAMES[c], twist: tw });
      }
      weddings.push({ idx: wi, couple: couple, venue: venue, intro: intro, chairs: n, guests: guests, ringed: ringed,
        target: targetFor(wi, unlocked), draft: null, courses: courses });
    }
    return { seed: seed, booking: ('0000' + (seed % 10000)).slice(-4), weddings: weddings, edges: edges };
  }

  /* Gossip: keys of every edge among this wedding's list (incl. late arrivals). */
  function gossipKeys(run, wi) {
    var w = run.weddings[wi], g = guestsFor(w, 2, []);
    return run.edges.filter(function (e) { return has(g, e.a) && has(g, e.b); }).map(edgeKey);
  }

  /* offerBook(run, weddingIdx, taken, unlocked) -> up to 3 ids (tricks + pros). weddingIdx = wedding just won (0..2) */
  function offerBook(run, weddingIdx, taken, unlocked) {
    taken = taken || []; unlocked = unlocked || START_UNLOCKED;
    var next = weddingIdx + 2;
    var pool = ALL_UNLOCKABLE.filter(function (id) {
      if (!has(unlocked, id) || has(taken, id)) return false;
      if (TRICKS[id]) return true;
      return GUESTS[id].kind === 'pro' && GUESTS[id].minWedding <= next;
    });
    pool.sort();
    var r = rng(run.seed, 'book' + weddingIdx);
    return shuffle(pool, r).slice(0, 3);
  }

  // ------------------------------------------------------------------ unlocks
  /* checkUnlocks(profile, runLog, end?) -> [newIds]
   * runLog: [{w, course, events, seats, passed, ringed?, twist?}]; passed (bool) on a wedding's final entry.
   * end: {over:bool, won:bool} optional; otherwise inferred from runLog. */
  function checkUnlocks(profile, runLog, end) {
    profile = profile || {}; runLog = runLog || [];
    var have = profile.unlocked || START_UNLOCKED, out = [];
    function give(id) { if (!has(have, id) && !has(out, id)) out.push(id); }
    var zerosByW = {}, passedW = {}, failedW = {}, lateW = {}, adjRingedW = {}, discKeys = {};
    runLog.forEach(function (en) {
      var ev = en.events || [], banks = 0;
      ev.forEach(function (e) {
        if (e.type === 'effect' && (e.op === 'zero' || (e.vAfter === 0 && e.vBefore > 0))) zerosByW[en.w] = (zerosByW[en.w] || 0) + 1;
        if (e.type === 'edge' && e.result === 'half' && e.vAfter === 0 && e.vBefore > 0) zerosByW[en.w] = (zerosByW[en.w] || 0) + 1;
        if (e.type === 'bank') { banks++; if (!e.hushed && e.v * e.times >= 300) give('tina'); }
        if (e.type === 'edge' && e.kind === 'sweethearts' && e.result === 'double') give('maureen');
        if (e.type === 'edge' && e.discovered) discKeys[[e.a, e.b].sort().join('+')] = 1;
      });
      if (banks >= 12) give('mags');
      if (en.twist && en.twist.id === 'late') lateW[en.w] = 1;
      var ringed = en.ringed || [], s = en.seats || [];
      for (var i = 0; i < s.length; i++) {
        var a = s[i], b = s[(i + 1) % s.length];
        var ra = a && (has(ringed, a) || isTrouble(a)), rb = b && (has(ringed, b) || isTrouble(b));
        if (ra && rb) adjRingedW[en.w] = 1;
      }
      if (en.passed === true) passedW[en.w] = 1;
      if (en.passed === false) failedW[en.w] = 1;
    });
    Object.keys(zerosByW).forEach(function (w) { if (zerosByW[w] >= 3) give('carol'); });
    Object.keys(passedW).forEach(function (w) { if (adjRingedW[w]) give('bridges'); if (lateW[w]) give('bisset'); });
    if (Object.keys(discKeys).length >= 3) give('gossip');
    var won = end ? !!end.won : !!passedW[3];
    var over = end ? !!end.over : (won || Object.keys(failedW).length > 0);
    if (over || won) give('ron');
    if (won) give('neil');
    return out;
  }

  var PCRules = {
    GUESTS: GUESTS, TRICKS: TRICKS, TWISTS: TWISTS, TUNE: TUNE, START_UNLOCKED: START_UNLOCKED,
    UNLOCKS: UNLOCKS, COURSE_NAMES: COURSE_NAMES, ALL_UNLOCKABLE: ALL_UNLOCKABLE,
    newRun: newRun, resolveCourse: resolveCourse, reactions: reactions, canServe: canServe, canBar: canBar,
    offerBook: offerBook, checkUnlocks: checkUnlocks, gossipKeys: gossipKeys,
    ringedFor: ringedFor, targetFor: targetFor, guestsFor: guestsFor, courseGeom: courseGeom, edgeKey: edgeKey, authoredW1: authoredW1,
    footprints: function (o) { var n = o.seats.length, geo = courseGeom(o.twist || null, n); return footprints(presentSeats(o.seats, geo), geo, n); },
    mulberry32: mulberry32, rng: rng, hash: hash, formatNum: formatNum, opposite: opposite, dist: dist
  };
  if (root) root.PCRules = PCRules;
  if (typeof module !== 'undefined' && module.exports) module.exports = PCRules;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
