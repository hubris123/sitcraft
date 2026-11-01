// Lore Garage — reading material with Claude (the logic; the window is in screens/Lore.dc.html).
// Parts from renderer/readers.js are grouped into requests (several short chapters together, marked so "where it shows
// up" stays exact), sent with the same cached instructions every time, answered in a fixed JSON shape (structured
// outputs), and merged into one list of what was found. Nothing here talks to the network: run() is given the Claude call.
// Cost savers (docs/lore-garage/PLAN.md): low effort for the reading pass, cached instructions, grouped short parts,
// structured outputs (no re-asking). Live only — no batching.
(function (root) {
  'use strict';
  var MAX_WORDS = 6000;   // per request: several short chapters together, a long one on its own (split if it's huge)
  function words(t) { var m = String(t || '').match(/\S+/g); return m ? m.length : 0; }
  function key(s) { return String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/^the\s+/, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  // files: [{ name, title, type, unit, parts:[{label,title,text,words}] }] → requests [{ f, items:[{ p, label, title, text }] }]
  function group(files, maxWords) {
    var max = maxWords || MAX_WORDS, out = [];
    files.forEach(function (file, f) {
      var cur = null, n = 0;
      (file.parts || []).forEach(function (pt, p) {
        var w = pt.words || words(pt.text);
        if (w > max) {   // one very long part: its own requests, in pieces
          var ws = String(pt.text).split(/(\s+)/), piece = [], c = 0, k = 0;
          if (cur) { out.push(cur); cur = null; n = 0; }
          ws.forEach(function (tok) { piece.push(tok); if (/\S/.test(tok)) c++; if (c >= max) { out.push({ f: f, items: [{ p: p, label: pt.label, title: pt.title + (k ? ' (cont.)' : ''), text: piece.join('') }] }); piece = []; c = 0; k++; } });
          if (piece.join('').trim()) out.push({ f: f, items: [{ p: p, label: pt.label, title: pt.title + (k ? ' (cont.)' : ''), text: piece.join('') }] });
          return;
        }
        if (cur && n + w > max) { out.push(cur); cur = null; n = 0; }
        if (!cur) cur = { f: f, items: [] };
        cur.items.push({ p: p, label: pt.label, title: pt.title, text: pt.text }); n += w;
      });
      if (cur) out.push(cur);
    });
    return out;
  }

  // The fixed answer shape (all objects closed, no numeric/string limits — what structured outputs accept)
  var S = function (props, req) { return { type: 'object', additionalProperties: false, required: req || Object.keys(props), properties: props }; };
  var STR = { type: 'string' };
  var SCHEMA = S({ parts: { type: 'array', items: S({
    part: { type: 'integer' },
    summary: STR,
    characters: { type: 'array', items: S({ name: STR, also_called: STR, role: STR }) },
    places: { type: 'array', items: S({ name: STR, what: STR }) },
    running_gags: { type: 'array', items: S({ name: STR, what: STR }) },
    facts: { type: 'array', items: S({ about: STR, about_kind: { type: 'string', enum: ['character', 'place', 'running_gag', 'world'] }, text: STR, quote: STR, in_world_year: { anyOf: [{ type: 'number' }, { type: 'null' }] } }) },
    tracked: { type: 'array', items: S({ item: STR, holder: STR, what_happens: STR }) },
    story_lines: { type: 'array', items: S({ about: STR, about_kind: { type: 'string', enum: ['character', 'place', 'tracked_item'] }, line: STR }) }
  }) } });

  // The instructions (cached: identical in every request of one reading)
  function instructions(o) {
    o = o || {};
    var tracked = (o.tracked || []).filter(function (t) { return String(t).trim(); });
    return [
      'You read story material for a world-building app and list what each part establishes about the story world.',
      'The material comes in numbered parts marked [[PART n | label | title]]. Answer for every part, using its number.',
      'For each part list: characters who appear (with a role, and another name they go by if any); places where it happens or that matter;',
      'running gags or recurring jokes/motifs (only ones that clearly repeat or are set up to); and facts — short, concrete statements a reader learns',
      'about a character, place, running gag or the world (who they are, what they want, what happens to them, relationships, rules of the world).',
      'Keep facts short (under 25 words) and in your own words. "quote" is at most 12 words copied from the text that shows the fact, or "".',
      'Also write "summary": 2–3 plain sentences on what happens in that part, in your own words (no quotes), for a running "story so far".',
      'Also write "story_lines": for each character, place and tracked item that something happens to (or at) in that part, one sentence (under 25 words) of what happens — their own running story.',
      'Give in_world_year only when the text states or clearly implies a year in the story’s own calendar; otherwise null.',
      'Do not invent anything that the text does not support. Do not list every object or minor background detail.',
      tracked.length ? ('Tracked items — follow ONLY these objects: ' + tracked.join('; ') + '. For each part where one appears, say who has it ("" if no one) and what happens to it. List no other objects under tracked.') : 'There are no tracked items: leave "tracked" empty.',
      'Use the same spelling for a name every time. Prefer the full name the text uses.'
    ].join('\n');
  }
  // One request's message: names already known (so spellings stay the same) + the parts' text
  function message(req, known) {
    var k = (known || []).slice(0, 120);
    return (k.length ? 'Names found so far (reuse these spellings): ' + k.join(', ') + '\n\n' : '') +
      req.items.map(function (it, i) { return '[[PART ' + (i + 1) + ' | ' + it.label + ' | ' + (it.title || '') + ']]\n' + it.text; }).join('\n\n');
  }

  // ---------- merging answers ----------
  function empty() { return { chars: {}, places: {}, gags: {}, world: [], tracked: {}, summaries: {}, done: {}, order: 0 }; }
  function bucket(map, name) { var k = key(name); if (!k) return null; if (!map[k]) map[k] = { name: String(name).trim(), also: [], role: '', what: '', refs: [], facts: [], story: [], first: null }; return map[k]; }
  function addRef(e, ref) { if (!e.refs.some(function (r) { return r.f === ref.f && r.p === ref.p; })) e.refs.push(ref); if (!e.first || ref.o < e.first.o) e.first = ref; }
  // answer for one request → into `found`; ref for part i = { f, p, o (reading order) }
  function merge(found, req, answer) {
    var parts = (answer && answer.parts) || [];
    parts.forEach(function (ap) {
      var it = req.items[(ap.part || 0) - 1]; if (!it) return;
      var ref = { f: req.f, p: it.p, o: req.f * 100000 + it.p };
      (ap.characters || []).forEach(function (c) { var e = bucket(found.chars, c.name); if (!e) return; addRef(e, ref); if (c.role && !e.role) e.role = c.role; if (c.also_called && key(c.also_called) !== key(e.name) && e.also.indexOf(c.also_called) < 0) e.also.push(c.also_called); });
      (ap.places || []).forEach(function (c) { var e = bucket(found.places, c.name); if (!e) return; addRef(e, ref); if (c.what && !e.what) e.what = c.what; });
      (ap.running_gags || []).forEach(function (c) { var e = bucket(found.gags, c.name); if (!e) return; addRef(e, ref); if (c.what && !e.what) e.what = c.what; });
      (ap.facts || []).forEach(function (x) {
        if (!String(x.text || '').trim()) return;
        var f = { ref: ref, text: String(x.text).trim(), quote: String(x.quote || '').split(/\s+/).slice(0, 12).join(' ').trim(), year: typeof x.in_world_year === 'number' ? x.in_world_year : null };
        var map = x.about_kind === 'character' ? found.chars : x.about_kind === 'place' ? found.places : x.about_kind === 'running_gag' ? found.gags : null;
        var e = map && bucket(map, x.about);
        if (!e) { found.world.push(f); return; }
        addRef(e, ref);
        if (!e.facts.some(function (y) { return key(y.text) === key(f.text); })) e.facts.push(f);
      });
      (ap.tracked || []).forEach(function (t) { var k = key(t.item); if (!k) return; (found.tracked[k] = found.tracked[k] || { item: String(t.item).trim(), events: [], story: [] }).events.push({ ref: ref, holder: String(t.holder || '').trim(), what: String(t.what_happens || '').trim() }); });
      // each character's / place's / tracked item's own running story: one line per part
      (ap.story_lines || []).forEach(function (sl) {
        var line = String(sl.line || '').trim(); if (!line) return;
        var e = null;
        if (sl.about_kind === 'tracked_item') { var tk = key(sl.about); if (tk) e = found.tracked[tk] = found.tracked[tk] || { item: String(sl.about).trim(), events: [], story: [] }; }
        else e = bucket(sl.about_kind === 'place' ? found.places : found.chars, sl.about);
        if (!e) return; e.story = e.story || [];
        if (!e.story.some(function (y) { return y.ref.f === ref.f && y.ref.p === ref.p && key(y.text) === key(line); })) e.story.push({ ref: ref, text: line });
        if (e.refs) addRef(e, ref);
      });
      // the running story: one short summary per part (a split chapter's pieces are joined)
      var sm = String(ap.summary || '').trim();
      if (sm) { found.summaries = found.summaries || {}; var sk = req.f + ':' + it.p; found.summaries[sk] = found.summaries[sk] && found.summaries[sk].indexOf(sm) < 0 ? found.summaries[sk] + ' ' + sm : (found.summaries[sk] || sm); }
      found.done[req.f + ':' + it.p] = true;
    });
    return found;
  }
  // a careful second pass replaces what the first pass found for those parts (same refs) — simplest is to merge again:
  // duplicates are skipped by name/fact text, so it only adds what was missed.
  function knownNames(found) { return Object.keys(found.chars).map(function (k) { return found.chars[k].name; }).concat(Object.keys(found.places).map(function (k) { return found.places[k].name; })); }
  function counts(found) {
    var n = function (m) { return Object.keys(m).length; }, facts = 0;
    ['chars', 'places', 'gags'].forEach(function (m) { Object.keys(found[m]).forEach(function (k) { facts += found[m][k].facts.length; }); });
    return { chars: n(found.chars), places: n(found.places), gags: n(found.gags), facts: facts + found.world.length, tracked: Object.keys(found.tracked).map(function (k) { return { item: found.tracked[k].item, n: found.tracked[k].events.length }; }) };
  }

  // ---------- run: one pass over the requests, live, with Stop ----------
  // call(message, opts) → Promise<answer JSON>; opts: { model, effort, system, schema }
  // state: { next } (resume from), onProgress({ done, total, req }), shouldStop() → true to stop after the current request
  function run(o) {
    var reqs = o.requests, found = o.found || empty(), i = o.from || 0, sys = instructions({ tracked: o.tracked });
    function step() {
      if (i >= reqs.length) return Promise.resolve({ found: found, next: i, finished: true });
      if (o.shouldStop && o.shouldStop()) return Promise.resolve({ found: found, next: i, stopped: true });
      var req = reqs[i];
      return o.call(message(req, knownNames(found)), { model: o.model, effort: o.effort || 'low', system: sys, schema: SCHEMA }).then(function (ans) {
        merge(found, req, ans); i++;
        if (o.onProgress) o.onProgress({ done: i, total: reqs.length, req: req, found: found });
        return step();
      }, function (err) { return { found: found, next: i, error: err }; });
    }
    return step();
  }

  // ---------- into the world ----------
  // picks: { chars: {key:true}, places: {...}, gags: {...} } (what the user kept); place(ref) → { ep, src } for a part
  // an entry's running story → it.story [{ ep, src?, text }] in reading order (the Lore screen shows it up to the slider)
  function addStory(it, lines, place) {
    if (!lines || !lines.length) return;
    it.story = Array.isArray(it.story) ? it.story : [];
    lines.slice().sort(function (a, b) { return a.ref.o - b.ref.o; }).forEach(function (l) {
      var at = place(l.ref); if (!at) return;
      if (it.story.some(function (y) { return y.ep === (at.ep || '') && (y.src || '') === (at.src || '') && key(y.text) === key(l.text); })) return;
      var o = { ep: at.ep || '', text: l.text }; if (at.src) o.src = at.src; it.story.push(o);
    });
  }
  function toBible(found, picks, place, existing) {
    var PAL = ['#e8b845', '#2ec4b0', '#ee6e9b', '#7fa2e8', '#9b80f2', '#3dbb85', '#c98a5a', '#8daba7'];
    var list = (existing || []).map(function (x) { return JSON.parse(JSON.stringify(x)); }), added = 0, updated = 0;
    var find = function (kind, name, also) { var k = key(name); return list.filter(function (x) { return x.kind === kind && (key(x.name) === k || String(x.aka || '').split(',').map(key).indexOf(k) >= 0 || (also || []).some(function (a) { return key(a) === key(x.name); })); })[0]; };
    [['chars', 'char'], ['places', 'place'], ['gags', 'gag']].forEach(function (pair, pi) {
      var map = found[pair[0]];
      Object.keys(map).forEach(function (k, n) {
        if (picks && picks[pair[0]] && picks[pair[0]][k] === false) return;
        var e = map[k], it = find(pair[1], e.name, e.also), first = place(e.first);
        if (!it) {
          it = { id: pair[1][0] + Date.now().toString(36) + pi + n, kind: pair[1], name: e.name, role: pair[1] === 'gag' ? 'Running gag' : (e.role || ''), text: e.what || '', c: PAL[(n + pi * 3) % PAL.length], facts: [] };
          if (pair[1] === 'char') Object.assign(it, { tier: e.refs.length >= 3 ? 'primary' : (e.refs.length === 2 ? 'secondary' : 'background'), arch: '', trait: '', flaw: '', want: '', art: 'portrait', aka: e.also.join(', ') });
          if (first) { if (first.ep) it.introduced = first.ep; if (first.src) it.introSrc = first.src; }
          list.push(it); added++;
        } else updated++;
        it.facts = Array.isArray(it.facts) ? it.facts : [];
        addStory(it, e.story, place);
        e.facts.forEach(function (f) {
          var at = place(f.ref); if (!at) return;
          if (it.facts.some(function (y) { return key(y.text) === key(f.text); })) return;
          var fact = { ep: at.ep || '', text: f.text }; if (at.src) fact.src = at.src; if (f.year != null) fact.when = f.year; if (f.quote) fact.quote = f.quote;
          it.facts.push(fact);
        });
      });
    });
    // tracked items: their own kind ('item'); each sighting is a fact ("Held by Kira: it glows")
    Object.keys(found.tracked).forEach(function (k, n) {
      if (picks && picks.tracked && picks.tracked[k] === false) return;
      var t = found.tracked[k], it = find('item', t.item); if (!t.events.length) return;
      var ev0 = t.events.slice().sort(function (a, b) { return a.ref.o - b.ref.o; })[0], first = place(ev0.ref);
      if (!it) { it = { id: 'i' + Date.now().toString(36) + n, kind: 'item', name: t.item, role: 'Tracked item', text: '', c: '#f2c46b', facts: [] }; if (first) { if (first.ep) it.introduced = first.ep; if (first.src) it.introSrc = first.src; } list.push(it); added++; } else updated++;
      it.facts = Array.isArray(it.facts) ? it.facts : [];
      addStory(it, t.story, place);
      t.events.forEach(function (ev) {
        var at = place(ev.ref); if (!at) return;
        var txt = (ev.holder ? 'Held by ' + ev.holder + (ev.what ? ': ' : '') : '') + (ev.what || (ev.holder ? '' : 'Appears'));
        if (it.facts.some(function (y) { return y.ep === (at.ep || '') && y.src === at.src && key(y.text) === key(txt); })) return;
        var fact = { ep: at.ep || '', text: txt }; if (at.src) fact.src = at.src; it.facts.push(fact);
      });
    });
    return { list: list, added: added, updated: updated };
  }

  var api = { MAX_WORDS: MAX_WORDS, SCHEMA: SCHEMA, group: group, instructions: instructions, message: message, empty: empty, merge: merge, run: run, counts: counts, knownNames: knownNames, toBible: toBible, key: key, words: words };
  root.SC_INGEST = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
