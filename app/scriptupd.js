/* Sitcom Garage — "Outline changes" in the script editor (user, Dec 5, 2026)
   Finds what changed in the outline or show bible since the script was written, and turns each into a fix the user can
   apply or skip: a scene's location (the heading), a character or location renamed in the bible (prevNames), a name spelled
   differently from the bible, a scene whose story changed in the outline (Rewrite with Claude), a scene in the outline but
   not in the script (Write it with Claude / Add an empty scene). Nothing here changes the script on its own: apply() returns
   new lines for the editor to save (with a version first). Works in the window (window.SCUpd) and in Node (tools/test). */
(function (root) {
  'use strict';
  var S = function (v) { return v == null ? '' : String(v); };
  var PRE = /^(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\/E\.?|INT\.?|EXT\.?)\s+/i;
  function parseHeading(t) {
    t = S(t).trim(); var m = t.match(PRE), pre = m ? m[1].toUpperCase().replace(/\s+/g, '') : '', rest = m ? t.slice(m[0].length) : t;
    var parts = rest.split(/\s+[-–—]\s+/); return { pre: pre, loc: (parts.shift() || '').trim(), time: parts.join(' - ') };
  }
  function heading(pre, loc, time) { return [(pre || 'INT.') , S(loc).toUpperCase()].join(' ') + (time ? ' - ' + time : ''); }
  var norm = function (s) { return S(s).toLowerCase().replace(/[’']/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
  function cueName(t) { return S(t).trim().toUpperCase().replace(/\s*\(.*\)\s*$/, '').replace(/\s+CONT['’]D$/, '').trim(); }
  function dist(a, b) {
    a = S(a); b = S(b); if (a === b) return 0; if (Math.abs(a.length - b.length) > 2) return 9;
    var p = []; for (var j = 0; j <= b.length; j++) p[j] = j;
    for (var i = 1; i <= a.length; i++) { var q = [i]; for (var j2 = 1; j2 <= b.length; j2++) q[j2] = Math.min(p[j2] + 1, q[j2 - 1] + 1, p[j2 - 1] + (a[i - 1] === b[j2 - 1] ? 0 : 1)); p = q; }
    return p[b.length];
  }
  var esc = function (s) { return S(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var first = function (n) { return S(n).trim().split(/\s+/)[0] || ''; };
  // blocks: each heading and the lines under it
  function blocks(els) {
    var out = [], cur = null;
    (els || []).forEach(function (e, i) { if (e.type === 'heading') { cur = { h: e, i: i, n: out.length + 1, els: [e] }; out.push(cur); } else if (cur && e.type !== 'act') cur.els.push(e); });
    return out;
  }
  // how many places a name is used: character cues, and words in action / dialogue / parentheticals
  function uses(els, from) {
    var n = 0, F = S(from).toUpperCase(), re = new RegExp('\\b(' + esc(from) + '|' + esc(F) + ')\\b', 'g');
    (els || []).forEach(function (e) {
      if (e.type === 'character') { if (cueName(e.text) === F) n++; return; }
      if (e.type === 'action' || e.type === 'dialogue' || e.type === 'paren' || e.type === 'transition') { var m = S(e.text).match(re); if (m) n += m.length; }
    });
    return n;
  }
  function rename(els, pairs) {
    return (els || []).map(function (e) {
      var t = S(e.text), out = t;
      pairs.forEach(function (pr) {
        var F = S(pr.from).toUpperCase(), T = S(pr.to).toUpperCase();
        if (e.type === 'character') { if (cueName(out) === F) out = out.replace(new RegExp('^\\s*' + esc(F)), T); return; }
        if (e.type === 'heading') { var hp = parseHeading(out); if (norm(hp.loc) === norm(pr.from)) out = heading(hp.pre, pr.to, hp.time); return; }
        if (e.type === 'action' || e.type === 'dialogue' || e.type === 'paren' || e.type === 'transition') {
          out = out.replace(new RegExp('\\b' + esc(F) + '\\b', 'g'), T).replace(new RegExp('\\b' + esc(pr.from) + '\\b', 'g'), pr.to);
        }
      });
      return out === t ? e : Object.assign({}, e, { text: out });
    });
  }

  // o: { els, tl (timeline scenes or null), linked, info (link.scriptInfo map), bible (show bible entries), skip (keys) }
  function scan(o) {
    o = o || {}; var els = o.els || [], tl = o.tl || [], bible = o.bible || [], skip = {}, items = [];
    (o.skip || []).forEach(function (k) { skip[k] = 1; });
    var add = function (it) { if (!skip[it.key]) items.push(it); };
    var B = blocks(els), chars = bible.filter(function (x) { return x.kind === 'char'; }), places = bible.filter(function (x) { return x.kind === 'place'; });
    // 1) scene locations from the outline / timeline
    var byTid = {}; tl.forEach(function (t, i) { byTid[t.id] = { t: t, i: i }; });
    var pairByOrder = !o.linked && tl.length && B.length === tl.length;
    B.forEach(function (b, bi) {
      var t = o.linked ? (b.h.tid && byTid[b.h.tid] ? byTid[b.h.tid].t : null) : (pairByOrder ? tl[bi] : null);
      var loc = t ? S(t.location).trim() : ''; if (!loc) return;
      var hp = parseHeading(b.h.text);
      if (norm(hp.loc) === norm(loc)) return;
      var to = heading(hp.pre, loc, hp.time);
      add({ key: 'loc:' + (b.h.id || bi) + ':' + norm(loc), kind: 'location', title: 'Scene ' + b.n + ' heading', from: S(b.h.text), to: to, fix: { type: 'heading', hid: b.h.id, idx: b.i, text: to } });
    });
    // 2) renamed in the bible (characters and locations keep their old names in prevNames)
    bible.filter(function (x) { return (x.kind === 'char' || x.kind === 'place') && (x.prevNames || []).length && S(x.name).trim(); }).forEach(function (x) {
      (x.prevNames || []).forEach(function (old) {
        if (!S(old).trim() || norm(old) === norm(x.name)) return;
        var pairs = [];
        if (x.kind === 'char') {
          if (S(old).trim() !== S(x.name).trim() && S(old).indexOf(' ') > 0) pairs.push({ from: S(old).trim(), to: S(x.name).trim() });
          if (first(old) !== first(x.name)) pairs.push({ from: first(old), to: first(x.name) });
        } else pairs.push({ from: S(old).trim(), to: S(x.name).trim() });
        var n = 0; pairs.forEach(function (pr) { n += uses(els, pr.from); });
        if (x.kind === 'place') B.forEach(function (b) { if (norm(parseHeading(b.h.text).loc) === norm(old)) n++; });
        if (!n) return;
        add({ key: 'name:' + x.id + ':' + norm(old), kind: 'name', title: (x.kind === 'char' ? 'Character' : 'Location') + ' renamed in the show bible', from: x.kind === 'char' ? first(old).toUpperCase() : S(old), to: (x.kind === 'char' ? first(x.name).toUpperCase() : S(x.name)) + ' — ' + n + (n === 1 ? ' place' : ' places') + (x.kind === 'char' ? ' (cues and mentions)' : ''), count: n, fix: { type: 'replace', pairs: pairs } });
      });
    });
    // 3) spelled differently from the bible: character cues, and scene locations
    var known = {}; chars.forEach(function (c) { known[first(c.name).toUpperCase()] = c; known[S(c.name).toUpperCase()] = c; S(c.aka).split(',').forEach(function (a) { a = a.trim(); if (a) known[a.toUpperCase()] = c; }); });
    var seen = {};
    els.forEach(function (e) {
      if (e.type !== 'character') return; var cn = cueName(e.text); if (!cn || known[cn] || seen[cn]) return; seen[cn] = 1;
      if (cn.length < 4) return;
      var best = null; chars.forEach(function (c) { var f = first(c.name).toUpperCase(); if (f.length < 4) return; var dd = dist(cn, f); if (dd > 0 && dd <= (f.length >= 6 ? 2 : 1) && (!best || dd < best.d)) best = { d: dd, c: c, f: f }; });
      if (!best) return;
      var fromW = cn.charAt(0) + cn.slice(1).toLowerCase(), toW = first(best.c.name);
      var n = uses(els, fromW); if (!n) return;
      add({ key: 'spell:c:' + cn, kind: 'spelling', title: 'Name spelled differently from the show bible', from: cn, to: best.f + ' — ' + n + (n === 1 ? ' place' : ' places'), count: n, fix: { type: 'replace', pairs: [{ from: fromW, to: toW }] } });
    });
    var seenL = {};
    B.forEach(function (b) {
      var hp = parseHeading(b.h.text), l = norm(hp.loc); if (!l || seenL[l]) return; seenL[l] = 1;
      if (places.some(function (p) { return norm(p.name) === l; })) return;
      var best = null; places.forEach(function (p) { var pn = norm(p.name); if (pn.length < 4) return; var dd = dist(l, pn); if (dd > 0 && dd <= 2 && (!best || dd < best.d)) best = { d: dd, p: p }; });
      if (!best) return;
      var n = B.filter(function (b2) { return norm(parseHeading(b2.h.text).loc) === l; }).length;
      add({ key: 'spell:l:' + l, kind: 'spelling', title: 'Location spelled differently from the show bible', from: hp.loc, to: S(best.p.name).toUpperCase() + ' — ' + n + (n === 1 ? ' heading' : ' headings'), count: n, fix: { type: 'replace', pairs: [{ from: hp.loc, to: S(best.p.name) }] } });
    });
    // 4) a scene's story changed in the outline since it was written (the script is linked to the timeline)
    if (o.linked) {
      var info = o.info || {};
      Object.keys(info).forEach(function (tid) { var inf = info[tid]; if (!inf || !inf.changed || !byTid[tid]) return; var t = byTid[tid].t;
        add({ key: 'scene:' + tid + ':' + norm(t.summary).slice(0, 40), kind: 'scene', title: 'Scene ' + (byTid[tid].i + 1) + ' — the outline’s story changed', from: '', to: '“' + S(t.summary).slice(0, 140) + '” — the script still has the old version', fix: { type: 'rewrite', tid: tid } }); });
      // 5) in the outline, not in the script
      var have = {}; B.forEach(function (b) { if (b.h.tid) have[b.h.tid] = 1; });
      var ACT = ['Cold open', 'Act I', 'Act II', 'Act III', 'Tag'];
      tl.forEach(function (t, i) { if (have[t.id]) return;
        add({ key: 'new:' + t.id, kind: 'new', title: 'Scene ' + (i + 1) + ' is in the outline, not in the script', from: '', to: '“' + S(t.title || t.summary || 'New scene').slice(0, 100) + '” (' + (ACT[parseInt(t.act, 10) || 0] || 'Act') + ')', fix: { type: 'add', tid: t.id } }); });
    }
    return items;
  }
  // the simple fixes (heading, renames, spelling) → new script lines; null when the fix needs Claude or the editor
  function apply(els, it) {
    if (!it || !it.fix) return null;
    if (it.fix.type === 'heading') return (els || []).map(function (e, i) { return (it.fix.hid ? e.id === it.fix.hid : i === it.fix.idx) && e.type === 'heading' ? Object.assign({}, e, { text: it.fix.text }) : e; });
    if (it.fix.type === 'replace') return rename(els, it.fix.pairs);
    return null;
  }
  var simple = function (it) { return !!(it && it.fix && (it.fix.type === 'heading' || it.fix.type === 'replace')); };

  var API = { scan: scan, apply: apply, simple: simple, parseHeading: parseHeading, cueName: cueName, dist: dist, uses: uses, rename: rename };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SCUpd = API;
})(typeof window !== 'undefined' ? window : globalThis);
