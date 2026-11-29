/* Place Cards: profile.js — what the planner remembers between runs.
 *
 * Usage (window.PCProfile; also module.exports under node):
 *   var p = PCProfile.load();        // always returns a full profile object (defaults filled in)
 *   p.runs++; PCProfile.save(p);     // save(p) writes it; returns true if it reached localStorage
 *   PCProfile.unlock(['carol']);     // adds ids to unlocked, saves, returns only the ids that were new
 *   PCProfile.seenNote('n1');        // true if red-pencil note n1 was already shown on this profile
 *   PCProfile.markNoteSeen('n1');    // records it and saves
 *   PCProfile.reset();               // wipes back to defaults (dev / "forget me"), returns the fresh profile
 * Storage: localStorage key 'placecards.v2'. Every access is wrapped in try/catch; with storage
 * unavailable (private mode, file://, quota) it keeps an in-memory copy so the game still works.
 * Helpers operate on the cached profile from the last load()/save(); load() returns a copy each call.
 */
(function (root) {
  'use strict';

  var KEY = 'placecards.v2';
  var mem = null;          // in-memory copy, also the fallback when storage is unavailable

  function defaults() {
    return { v: 2, runs: 0, wins: 0, bestWedding: 0, unlocked: [], notesSeen: [], firstRunDone: false, discoveredEver: 0 };
  }
  function num(x, d) { return typeof x === 'number' && isFinite(x) && x >= 0 ? Math.floor(x) : d; }
  function ids(a) {
    if (!Array.isArray(a)) return [];
    var out = [];
    a.forEach(function (x) { if (typeof x === 'string' && out.indexOf(x) < 0) out.push(x); });
    return out;
  }
  function clean(o) {
    var d = defaults();
    if (!o || typeof o !== 'object') return d;
    d.runs = num(o.runs, 0);
    d.wins = num(o.wins, 0);
    d.bestWedding = num(o.bestWedding, 0);
    d.unlocked = ids(o.unlocked);
    d.notesSeen = ids(o.notesSeen);
    d.firstRunDone = !!o.firstRunDone;
    d.discoveredEver = num(o.discoveredEver, 0);
    return d;
  }
  function copy(p) { return clean(p); }

  function storage() {
    try { var s = root.localStorage; return s || null; } catch (e) { return null; }
  }

  function load() {
    var s = storage(), raw = null;
    if (s) { try { raw = s.getItem(KEY); } catch (e) { raw = null; } }
    if (raw) {
      try { mem = clean(JSON.parse(raw)); } catch (e) { mem = mem || defaults(); }
    } else if (!mem) {
      mem = defaults();
    }
    return copy(mem);
  }

  function save(p) {
    mem = clean(p || mem);
    var s = storage();
    if (!s) return false;
    try { s.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
  }

  function cur() { if (!mem) load(); return mem; }

  function seenNote(id) { return cur().notesSeen.indexOf(id) >= 0; }

  function markNoteSeen(id) {
    var p = cur();
    if (typeof id === 'string' && p.notesSeen.indexOf(id) < 0) { p.notesSeen.push(id); save(p); }
  }

  function unlock(list) {
    var p = cur(), fresh = [];
    ids(Array.isArray(list) ? list : [list]).forEach(function (id) {
      if (p.unlocked.indexOf(id) < 0) { p.unlocked.push(id); fresh.push(id); }
    });
    if (fresh.length) save(p);
    return fresh;
  }

  function reset() {
    mem = defaults();
    var s = storage();
    if (s) { try { s.removeItem(KEY); } catch (e) { /* ignore */ } }
    return copy(mem);
  }

  var API = { KEY: KEY, defaults: defaults, load: load, save: save, seenNote: seenNote,
    markNoteSeen: markNoteSeen, unlock: unlock, reset: reset };
  root.PCProfile = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
