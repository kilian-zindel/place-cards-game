/* Place Cards: pure rules engine. No DOM, no canvas, no audio.
 * Defines window.PCRules (and module.exports for node tests).
 *
 * Reference: scratchpad/sim/sim2.py. Where the bible and the sim differ we
 * follow the sim, noted inline with "SIM:".
 */
(function (root) {
  'use strict';

  var GUESTS = {
    gaz:     { id: 'gaz',     name: 'Gaz',          role: 'best man',          look: 'quiff',     pro: false,
               text: "+3. At the head of the table, +6. He's been practising." },
    nan:     { id: 'nan',     name: 'Nan',          role: '',                  look: 'perm',      pro: false,
               text: "Didn't catch a word. Laughs twice anyway." },
    clive:   { id: 'clive',   name: 'Uncle Clive',  role: '',                  look: 'bald',      pro: false,
               text: 'Repeats the punchline, louder. ×2.' },
    alfie:   { id: 'alfie',   name: 'Little Alfie', role: 'page boy',          look: 'bowtie',    pro: false,
               text: '+2. Next to Nan, +6. She thinks he\'s hilarious.' },
    brenda:  { id: 'brenda',  name: 'Aunt Brenda',  role: '',                  look: 'hat',       pro: false,
               text: 'Whispers it back. The guest before her goes again. Once a course.' },
    kev:     { id: 'kev',     name: 'Cousin Kev',   role: '',                  look: 'spiky',     pro: false,
               text: "Shouts it across the table. Whoever's opposite goes too." },
    jess:    { id: 'jess',    name: 'Jess',         role: 'bridesmaid',        look: 'bun',       pro: false,
               text: "+1. If it's 20 or more, she's in pieces. ×3." },
    derek:   { id: 'derek',   name: 'Derek',        role: "the groom's boss",  look: 'parting',   pro: false,
               text: 'Talks about his boat. Halves it.' },
    graham:  { id: 'graham',  name: 'Graham',       role: '',                  look: 'glasses',   pro: false,
               text: '+2. Divorced from Linda. Within two seats of her, it drops to 0.' },
    linda:   { id: 'linda',   name: 'Linda',        role: '',                  look: 'bob',       pro: false,
               text: '+2. Divorced from Graham. Within two seats of him, it drops to 0.' },
    pauline: { id: 'pauline', name: 'Rev. Pauline', role: '',                  look: 'collar',    pro: false,
               text: '+1. Sat between Graham and Linda: peace. ×10.' },
    fenwick: { id: 'fenwick', name: 'Mr Fenwick',   role: 'toastmaster',       look: 'tophat',    pro: true,
               text: 'Calls for order. The story goes round again. Once a course.' },
    maureen: { id: 'maureen', name: 'Maureen',      role: 'professional aunt', look: 'headscarf', pro: true,
               text: "Copies whoever's before her. Nobody's sure whose side she's on." },
    sue:     { id: 'sue',     name: 'Big Sue',      role: 'karaoke',           look: 'mic',       pro: true,
               text: '+3 for every laugh so far this course.' }
  };

  var TRICKS = {
    openbar:   { id: 'openbar',   name: 'Open Bar',       text: "Everyone's had one. Every + adds 2 more." },
    speeches:  { id: 'speeches',  name: 'Speeches First', text: "They're warmed up. The story starts at 5." },
    lazysusan: { id: 'lazysusan', name: 'Lazy Susan',     text: 'After each lap, the head of the table goes again.' },
    pencil:    { id: 'pencil',    name: 'Spare Pencil',   text: 'One more move between courses.' }
  };

  var WEDDINGS = [
    { couple: 'Sharon & Dean', venue: 'The Old Bell', chairs: 6,
      guests: ['gaz', 'nan', 'alfie', 'clive', 'jess', 'pauline', 'derek', 'kev'],
      target: 120, note: '', locked: [],
      intro: 'Sharon & Dean. The Old Bell. Saturday.' },
    { couple: 'Priya & Tom', venue: "St Anne's Hall", chairs: 6,
      guests: ['gaz', 'brenda', 'clive', 'nan', 'graham', 'linda', 'pauline', 'derek'],
      target: 300, note: 'Keep G & L apart!! Last time was the trifle.', locked: [],
      intro: "Priya & Tom. St Anne's Hall. Graham and Linda are both coming." },
    { couple: 'Mo & Jules', venue: 'a Marquee in a Field', chairs: 8,
      guests: ['gaz', 'nan', 'alfie', 'brenda', 'kev', 'jess', 'graham', 'linda', 'pauline', 'derek'],
      target: 1000, note: '', locked: [],
      intro: 'Mo & Jules. A marquee in a field. Eight chairs and a lot of mud.' },
    { couple: 'Graham & Linda (again)', venue: 'The Old Bell', chairs: 8,
      guests: ['graham', 'linda', 'pauline', 'gaz', 'nan', 'clive', 'jess', 'kev', 'brenda', 'derek', 'alfie'],
      target: 5000, note: "It's their day.", locked: ['graham', 'linda'],
      intro: 'Graham & Linda. Second time lucky. They asked for you personally.' }
  ];

  var BOOK_ITEMS = ['fenwick', 'maureen', 'sue', 'openbar', 'speeches', 'lazysusan', 'pencil'];
  var FIRST_OFFER = ['fenwick', 'openbar', 'sue'];
  var MAX_LAPS = 3;
  var TRIGGER_CAP = 60; // SIM: sim2.py uses 40; bible (1.3) says 60. Configurable via opts.cap.

  function mod(a, n) { return ((a % n) + n) % n; }
  function opposite(i, n) { return mod(i + n / 2, n); }
  function dist(i, j, n) { var d = mod(i - j, n); return Math.min(d, n - d); }

  // Peace: some Pauline whose two neighbours are exactly Graham and Linda.
  function isPeace(seats) {
    var n = seats.length;
    for (var i = 0; i < n; i++) {
      if (seats[i] !== 'pauline') continue;
      var a = seats[mod(i - 1, n)], b = seats[mod(i + 1, n)];
      if ((a === 'graham' && b === 'linda') || (a === 'linda' && b === 'graham')) return true;
    }
    return false;
  }

  function has(arr, x) { return arr.indexOf(x) !== -1; }

  /* resolveCourse(seats, tricks, opts?) -> {L, events}
   * opts.cap overrides the trigger safety cap (tests use 40 to mirror sim2.py). */
  function resolveCourse(seats, tricks, opts) {
    tricks = tricks || [];
    var cap = (opts && opts.cap) || TRIGGER_CAP;
    var n = seats.length;
    var ob = has(tricks, 'openbar') ? 2 : 0;
    var susan = has(tricks, 'lazysusan');
    var V = has(tricks, 'speeches') ? 5 : 1;
    var L = 0, laps = 1, banks = 0, trig = 0, capped = false;
    var brendaUsed = {}, fenUsed = {};   // SIM: once-a-course limits are tracked per chair,
                                         // so a Maureen copying Brenda/Fenwick has her own limit.
    var peace = isPeace(seats);
    var events = [{ type: 'start', v: V }];
    var last = -1;

    function nb(s, k) { return seats[mod(s + k, n)]; }

    // Applies guest g's effect as if sitting at chair s. Returns {op,label}.
    function effect(s, g) {
      switch (g) {
        case 'gaz': { var a = (s === 0 ? 6 : 3) + ob; V += a; return { op: 'add', label: '+' + a }; }
        case 'clive': V *= 2; return { op: 'mul', label: '×2' };
        case 'alfie': {
          var a2 = (nb(s, -1) === 'nan' || nb(s, 1) === 'nan' ? 6 : 2) + ob;
          V += a2; return { op: 'add', label: '+' + a2 };
        }
        case 'derek': V = Math.floor(V / 2); return { op: 'half', label: '½' };
        case 'graham': case 'linda': {
          var other = g === 'graham' ? 'linda' : 'graham';
          var near = false;
          for (var j = 0; j < n; j++) if (seats[j] === other && dist(s, j, n) <= 2) near = true;
          if (!peace && near) { V = 0; return { op: 'zero', label: '0' }; }
          V += 2 + ob; return { op: 'add', label: '+' + (2 + ob) };
        }
        case 'pauline': {
          // SIM: checks Peace AND that this chair's own neighbours are G/L (matters for Maureen copies).
          var gl = function (x) { return x === 'graham' || x === 'linda'; };
          if (peace && gl(nb(s, -1)) && gl(nb(s, 1))) { V *= 10; return { op: 'peace', label: '×10' }; }
          V += 1 + ob; return { op: 'add', label: '+' + (1 + ob) };
        }
        case 'jess':
          if (V >= 20) { V *= 3; return { op: 'mul', label: '×3' }; }
          V += 1 + ob; return { op: 'add', label: '+' + (1 + ob) };
        case 'sue': {
          // SIM: "laughs so far" counts bank events; Nan's double bank counts once.
          var a3 = 3 * banks + ob; V += a3; return { op: 'add', label: '+' + a3 };
        }
        case 'nan': return { op: 'none', label: 'twice' };
        case 'brenda': return { op: 'none', label: brendaUsed[s] ? '+0' : 'psst' };
        case 'kev': return { op: 'none', label: 'oi' };
        case 'fenwick': return { op: 'none', label: fenUsed[s] ? '+0' : 'again' };
        default: return { op: 'none', label: '+0' };
      }
    }

    function trigger(s, how) {
      if (capped) return;
      trig++;
      if (trig > cap) { capped = true; events.push({ type: 'cap' }); return; }
      events.push({ type: 'go', chair: s, how: how, from: last });
      last = s;
      var g = seats[s], actual = g;
      if (g === 'maureen') actual = nb(s, -1);
      if (actual === 'maureen') actual = null; // copying another Maureen: nothing
      var vBefore = V;
      var r = actual ? effect(s, actual) : { op: 'none', label: 'copies' };
      var ev = { type: 'effect', chair: s, guest: g, op: r.op, vBefore: vBefore, vAfter: V, label: r.label };
      if (g === 'maureen') ev.copied = actual || 'maureen';
      events.push(ev);
      var times = actual === 'nan' ? 2 : 1;
      L += V * times; banks++;
      events.push({ type: 'bank', chair: s, v: V, times: times, L: L });
      if (actual === 'brenda' && !brendaUsed[s]) {
        brendaUsed[s] = true; trigger(mod(s - 1, n), 'whisper');
      }
      if (actual === 'kev') { trigger(opposite(s, n), 'across'); }
      if (actual === 'fenwick' && !fenUsed[s]) {
        fenUsed[s] = true;
        laps = Math.min(MAX_LAPS, laps + 1);
        events.push({ type: 'again', chair: s });
      }
    }

    for (var lap = 0; lap < laps && !capped; lap++) {
      events.push({ type: 'lap', lap: lap });
      for (var i = 0; i < n && !capped; i++) trigger(i, 'normal');
      if (susan && !capped) trigger(0, 'susan');
    }
    events.push({ type: 'end', L: L });
    return { L: L, events: events };
  }

  /* Live seating faces, per chair. seats may contain null. */
  function reactions(seats) {
    var n = seats.length, peace = isPeace(seats), out = [];
    for (var i = 0; i < n; i++) {
      var g = seats[i];
      if (!g) { out.push(null); continue; }
      var a = seats[mod(i - 1, n)], b = seats[mod(i + 1, n)];
      if (peace && (g === 'graham' || g === 'linda')) { out.push('soft'); continue; }
      if (peace && g === 'pauline' &&
          ((a === 'graham' && b === 'linda') || (a === 'linda' && b === 'graham'))) { out.push('smile'); continue; }
      var glare = false, grin = false, glazed = false;
      if (g === 'graham' || g === 'linda') {
        var other = g === 'graham' ? 'linda' : 'graham';
        for (var j = 0; j < n; j++) if (seats[j] === other && dist(i, j, n) <= 2) glare = true;
      }
      if (g === 'alfie' && (a === 'nan' || b === 'nan')) grin = true;
      if (g === 'nan' && (a === 'alfie' || b === 'alfie')) grin = true;
      if (g === 'gaz' && i === 0) grin = true;
      if (a === 'derek' || b === 'derek') glazed = true;
      out.push(glare ? 'glare' : grin ? 'grin' : glazed ? 'glazed' : 'neutral');
    }
    return out;
  }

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

  /* Little Black Book offer. Nothing taken yet (after W1) -> the fixed offer. */
  function offerBook(takenIds, rng) {
    takenIds = takenIds || [];
    if (takenIds.length === 0) return FIRST_OFFER.slice();
    var pool = BOOK_ITEMS.filter(function (x) { return !has(takenIds, x); });
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3);
  }

  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function oneDp(x) { var s = (Math.floor(x * 10) / 10).toFixed(1); return s.replace(/\.0$/, ''); }
  function formatNum(n) {
    n = Math.floor(n);
    if (n < 1e6) return commas(n);
    if (n < 1e9) return oneDp(n / 1e6) + ' million';
    return commas(oneDp(n / 1e9)) + ' billion';
  }

  var PCRules = {
    GUESTS: GUESTS, TRICKS: TRICKS, WEDDINGS: WEDDINGS,
    BOOK_ITEMS: BOOK_ITEMS, FIRST_OFFER: FIRST_OFFER, MAX_LAPS: MAX_LAPS, TRIGGER_CAP: TRIGGER_CAP,
    resolveCourse: resolveCourse, reactions: reactions,
    opposite: opposite, dist: dist, isPeace: isPeace,
    mulberry32: mulberry32, offerBook: offerBook, formatNum: formatNum
  };
  if (root) root.PCRules = PCRules;
  if (typeof module !== 'undefined' && module.exports) module.exports = PCRules;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
