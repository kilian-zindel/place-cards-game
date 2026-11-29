/* Place Cards: audio.js
 * The function-room band, the murmur of the room, and every little noise.
 * Pure WebAudio, no samples, no libraries. Exposes window.PCAudio.
 *
 * Every public method is a silent no-op before init() or when WebAudio is
 * unavailable, and never throws.
 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var STORE_KEY = 'placecards.muted';
  var MASTER = 0.7;
  var LOOKAHEAD = 0.12;      // seconds scheduled ahead
  var TICK_MS = 25;          // scheduler interval
  var BASE_BPM = 92;
  var BOOK_BPM = 78;         // the planner at home, a bit slower
  var MAX_PUSH = 24;
  var MAX_TRANSPOSE = 6;

  var muted = false;
  try { muted = window.localStorage.getItem(STORE_KEY) === '1'; } catch (e) { /* private mode */ }

  var ctx = null;
  var N = {};                // nodes
  var buffers = {};
  var mode = 'seating';
  var targets = {};

  var S = {
    timer: null,
    nextBeat: 0,
    bar: 0,                  // 0..31 : A A B B
    beat: 0,                 // 0..2
    bpm: BASE_BPM,
    push: 0,
    transpose: 0,
    pendingTranspose: null,
    grace: null,
    stinger: null,
    stopped: false,
    nextCutlery: 0
  };

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                        */
  /* ------------------------------------------------------------------ */

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function now() { return ctx.currentTime + 0.005; }
  function nyq(f) { return f < ctx.sampleRate * 0.45; }

  function gain(v, dest) {
    var g = ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  }
  function filt(type, f, q, dest) {
    var b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    if (q != null) b.Q.value = q;
    if (dest) b.connect(dest);
    return b;
  }
  function osc(type, f, t, stop, dest) {
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (dest) o.connect(dest);
    o.start(t);
    o.stop(stop);
    return o;
  }
  function noise(kind, t, stop, dest) {
    var s = ctx.createBufferSource();
    s.buffer = buffers[kind];
    s.loop = true;
    if (dest) s.connect(dest);
    s.start(t, Math.random() * (s.buffer.duration - 0.2));
    s.stop(stop);
    return s;
  }
  // percussive envelope on a gain param: up in `att`, exponential down over `dec`
  function perc(param, t, peak, att, dec) {
    peak = Math.max(peak, 0.0002);
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(peak, t + att);
    param.exponentialRampToValueAtTime(0.0001, t + att + dec);
  }
  function glide(param, from, to, t, dur) {
    param.setValueAtTime(from, t);
    param.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
  }
  function semis() { return S.pendingTranspose !== null ? S.pendingTranspose : S.transpose; }

  function makeNoise(kind, secs) {
    var sr = ctx.sampleRate, len = Math.floor(sr * secs);
    var b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    var i, w, last = 0, peak = 0;
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (i = 0; i < len; i++) {
      w = Math.random() * 2 - 1;
      if (kind === 'white') {
        d[i] = w;
      } else if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last;
      }
      if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    }
    // normalise, and crossfade the loop seam so it never clicks
    var fade = Math.floor(sr * 0.05);
    for (i = 0; i < len; i++) d[i] /= (peak || 1);
    for (i = 0; i < fade; i++) {
      var k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
    return b;
  }

  function applauseBuffer() {
    if (buffers.applause) return buffers.applause;
    var sr = ctx.sampleRate, len = Math.floor(sr * 1.7);
    var b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    function shape(t) { return t < 0.35 ? t / 0.35 : (t < 0.6 ? 1 : Math.exp(-(t - 0.6) / 0.32)); }
    var t = 0, peak = 0, i;
    while (t < 1.6) {
      var dens = shape(t);
      t += -Math.log(1 - Math.random()) / (12 + 260 * dens);
      if (t >= 1.6) break;
      var i0 = Math.floor(t * sr), amp = (0.3 + 0.7 * Math.random()) * shape(t);
      var tau = sr * rnd(0.0012, 0.0035), n = Math.floor(tau * 6);
      for (var j = 0; j < n && i0 + j < len; j++) d[i0 + j] += amp * (Math.random() * 2 - 1) * Math.exp(-j / tau);
    }
    for (i = 0; i < len; i++) if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    for (i = 0; i < len; i++) d[i] = d[i] / (peak || 1) * 0.9;
    buffers.applause = b;
    return b;
  }

  /* ------------------------------------------------------------------ */
  /* The tune                                                             */
  /* ------------------------------------------------------------------ */

  // pitch classes: C0 Db1 D2 Eb3 E4 F5 Gb6 G7 Ab8 A9 Bb10 B11
  var QUAL = { maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj6: [0, 4, 7, 9] };
  function C(r, q, b) { return { r: r, q: q, b: b == null ? r : b }; }
  var F_ = C(5, 'maj'), Dm = C(2, 'min'), Bb = C(10, 'maj'), C7 = C(0, 'dom7'), Am = C(9, 'min');
  var FoA = C(5, 'maj', 9), Gm7 = C(7, 'm7');
  var SEC_A = [F_, Dm, Bb, C7, F_, Am, Bb, C7];
  var SEC_B = [Bb, FoA, Gm7, C7, Dm, Am, Bb, C7];
  var FORM = SEC_A.concat(SEC_A, SEC_B, SEC_B);        // A A B B, 32 bars

  // "Second Time Lucky": the house waltz. [midi, beats]. F4 = 65.
  var MEL_A = [
    // F           Dm                    Bb               C7
    [65, 1], [72, 2], [74, 1], [72, 1], [69, 1], [70, 2], [69, 1], [67, 3],
    // F                    Am               Bb                                 C7
    [69, 1], [70, 1], [72, 1], [76, 2], [74, 1], [74, 1], [72, 0.5], [70, 0.5], [69, 1], [72, 3],
    // F           Dm                    Bb               C7
    [65, 1], [72, 2], [74, 1], [76, 1], [77, 1], [77, 2], [74, 1], [72, 2], [70, 1],
    // F           Am               Bb                    C7 (E leads home to F)
    [69, 2], [72, 1], [72, 2], [69, 1], [67, 1], [70, 1], [74, 1], [72, 1], [67, 1], [64, 1]
  ];
  var MEL_B = [
    // Bb                         F/A              Gm7                   C7
    [74, 1.5], [72, 0.5], [70, 1], [72, 2], [69, 1], [70, 1], [74, 1], [77, 1], [76, 3],
    // Dm          Am                    Bb                    C7
    [77, 2], [74, 1], [76, 1], [72, 1], [69, 1], [74, 1], [70, 1], [67, 1], [72, 2], [70, 1]
  ];

  // melody events indexed by form bar: {o: offset in bar (beats), d: beats, m: midi}
  var MEL_BY_BAR = (function () {
    var bars = [], b;
    for (b = 0; b < 32; b++) bars.push([]);
    function lay(notes, startBar) {
      var pos = 0;
      notes.forEach(function (n) {
        var bar = startBar + Math.floor(pos / 3);
        bars[bar].push({ o: pos % 3, d: n[1], m: n[0] });
        pos += n[1];
      });
    }
    lay(MEL_A, 0);
    lay(MEL_B, 16);
    lay(MEL_B, 24);
    return bars;
  })();

  var IN_KEY = { 5: 1, 7: 1, 9: 1, 10: 1, 0: 1, 2: 1, 4: 1 };
  function place(pc, lo) { return lo + (((pc - lo) % 12) + 12) % 12; }
  function chordNotes(ch, T) {
    return QUAL[ch.q].map(function (i) { return place(ch.r + i, 57) + T; })
      .sort(function (a, b) { return a - b; });
  }
  function bassNoteOf(ch, T) { return place(ch.b, 36) + T; }

  /* ------------------------------------------------------------------ */
  /* Band voices                                                          */
  /* ------------------------------------------------------------------ */

  // "oom": triangle + sine an octave down, lowpassed
  function bassNote(t, m, vel, dest, cents) {
    var f = mtof(m), end = t + 0.6;
    var out = gain(0, dest);
    var lp = filt('lowpass', 600, 0.7, out);
    var a = osc('triangle', f, t, end, lp);
    var sub = gain(0.5, lp);
    var b = osc('sine', f / 2, t, end, sub);
    if (cents) { a.detune.setValueAtTime(cents, t); b.detune.setValueAtTime(cents, t); }
    perc(out.gain, t, 0.42 * vel, 0.006, 0.35);
  }

  // "pah": a soft electric-piano-ish stab: two triangles a hair apart per note
  // plus a quiet sine an octave up for the bell, gently lowpassed
  function chordStab(t, notes, vel, dec, dest, cents, sag) {
    var end = t + dec + 0.15;
    var out = gain(0, dest);
    var lp = filt('lowpass', 2200, 0.5, out);
    lp.frequency.setValueAtTime(2200, t);
    lp.frequency.setTargetAtTime(900, t + 0.01, Math.max(0.05, dec * 0.5));
    var each = gain(0.5 / Math.sqrt(notes.length), lp);
    var bell = gain(0.12 / Math.sqrt(notes.length), lp);
    notes.forEach(function (m) {
      [[-5, 'triangle', each, 1], [5, 'triangle', each, 1], [0, 'sine', bell, 2]].forEach(function (v) {
        var f = mtof(m) * v[3];
        if (!nyq(f)) return;
        var o = osc(v[1], f, t, end, v[2]);
        o.detune.setValueAtTime(v[0] + (cents || 0) + rnd(-2, 2), t);
        if (sag) o.detune.linearRampToValueAtTime(v[0] + sag, t + dec);
      });
    });
    perc(out.gain, t, 0.5 * vel, 0.006, dec);
  }

  // brushes on a snare: a soft filtered swish, rolled off above ~4 kHz
  function brush(t, vel, len, dest) {
    var out = gain(0, dest);
    var lp = filt('lowpass', 3800, 0.5, out);
    var bp = filt('bandpass', 1900, 0.6, lp);
    noise('pink', t, t + len + 0.1, bp);
    var g = out.gain, pk = 0.8 * vel;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(pk, t + Math.min(0.03, len * 0.3));
    g.exponentialRampToValueAtTime(0.0001, t + len);
  }

  // home organ: sine + 2nd at 30% + 4th at 8%, delayed vibrato.
  // opts: soft (piano-ish, no vibrato, softer attack), cents, sag
  function organNote(t, f, dur, vel, dest, opts) {
    opts = opts || {};
    var end = t + dur + 0.5;
    var out = gain(0, dest);
    var oscs = [[1, 1], [2, 0.3], [4, 0.08]].filter(function (p) { return nyq(f * p[0]); }).map(function (p) {
      var g = gain(p[1], out);
      var o = osc('sine', f * p[0], t, end, g);
      if (opts.cents) o.detune.setValueAtTime(opts.cents, t);
      if (opts.sag) o.detune.linearRampToValueAtTime((opts.cents || 0) + opts.sag, t + dur);
      return o;
    });
    if (!opts.soft) {
      var lfo = osc('sine', 5.5 + rnd(-0.15, 0.15), t, end);
      var depth = gain(0);
      lfo.connect(depth);
      depth.gain.setValueAtTime(0, t);
      depth.gain.setValueAtTime(0, t + 0.3);
      depth.gain.linearRampToValueAtTime(8, t + 0.6);
      oscs.forEach(function (o) { depth.connect(o.detune); });
    }
    var peak = 0.09 * vel;
    var g = out.gain;
    g.setValueAtTime(0, t);
    if (opts.soft) {
      g.linearRampToValueAtTime(peak, t + 0.045);
      g.setTargetAtTime(peak * 0.3, t + 0.05, Math.max(0.15, dur * 0.6));
    } else {
      g.linearRampToValueAtTime(peak, t + 0.014);
      g.setTargetAtTime(peak * 0.82, t + 0.02, 0.25);
    }
    g.setTargetAtTime(0, t + dur, opts.soft ? 0.12 : 0.05);
  }

  function live(bus) {
    return (targets[bus] > 0.001 || N[bus].gain.value > 0.01) && (targets.band > 0.001 || N.band.gain.value > 0.01);
  }

  /* ------------------------------------------------------------------ */
  /* Scheduler                                                            */
  /* ------------------------------------------------------------------ */

  function schedTick() {
    if (!ctx) return;
    try {
      var t = ctx.currentTime;
      if (S.nextBeat < t - 0.25) S.nextBeat = t + 0.05;   // tab was asleep: resync, don't machine-gun
      var guard = 0;
      while (S.nextBeat < t + LOOKAHEAD && guard++ < 16) scheduleBeat(S.nextBeat);
      if (S.nextCutlery < t + LOOKAHEAD) {
        var ct = Math.max(S.nextCutlery, t + 0.01);
        if (live('murmur')) cutleryTick(ct);
        S.nextCutlery = ct + rnd(2, 6);
      }
    } catch (e) { warn(e); }
  }

  function scheduleBeat(t) {
    var target = (mode === 'book' ? BOOK_BPM : BASE_BPM) + S.push;
    S.bpm += (target - S.bpm) * 0.4;                    // ease towards the push
    if (Math.abs(target - S.bpm) < 0.05) S.bpm = target;
    var d = 60 / S.bpm;
    if (S.pendingTranspose !== null) { S.transpose = S.pendingTranspose; S.pendingTranspose = null; }

    if (S.stinger) {
      playStingerBeat(t, d);
    } else if (!S.stopped) {
      playFormBeat(t, d);
      S.beat++;
      if (S.beat > 2) { S.beat = 0; S.bar = (S.bar + 1) % FORM.length; }
    }
    S.nextBeat = t + d;
  }

  function hum() { return rnd(-0.006, 0.006); }

  function playFormBeat(t, d) {
    var ch = FORM[S.bar], T = S.transpose;
    if (live('brush')) {
      // brushed waltz: a light tap on 1, longer sweeps on 2 and 3
      if (S.beat === 0) brush(t + hum(), 0.55, 0.07, N.brush);
      else brush(t + hum() - 0.02, S.beat === 1 ? 0.8 : 0.6, d * 0.55, N.brush);
    }
    if (S.beat === 0) {
      if (live('bass')) bassNote(t + hum(), bassNoteOf(ch, T), rnd(0.92, 1), N.bass);
      if (S.grace) { playGrace(t, d, ch, T, S.grace); S.grace = null; }
    } else if (live('chord')) {
      // Viennese lilt: beat 2 a touch early, beat 3 a touch softer
      chordStab(t + hum() + (S.beat === 1 ? -0.012 : 0), chordNotes(ch, T), S.beat === 1 ? 1 : 0.78, 0.18, N.chord);
    }
    if (live('mel')) {
      var soft = mode === 'book';
      MEL_BY_BAR[S.bar].forEach(function (e) {
        if (Math.floor(e.o) !== S.beat) return;
        var o = e.o;
        if (o % 1 === 0.5) o += 0.08;          // swung off-beat
        else if (o === 1) o += 0.03;           // lazy second beat
        var vel = (e.o === 0 ? 1 : 0.84) * rnd(0.95, 1.03);
        organNote(t + (o - S.beat) * d + hum(), mtof(e.m + T), e.d * d * 0.93, vel, N.mel, { soft: soft });
      });
    }
  }

  function playGrace(t, d, ch, T, kind) {
    if (kind === 'glare') {
      // flat 6 sliding onto 5: a raised eyebrow from the keyboard
      organNote(t, mtof(73 + T), d * 0.45, 0.8, N.grace);
      organNote(t + d * 0.5, mtof(72 + T), d * 0.6, 0.7, N.grace);
    } else {
      var target = place(ch.r + QUAL[ch.q][1], 72);
      var up = target + 1;
      if (!IN_KEY[up % 12]) up = target + 2;
      organNote(t - 0.07, mtof(up + T), 0.07, 0.6, N.grace);
      organNote(t, mtof(target + T), d * 0.9, 0.85, N.grace);
    }
  }

  function playStingerBeat(t, d) {
    var s = S.stinger, i = s.i, T = S.transpose, out = N.sting;
    var Fn = chordNotes(F_, T), C7n = chordNotes(C7, T);
    if (s.kind === 'tag') {
      if (i === 0) {
        bassNote(t, bassNoteOf(C7, T), 1, out);
        chordStab(t, C7n, 1, 0.2, out);
        organNote(t, mtof(72 + T), d * 0.95, 1, out);
      } else if (i === 1) {
        chordStab(t - 0.012, C7n, 0.85, 0.2, out);
        organNote(t, mtof(70 + T), d * 0.45, 0.9, out);
        organNote(t + d * 0.58, mtof(67 + T), d * 0.4, 0.85, out);
      } else {
        bassNote(t, bassNoteOf(F_, T), 1, out);
        bassNote(t, bassNoteOf(F_, T) - 12, 0.6, out);
        chordStab(t, Fn, 1, 1.1, out);
        organNote(t, mtof(69 + T), d * 2.2, 1, out);
        organNote(t, mtof(77 + T), d * 2.2, 0.55, out);
      }
    } else if (s.kind === 'won') {
      var F6 = chordNotes(C(5, 'maj6'), T).map(function (m) { return m + 12; });
      if (i === 0) {
        // "ta-" (a pickup pair on the dominant)
        bassNote(t, bassNoteOf(C7, T), 1, out);
        chordStab(t, C7n.map(function (m) { return m + 12; }), 1, 0.12, out);
        organNote(t, mtof(72 + T), d * 0.35, 1, out);
        chordStab(t + d * 0.55, C7n.map(function (m) { return m + 12; }), 1, 0.12, out);
        organNote(t + d * 0.55, mtof(76 + T), d * 0.35, 1, out);
      } else if (i === 1) {
        // "-daa!" big F6, held, with a cymbal
        bassNote(t, bassNoteOf(F_, T), 1.1, out);
        bassNote(t, bassNoteOf(F_, T) - 12, 0.8, out);
        chordStab(t, F6, 1.2, 2.6, out);
        [77, 81, 84].forEach(function (m, k) { organNote(t + k * 0.012, mtof(m + T), d * 4.2, k ? 0.6 : 1, out); });
        cymbal(t);
      } else if (i === 3 || i === 4) {
        chordStab(t, F6, 0.5, 0.25, out);
      } else if (i === 5) {
        bassNote(t, bassNoteOf(F_, T), 1, out);
        chordStab(t, F6, 0.9, 0.5, out);
      }
    }
    s.i++;
    if (s.i >= s.len) { S.stinger = null; S.bar = 0; S.beat = 0; }
  }

  /* ------------------------------------------------------------------ */
  /* SFX building blocks                                                  */
  /* ------------------------------------------------------------------ */

  // a voiced formant burst: the basic unit of every laugh
  function voiced(t, o) {
    var dur = o.dur, end = t + dur + 0.4;
    var into = gain(1, o.dest || N.sfx);
    if (o.am) {
      // amplitude-modulate for "ha-ha-ha"
      var amg = gain(0.5, into);
      var lfo = osc('sine', o.am, t, end);
      var lg = gain(0.5, null);
      lfo.connect(lg); lg.connect(amg.gain);
      into = amg;
    }
    var envNode = gain(0, into);
    var b1 = filt('bandpass', o.f1, o.q1 || 5, envNode);
    var b2 = filt('bandpass', o.f2, o.q2 || 7, null);
    b2.connect(gain(0.6, envNode));
    if (o.f1End) glide(b1.frequency, o.f1, o.f1End, t, dur);
    if (o.f2End) glide(b2.frequency, o.f2, o.f2End, t, dur);
    var src = gain(1);
    src.connect(b1); src.connect(b2);
    var s = osc('sawtooth', o.p0, t, end, gain(1 - (o.nz || 0.2), src));
    s.frequency.exponentialRampToValueAtTime(o.p1 || o.p0, t + dur);
    if (o.warble) {
      var w = osc('sine', o.warble, t, end);
      var wg = gain(o.warbleDepth || 80);
      w.connect(wg); wg.connect(s.detune);
    }
    noise('white', t, end, gain((o.nz || 0.2) * 0.6, src));
    var g = envNode.gain, att = o.att || 0.012;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(o.g, 0.001), t + att);
    g.setTargetAtTime(0.0001, t + Math.max(att, o.hold != null ? o.hold : dur * 0.4), dur * 0.22);
    return envNode;
  }

  var VOWELS = [[700, 1200], [800, 1300], [550, 1700], [650, 1100], [600, 1500]];

  function glassPing(t, f, dec, g, dest) {
    var out = gain(1, dest || N.sfx);
    [[1, 1, 1], [1.0025, 0.5, 1], [2.76, 0.32, 0.6], [5.4, 0.12, 0.35]].forEach(function (p) {
      if (!nyq(f * p[0])) return;
      var pg = gain(0, out);
      osc('sine', f * p[0], t, t + dec * p[2] + 0.1, pg);
      perc(pg.gain, t, g * p[1], 0.002, dec * p[2]);
    });
    var click = gain(0, out);
    noise('white', t, t + 0.02, filt('highpass', 5000, 0.7, click));
    perc(click.gain, t, g * 0.25, 0.001, 0.008);
  }

  function noiseHit(t, o) {
    var out = gain(0, o.dest || N.sfx);
    var f = filt(o.type || 'bandpass', o.f, o.q != null ? o.q : 1, out);
    if (o.fEnd) glide(f.frequency, o.f, o.fEnd, t, o.dur);
    noise(o.kind || 'white', t, t + (o.att || 0.003) + o.dur + 0.05, f);
    perc(out.gain, t, o.g, o.att || 0.003, o.dur);
    return out;
  }

  function toneHit(t, o) {
    var out = gain(0, o.dest || N.sfx);
    var s = osc(o.type || 'sine', o.f, t, t + o.dur + 0.1, out);
    if (o.fEnd) glide(s.frequency, o.f, o.fEnd, t, o.dur);
    perc(out.gain, t, o.g, o.att || 0.003, o.dur);
    return s;
  }

  function thump(t, g) {
    toneHit(t, { f: 140, fEnd: 70, dur: 0.08, g: g });
    noiseHit(t, { type: 'lowpass', f: 300, q: 0.7, dur: 0.03, g: g * 0.25 });
  }

  function penStroke(t, dur, intensity) {
    var cur = t, endT = t + dur;
    while (cur < endT) {
      var len = Math.min(rnd(0.025, 0.07), endT - cur + 0.01);
      var f = rnd(1600, 2800);   // nib on card: papery, not hissy
      noiseHit(cur, { kind: 'pink', f: f, fEnd: f * rnd(0.85, 1.15), q: rnd(2.5, 4), dur: len, att: 0.006, g: rnd(1.0, 1.6) * intensity });
      cur += len + rnd(0.006, 0.03);
    }
  }

  function crowdLaugh(t, scale) {
    scale = scale || 1;
    for (var i = 0; i < 12; i++) {
      var st = t + Math.pow(Math.random(), 1.5) * 0.3;
      var dur = rnd(0.3, 0.8 - (st - t));
      var p = rnd(130, 330), v = pick(VOWELS);
      voiced(st, { p0: p, p1: p * rnd(0.75, 0.9), dur: dur, f1: v[0], f2: v[1], q1: 4, q2: 6,
        g: rnd(0.25, 0.5) * scale, nz: 0.35, am: rnd(4.5, 7.5), att: 0.03, hold: dur * 0.3 });
    }
  }

  function ooh(t) {
    for (var i = 0; i < 7; i++) {
      var p = rnd(110, 250), st = t + rnd(0, 0.08);
      voiced(st, { p0: p, p1: p * rnd(1.1, 1.25), dur: 0.6, f1: 380, f1End: 450, f2: 800, f2End: 900,
        q1: 4, q2: 5, g: rnd(0.25, 0.4), nz: 0.3, att: 0.12, hold: 0.25 });
    }
  }

  function cymbal(t) {
    noiseHit(t, { type: 'highpass', f: 8000, q: 0.7, dur: 1.2, att: 0.003, g: 0.14, dest: N.sting });
    noiseHit(t, { f: 11000, q: 2, dur: 0.6, att: 0.002, g: 0.06, dest: N.sting });
  }

  function cutleryTick(t) {
    var f = rnd(2800, 6000);
    noiseHit(t, { f: f, q: 12, dur: rnd(0.02, 0.05), g: rnd(0.012, 0.03), dest: N.murmur });
    if (Math.random() < 0.4) noiseHit(t + rnd(0.05, 0.12), { f: f * rnd(0.9, 1.1), q: 12, dur: 0.03, g: rnd(0.008, 0.02), dest: N.murmur });
  }

  function smash(t) {
    noiseHit(t, { type: 'highpass', f: 900, q: 0.7, dur: 0.45, att: 0.002, g: 0.7 });
    noiseHit(t, { type: 'lowpass', f: 1500, q: 0.7, dur: 0.15, att: 0.002, g: 0.5 });
    toneHit(t, { f: 160, fEnd: 60, dur: 0.1, g: 0.35 });
    for (var i = 0; i < 4; i++) {
      var st = t + rnd(0.005, 0.16), f = rnd(3200, 7000);
      [[1, 1], [1.53, 0.5], [2.31, 0.3]].forEach(function (p) {
        if (nyq(f * p[0])) toneHit(st, { f: f * p[0], dur: rnd(0.25, 0.5), g: 0.09 * p[1], att: 0.001 });
      });
    }
    for (var k = 0; k < 7; k++) noiseHit(t + rnd(0.15, 0.7), { f: rnd(4000, 8000), q: 10, dur: 0.03, g: rnd(0.04, 0.12) });
  }

  /* ------------------------------------------------------------------ */
  /* The SFX table                                                        */
  /* ------------------------------------------------------------------ */

  var SFX = {
    pen: function (t, dur) { penStroke(t, typeof dur === 'number' && dur > 0 ? Math.min(dur, 6) : 0.5, 1); },
    crossout: function (t) { penStroke(t, 0.38, 1.4); penStroke(t + 0.48, 0.38, 1.4); },
    pickup: function (t) {
      noiseHit(t, { kind: 'pink', f: 1300, fEnd: 2300, q: 1.4, dur: 0.09, att: 0.015, g: 1.0 });
    },
    drop: function (t) {
      thump(t, 0.75);
      noiseHit(t + 0.012, { f: 650, fEnd: 520, q: 3, dur: 0.12, att: 0.01, g: 0.22 });
    },
    swap: function (t) {
      SFX.drop(t); SFX.drop(t + 0.07);
      toneHit(t + 0.17, { f: 2000, dur: 0.012, g: 0.12, att: 0.001 });
      noiseHit(t + 0.17, { f: 2000, q: 6, dur: 0.012, g: 0.18, att: 0.001 });
    },
    dropBar: function (t) { thump(t, 0.4); },
    hover: function (t) {
      noiseHit(t, { kind: 'pink', f: 2200, fEnd: 1800, q: 1.5, dur: 0.04, att: 0.008, g: 0.16 });
    },
    heh: function (t) {
      var p = rnd(200, 240);
      [0, 0.09].forEach(function (o, k) {
        voiced(t + o, { p0: p * (1 + k * 0.04), p1: p * 0.92, dur: 0.06, f1: 700, f2: 1200, g: 0.9, nz: 0.5, att: 0.006, hold: 0.025 });
      });
    },
    hmph: function (t) {
      var out = gain(0, N.sfx);
      var lp = filt('lowpass', 400, 1.2, out);
      var s = osc('sawtooth', 115, t, t + 0.25, lp);
      s.frequency.exponentialRampToValueAtTime(98, t + 0.12);
      noise('pink', t, t + 0.2, gain(0.15, filt('bandpass', 350, 1, out)));
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
      out.gain.setTargetAtTime(0.0001, t + 0.09, 0.03);
    },
    glass: function (t) {
      var f = 1320 * Math.pow(2, semis() / 12);
      glassPing(t, f, 0.9, 0.3);
      glassPing(t + 0.18, f, 0.9, 0.26);
    },
    tick: function (t) {
      toneHit(t, { f: 2400, dur: 0.015, g: 0.1, att: 0.001 });
      noiseHit(t, { f: 2400, q: 5, dur: 0.015, g: 0.2, att: 0.001 });
    },
    chuckle: function (t) {
      var p = rnd(170, 210);
      [0, 0.11, 0.22].forEach(function (o, k) {
        var v = VOWELS[k % 2];
        voiced(t + o, { p0: p * (1 + k * 0.09), p1: p * (0.95 + k * 0.09), dur: 0.075, f1: v[0], f2: v[1], g: 0.8, nz: 0.3, att: 0.008, hold: 0.03 });
      });
    },
    guffaw: function (t) {
      voiced(t, { p0: 150, p1: 125, dur: 0.24, f1: 750, f2: 1200, g: 0.75, nz: 0.25, att: 0.015, hold: 0.12 });
      voiced(t + 0.3, { p0: 165, p1: 118, dur: 0.32, f1: 800, f2: 1250, g: 1.15, nz: 0.25, att: 0.015, hold: 0.16 });
    },
    cackle: function (t) {
      for (var k = 0; k < 5; k++) {
        voiced(t + k * 0.075, { p0: 520 - k * 12, p1: 470 - k * 12, dur: 0.05, f1: 1600, f2: 2700, q1: 6, q2: 8,
          g: 0.75 - k * 0.08, nz: 0.2, warble: 11, warbleDepth: 110, att: 0.005, hold: 0.02 });
      }
    },
    sob: function (t) {
      var out = gain(0, N.sfx);
      var s = osc('sine', 620, t, t + 0.55, out);
      var h = osc('sine', 1240, t, t + 0.55, gain(0.15, out));
      var v = osc('sine', 9, t, t + 0.55);
      var vg = gain(60); v.connect(vg); vg.connect(s.detune); vg.connect(h.detune);
      s.frequency.setValueAtTime(620, t); s.frequency.linearRampToValueAtTime(560, t + 0.4);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.22, t + 0.04);
      out.gain.setValueAtTime(0.22, t + 0.3);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      crowdLaugh(t + 0.12, 1.1);
    },
    psst: function (t) {
      noiseHit(t, { type: 'lowpass', f: 900, q: 0.7, dur: 0.008, g: 0.15, att: 0.001 });
      noiseHit(t + 0.015, { f: 3000, q: 1.2, dur: 0.135, att: 0.03, g: 0.24 });
    },
    shout: function (t) {
      var out = gain(0, N.sfx);
      var bp = filt('bandpass', 900, 2, out);
      var s = osc('sawtooth', 170, t, t + 0.2, bp);
      s.frequency.linearRampToValueAtTime(195, t + 0.04);
      s.frequency.linearRampToValueAtTime(165, t + 0.12);
      perc(out.gain, t, 0.9, 0.01, 0.11);
      ooh(t + 0.14);
    },
    gavel: function (t) {
      [0, 0.14, 0.28].forEach(function (o) {
        toneHit(t + o, { f: 220, fEnd: 90, dur: 0.05, g: 0.6, att: 0.001 });
        noiseHit(t + o, { f: 1200, q: 2, dur: 0.012, g: 0.25, att: 0.001 });
      });
    },
    sigh: function (t) {
      var out = gain(0, N.sfx);
      var s = osc('sine', 700, t, t + 0.6, out);
      glide(s.frequency, 700, 300, t, 0.5);
      var v = osc('sine', 6, t, t + 0.6), vg = gain(20); v.connect(vg); vg.connect(s.detune);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
      out.gain.setValueAtTime(0.2, t + 0.38);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    },
    cough: function (t) {
      [[0, 0.1, 0.8], [0.16, 0.08, 0.55]].forEach(function (p) {
        noiseHit(t + p[0], { f: 300, q: 1.2, dur: p[1], att: 0.006, g: p[2] * 1.8 });
        noiseHit(t + p[0], { f: 1100, q: 1.5, dur: p[1] * 0.6, att: 0.004, g: p[2] * 0.2 });
      });
    },
    clink: function (t) {
      var f = rnd(2700, 3100);
      glassPing(t, f, 0.35, 0.16);
      noiseHit(t, { f: f * 1.6, q: 8, dur: 0.02, g: 0.1, att: 0.001 });
    },
    aww: function (t) {
      noiseHit(t, { kind: 'pink', f: 900, fEnd: 600, q: 3, dur: 1.0, att: 0.18, g: 0.35 });
      for (var i = 0; i < 6; i++) {
        var p = rnd(150, 290);
        voiced(t + rnd(0, 0.12), { p0: p, p1: p * 0.82, dur: 1.0, f1: 900, f1End: 600, f2: 1400, f2End: 1000,
          q1: 4, q2: 5, g: rnd(0.2, 0.32), nz: 0.5, att: 0.2, hold: 0.5 });
      }
    },
    organ: function (t) {
      var T = semis();
      [65, 69, 72, 79].forEach(function (m, k) { organNote(t + k * 0.01, mtof(m + T), 1.2, 0.75, N.sfx); });
    },
    crowdLaugh: function (t) { crowdLaugh(t, 1); },
    clatter: function (t) {
      for (var i = 0; i < 6; i++) {
        var st = t + i * 0.06 + rnd(0, 0.05), f = rnd(3000, 6000);
        noiseHit(st, { f: f, q: 14, dur: rnd(0.03, 0.07), g: rnd(0.5, 0.8), att: 0.001 });
        toneHit(st, { f: f, dur: 0.08, g: 0.06, att: 0.001 });
      }
    },
    cork: function (t) {
      toneHit(t, { f: 400, fEnd: 80, dur: 0.04, g: 0.6, att: 0.001 });
      noiseHit(t, { type: 'highpass', f: 2000, q: 0.7, dur: 0.004, g: 0.4, att: 0.0005 });
    },
    stamp: function (t) {
      toneHit(t, { f: 110, fEnd: 45, dur: 0.15, g: 0.8, att: 0.002 });
      noiseHit(t, { type: 'lowpass', f: 500, q: 0.7, dur: 0.06, g: 0.5, att: 0.001 });
      noiseHit(t, { f: 1500, q: 1, dur: 0.03, g: 0.2, att: 0.001 });
    },
    applause: function (t) {
      var src = ctx.createBufferSource();
      src.buffer = applauseBuffer();
      var out = gain(1.3, N.sfx);
      src.connect(filt('bandpass', 1800, 0.7, out));
      src.start(t);
      var bed = gain(0, N.sfx);
      noise('pink', t, t + 1.7, filt('bandpass', 1800, 0.9, bed));
      bed.gain.setValueAtTime(0, t);
      bed.gain.linearRampToValueAtTime(0.25, t + 0.35);
      bed.gain.setValueAtTime(0.25, t + 0.6);
      bed.gain.setTargetAtTime(0, t + 0.6, 0.3);
    },
    smash: function (t) { smash(t); },

    /* --- v2: tricks, twists, troublemakers. All noise is pink, bandpassed. --- */
    // Lazy Susan: a wooden turntable creak (stick-slip grains speeding up, then slowing), then a small glass ping
    susan: function (t) {
      var cur = t, gap = 0.05, k = 0;
      while (cur < t + 0.6) {
        var f = rnd(520, 760) * (1 + k * 0.012);
        noiseHit(cur, { kind: 'pink', f: f, q: 7, dur: 0.018, att: 0.002, g: rnd(0.9, 1.3) });
        toneHit(cur, { type: 'triangle', f: f * 0.5, dur: 0.02, g: 0.05, att: 0.001 });
        k++;
        cur += gap * rnd(0.85, 1.15);
        gap = cur < t + 0.3 ? Math.max(0.022, gap * 0.85) : gap * 1.18;
      }
      var p = t + 0.68, pf = 2093 * Math.pow(2, semis() / 12);
      [[1, 1, 1], [2.76, 0.1, 0.4]].forEach(function (h) {
        if (nyq(pf * h[0])) toneHit(p, { f: pf * h[0], dur: 0.45 * h[2], g: 0.1 * h[1], att: 0.002 });
      });
    },
    // a trick fires: a pencil tick mark, short down then a longer flick up
    trick: function (t) {
      noiseHit(t, { kind: 'pink', f: 1700, q: 4, dur: 0.02, att: 0.003, g: 1.2 });
      noiseHit(t + 0.035, { kind: 'pink', f: 2100, fEnd: 2500, q: 3.5, dur: 0.06, att: 0.006, g: 1.0 });
      toneHit(t, { f: 1500, dur: 0.012, g: 0.04, att: 0.001 });
    },
    // a late arrival: the function-room door, the latch, a coat coming off
    late: function (t) {
      toneHit(t, { f: 95, fEnd: 52, dur: 0.18, g: 0.7, att: 0.004 });
      noiseHit(t, { kind: 'pink', type: 'lowpass', f: 420, q: 0.7, dur: 0.09, g: 0.9, att: 0.002 });
      noiseHit(t + 0.06, { kind: 'pink', f: 1400, q: 5, dur: 0.015, g: 0.5, att: 0.001 });
      toneHit(t + 0.06, { type: 'triangle', f: 900, dur: 0.03, g: 0.08, att: 0.001 });
      for (var i = 0; i < 7; i++) {
        var st = t + 0.3 + i * rnd(0.05, 0.09), f = rnd(1000, 2200);
        noiseHit(st, { kind: 'pink', f: f, fEnd: f * rnd(0.7, 1.3), q: 1.6, dur: rnd(0.05, 0.12), att: 0.02, g: rnd(0.35, 0.6) });
      }
    },
    // Great-Uncle Ron nods off: a rattly inhale and a soft "pfff"
    snore: function (t) {
      var out = gain(0, N.sfx);
      var lp = filt('lowpass', 380, 1.5, out);
      var s = osc('sawtooth', 38, t, t + 0.9, lp);
      s.frequency.linearRampToValueAtTime(46, t + 0.7);
      noise('pink', t, t + 0.9, gain(0.5, filt('bandpass', 520, 2, out)));
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.32, t + 0.45);
      out.gain.setValueAtTime(0.32, t + 0.6);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
      noiseHit(t + 0.9, { kind: 'pink', f: 850, fEnd: 600, q: 1.8, dur: 0.35, att: 0.05, g: 0.4 });
    },
    // Neil's camera: shutter, mirror slap, a tiny wind-on whirr
    shutter: function (t) {
      [0, 0.055].forEach(function (o, k) {
        noiseHit(t + o, { kind: 'pink', f: k ? 1800 : 2600, q: 4, dur: 0.014, g: k ? 1.4 : 1.7, att: 0.001 });
        toneHit(t + o, { f: k ? 700 : 1100, fEnd: k ? 400 : 700, dur: 0.02, g: 0.18, att: 0.001 });
      });
      var out = gain(0, N.sfx);
      var w = osc('sawtooth', 260, t + 0.12, t + 0.4, filt('bandpass', 1200, 3, out));
      w.frequency.linearRampToValueAtTime(220, t + 0.38);
      out.gain.setValueAtTime(0.0001, t + 0.12);
      out.gain.exponentialRampToValueAtTime(0.05, t + 0.15);
      out.gain.setValueAtTime(0.05, t + 0.32);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    },
    // Auntie Val: "tut tut" (two tongue clicks)
    tut: function (t) {
      [0, 0.17].forEach(function (o, k) {
        noiseHit(t + o, { kind: 'pink', f: 2000, q: 6, dur: 0.01, g: 1.1 - k * 0.2, att: 0.001 });
        toneHit(t + o, { f: 1300, fEnd: 900, dur: 0.018, g: 0.14, att: 0.001 });
        toneHit(t + o, { f: 260, fEnd: 180, dur: 0.03, g: 0.12, att: 0.002 });
      });
    },
    // sweethearts apart: a small huff through the nose
    sulk: function (t) {
      noiseHit(t, { kind: 'pink', f: 650, fEnd: 480, q: 1.6, dur: 0.22, att: 0.03, g: 0.7 });
      var out = gain(0, N.sfx);
      var s = osc('triangle', 180, t, t + 0.3, filt('lowpass', 500, 0.8, out));
      s.frequency.exponentialRampToValueAtTime(140, t + 0.2);
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      out.gain.setTargetAtTime(0.0001, t + 0.1, 0.04);
    },
    // a relationship revealed: pencil scritch, then the table goes "ooh"
    reveal: function (t) {
      penStroke(t, 0.32, 0.9);
      ooh(t + 0.3);
    }
  };

  /* ------------------------------------------------------------------ */
  /* Graph                                                                */
  /* ------------------------------------------------------------------ */

  var MODES = {
    // the band plays softer while you seat people; murmur bus gain is relative to
    // an already very quiet bed (see build), so it always sits >20 dB under the band
    seating: { murmur: 1,     bass: 0.7,  chord: 0.65, mel: 0.45, brush: 0.7, band: 1 },
    resolve: { murmur: 0.5,   bass: 1,    chord: 1,    mel: 1,    brush: 1,   band: 1 },
    book:    { murmur: 0,     bass: 0,    chord: 0,    mel: 0.55, brush: 0,   band: 1 },
    silent:  { murmur: 0,     bass: 0,    chord: 0,    mel: 0,    brush: 0,   band: 0 }
  };

  function applyMode(tc) {
    var m = MODES[mode], t = ctx.currentTime;
    Object.keys(m).forEach(function (k) {
      targets[k] = m[k];
      N[k].gain.cancelScheduledValues(t);
      N[k].gain.setValueAtTime(N[k].gain.value, t);
      N[k].gain.setTargetAtTime(m[k], t, tc);
    });
  }

  function build() {
    buffers.white = makeNoise('white', 2);
    buffers.pink = makeNoise('pink', 3);
    buffers.brown = makeNoise('brown', 7);

    N.master = gain(muted ? 0 : MASTER, ctx.destination);
    N.meter = ctx.createAnalyser();
    N.meter.fftSize = 2048;
    N.master.connect(N.meter);
    N.comp = ctx.createDynamicsCompressor();
    N.comp.threshold.value = -18;
    N.comp.ratio.value = 3;
    N.comp.knee.value = 6;
    N.comp.attack.value = 0.008;
    N.comp.release.value = 0.25;
    N.comp.connect(N.master);
    N.duck = gain(1, N.comp);
    N.mix = gain(1, N.duck);

    // the room: one shared feedback delay, 18% wet
    var send = gain(0.18, null);
    var dl = ctx.createDelay(1);
    dl.delayTime.value = 0.09;
    var lp = filt('lowpass', 2500, 0.5, N.duck);
    var fb = gain(0.25, dl);
    N.mix.connect(send); send.connect(dl); dl.connect(lp); lp.connect(fb);

    N.band = gain(0, N.mix);
    N.bass = gain(0, N.band);
    N.chord = gain(0, N.band);
    N.mel = gain(0, N.band);
    N.grace = gain(0.8, N.band);
    N.sting = gain(1, N.band);
    N.murmur = gain(0, N.mix);
    N.sfx = gain(1, N.mix);
    N.brush = gain(0, N.band);

    // murmur: brown noise, bandpassed, breathing on two slow LFOs
    var t = ctx.currentTime;
    var dark = filt('lowpass', 1400, 0.5, N.murmur);   // far away: no hiss
    var bp = filt('bandpass', 480, 0.9, null);
    var am = gain(0.55, dark);
    var src = ctx.createBufferSource();
    src.buffer = buffers.brown; src.loop = true;
    src.connect(bp);
    var lvl = gain(0.045, am);
    bp.connect(lvl);
    [[0.13, 0.25], [0.31, 0.17]].forEach(function (p) {
      var l = ctx.createOscillator(); l.frequency.value = p[0];
      var lg = gain(p[1] * 0.55, am.gain); l.connect(lg); l.start(t);
    });
    src.start(t);
    // a faint upper "babble" band so it reads as people, not traffic
    var src2 = ctx.createBufferSource();
    src2.buffer = buffers.pink; src2.loop = true;
    var bp2 = filt('bandpass', 1100, 1.6, null);
    var am2 = gain(0.5, dark);
    src2.connect(bp2); bp2.connect(gain(0.008, am2));
    [[0.23, 0.2], [0.071, 0.2]].forEach(function (p) {
      var l = ctx.createOscillator(); l.frequency.value = p[0];
      var lg = gain(p[1] * 0.5, am2.gain); l.connect(lg); l.start(t);
    });
    src2.start(t, 1.3);

    S.nextBeat = t + 0.1;
    S.nextCutlery = t + rnd(1, 3);
    applyMode(0.6);
    S.timer = setInterval(schedTick, TICK_MS);
    schedTick();
  }

  function warn(e) { try { console.warn('[PCAudio]', e); } catch (x) { /* */ } }

  function guard(fn, fallback) {
    return function () {
      if (!ctx) return fallback;
      try { return fn.apply(null, arguments); } catch (e) { warn(e); return fallback; }
    };
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                           */
  /* ------------------------------------------------------------------ */

  var API = {
    init: function () {
      try {
        if (ctx) {
          if (ctx.state === 'suspended') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
          return;
        }
        if (!AC) return;
        ctx = new AC();
        if (ctx.state === 'suspended') { var q = ctx.resume(); if (q && q.catch) q.catch(function () {}); }
        build();
      } catch (e) {
        warn(e);
        try { if (S.timer) clearInterval(S.timer); } catch (x) { /* */ }
        ctx = null;
      }
    },

    setMode: function (m) {
      try {
        if (!MODES[m]) return;
        var changed = m !== mode;
        mode = m;
        if (!ctx) return;
        if (changed) S.stopped = false;
        applyMode(m === 'resolve' ? 0.25 : 0.45);
      } catch (e) { warn(e); }
    },

    resetCourse: guard(function () {
      S.push = 0;
      S.transpose = 0;
      S.pendingTranspose = null;
      S.stopped = false;
    }),

    pushTempo: guard(function () { S.push = Math.min(MAX_PUSH, S.push + 1); }),

    keyChange: guard(function () {
      S.pendingTranspose = Math.min(MAX_TRANSPOSE, semis() + 1);
    }),

    bank: guard(function (index, times) {
      var n = Math.max(0, Math.floor(Number(index) || 0)), t = now();
      var T = semis();
      function ladder(k) {
        var SC = [0, 2, 4, 5, 7, 9, 11], base = 77;
        if (k < 14) return [base + 12 * Math.floor(k / 7) + SC[k % 7]];
        var j = k - 14, wraps = 1 + Math.floor(j / 7), m = base + 12 + SC[j % 7];
        var out = [m, m + 7];
        if (wraps >= 2) out.push(m + 12);
        return out;
      }
      function ping(at, k) {
        ladder(k).forEach(function (m, i) {
          glassPing(at + i * 0.008, mtof(m + T), 0.5, i ? 0.13 : 0.22);
        });
      }
      ping(t, n);
      if (times === 2) { ping(t + 0.06, n + 1); SFX.cackle(t + 0.11); }
    }),

    sfx: guard(function (name, arg) {
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(SFX, name)) return;   // unknown names no-op
      SFX[name](now(), arg);
    }),

    feudSilence: guard(function () {
      var t = ctx.currentTime, g = N.duck.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.0001, t + 0.015);
      g.setValueAtTime(0.0001, t + 0.2);
      g.linearRampToValueAtTime(1, t + 0.23);
      SFX.cough(t + 0.24);
      SFX.clink(t + 0.62);
    }),

    grace: guard(function (kind) {
      S.grace = kind === 'glare' ? 'glare' : 'grin';
    }),

    tag: guard(function () {
      S.stopped = false;
      S.stinger = { kind: 'tag', i: 0, len: 3 };
    }),

    weddingWon: guard(function () {
      S.stopped = false;
      S.stinger = { kind: 'won', i: 0, len: 6 };
    }),

    runLost: guard(function () {
      S.stopped = true;
      S.stinger = null;
      var t = now() + 0.02, T = S.transpose;
      var dim = [64, 67, 70, 73].map(function (m) { return m + T; });   // E dim7: the band loses its nerve
      chordStab(t, dim.map(function (m) { return m - 12; }), 1.2, 2.2, N.sfx, -30, -60);
      dim.forEach(function (m, k) { organNote(t + k * 0.015, mtof(m), 1.6, 0.7, N.sfx, { soft: true, cents: -30, sag: -40 }); });
      bassNote(t, 40 + T, 1, N.sfx, -30);
      smash(t + 0.12);
    }),

    toggleMute: function () {
      try {
        muted = !muted;
        try { window.localStorage.setItem(STORE_KEY, muted ? '1' : '0'); } catch (e) { /* */ }
        if (ctx) {
          var t = ctx.currentTime, g = N.master.gain;
          g.cancelScheduledValues(t);
          g.setValueAtTime(g.value, t);
          g.setTargetAtTime(muted ? 0 : MASTER, t, 0.04);
        }
      } catch (e) { warn(e); }
      return muted;
    },

    isMuted: function () { return muted; },

    // debugging aids for the audition page (not part of the game contract)
    _state: function () {
      return { ready: !!ctx, ctxState: ctx ? ctx.state : 'none', mode: mode, bpm: Math.round(S.bpm * 10) / 10,
        push: S.push, transpose: semis(), bar: S.bar, beat: S.beat, stopped: S.stopped, muted: muted };
    },
    _meter: function () {
      if (!ctx) return -Infinity;
      try {
        var a = new Float32Array(N.meter.fftSize), s = 0;
        N.meter.getFloatTimeDomainData(a);
        for (var i = 0; i < a.length; i++) s += a[i] * a[i];
        return 10 * Math.log10(s / a.length + 1e-12);
      } catch (e) { return -Infinity; }
    }
  };

  window.PCAudio = API;
})();
