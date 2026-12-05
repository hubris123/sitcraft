/* Sitcom Garage — .gcast asset packs (docs/gcast/GCAST-SPEC.md, format version 1)
   Turns show bible entries (characters, locations, props) into the spec's asset.json and back, and merges an imported
   asset into an existing entry without losing anything. No files, zips or Electron in here: the bible screen reads and
   writes the pictures, main.js zips and unzips. Works in the window (window.SCGcast) and in Node (tools/test).

   What lives where on a bible entry:
     entry.gcast = { id, n, base, keep }
       id    the asset's permanent gcastId ("gc-…")
       n     the asset version it was last exported / imported at
       base  the mapped fields as they were at the last export/import (so an update knows what the user changed since)
       keep  everything from the last imported asset this app has no place for (Depth Garage's fields, unknown fields,
             extra["depth-garage"]…) — written back unchanged on export
   Off-show details (actor's name, attitude / humor like) travel in the pack; this file never sends anything to AI. */
(function (root) {
  'use strict';
  var FORMAT = 'garage/gcast', VERSION = 1, APP = 'Sitcom Garage';
  var uuid = function () {
    try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) {}
    try { return require('crypto').randomUUID(); } catch (e) {}
    return 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2);
  };
  var newId = function () { return 'gc-' + uuid(); };
  var S = function (v) { return v == null ? '' : String(v); };
  var clone = function (o) { return o == null ? o : JSON.parse(JSON.stringify(o)); };
  var epOf = function (w) { return w && typeof w === 'object' ? S(w.ep || w.label) : S(w); };
  var when = function (ep) { return ep ? { ep: S(ep) } : null; };
  var same = function (a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); };

  // Sitcom Garage picture views ⇄ the spec's views
  var VIEW_OUT = { 'face close-up': ['face', 0], 'front': ['front'], 'side': ['side'], 'three-quarter': ['three-quarter'], 'back': ['back'], 'details': ['details'], 'top-down': ['top'], 'combined sheet': ['combined'], 'picture': ['wide'] };
  var viewOut = function (v) { var m = VIEW_OUT[S(v).toLowerCase()]; return m ? { view: m[0], angle: m.length > 1 ? m[1] : null } : { view: 'details', angle: null, label: S(v) }; };
  var viewIn = function (img, isProp) {
    var v = S(img.view);
    if (v === 'face') return (img.angle || 0) ? 'Face ' + img.angle + '°' : 'Face close-up';
    var M = { front: 'Front', side: 'Side', 'three-quarter': 'Three-quarter', back: 'Back', details: 'Details', top: 'Top-down', combined: 'Combined sheet', pose: 'Pose', wide: 'Picture', angle: 'Picture', plan: 'Plan' };
    return M[v] || (isProp ? 'Details' : 'Details');
  };
  var SET_OUT = { 'INT.': 'interior', 'EXT.': 'exterior', 'INT./EXT.': 'both' }, SET_IN = { interior: 'INT.', exterior: 'EXT.', both: 'INT./EXT.' };
  var ALT_TYPES = ['aged', 'bandaged', 'bleeding', 'bruised', 'burned', 'cast', 'cut', 'dirty', 'disguised', 'exhausted', 'haircut', 'makeover', 'muddy', 'scarred', 'sick', 'sunburned', 'sweaty', 'swollen', 'tattooed', 'torn clothes', 'wet', 'wounded', 'other'];
  var ITEM_KINDS = ['bag', 'belt', 'cane', 'glasses', 'gloves', 'hat', 'jewellery', 'mask', 'medical', 'phone', 'scarf', 'tool', 'watch', 'weapon', 'other'];
  var LOOK_IN = { sex: 'gender' }, LOOK_OUT = { gender: 'sex' };
  var LOOK_KEYS = ['age', 'sex', 'ethnicity', 'height', 'build', 'skin', 'face', 'hair', 'facialHair', 'eyes', 'style', 'marks'];
  // asset fields this app maps (everything else in an imported asset goes to gcast.keep)
  var COMMON = ['gcastId', 'type', 'name', 'aka', 'description', 'mustKeep', 'tags', 'links', 'images', 'changes', 'version', 'extra'];
  var BY_TYPE = { character: ['story', 'offShow', 'look', 'outfits', 'items', 'altered', 'expressions'], location: ['setType', 'look'], prop: ['kind', 'size', 'material', 'look', 'states'] };
  // bible entry fields carried in extra["sitcom-garage"] (everything not mapped, minus the pictures and the bookkeeping)
  var MAPPED_ENTRY = { id: 1, kind: 1, name: 1, aka: 1, text: 1, role: 1, tier: 1, arch: 1, trait: 1, flaw: 1, want: 1, speech: 1, backstory: 1, likes: 1, dislikes: 1, rel: 1,
    actorName: 1, attWho: 1, attFrom: 1, humorWho: 1, humorFrom: 1, look: 1, lookChanges: 1, sheets: 1, items: 1, altered: 1, pics: 1, gcast: 1, setType: 1, size: 1, material: 1, owner: 1, place: 1, states: 1 };

  function gidOf(entry) { return entry && entry.gcast && entry.gcast.id ? entry.gcast.id : null; }

  // ---------- one bible entry → asset.json (pictures listed; their bytes come from the caller) ----------
  // ctx: { byId: {entryId: entry}, ids: {entryId: gcastId} (filled in for links), show: {name} }
  // returns { asset, pics: [{ img, pic, dir }] } — img is the asset's picture record (file/sha256 filled in by the caller)
  function toAsset(entry, ctx) {
    ctx = ctx || {}; var byId = ctx.byId || {}, ids = ctx.ids || {};
    var keep = clone((entry.gcast && entry.gcast.keep) || {}) || {};
    var gid = gidOf(entry) || ids[entry.id] || newId(); ids[entry.id] = gid;
    var linkId = function (eid) { if (!eid) return null; if (ids[eid]) return ids[eid]; var e = byId[eid]; var g = gidOf(e) || newId(); ids[eid] = g; return g; };
    var type = entry.kind === 'char' ? 'character' : entry.kind === 'place' ? 'location' : 'prop';
    var n = ((entry.gcast && entry.gcast.n) || 0) + 1;
    var extraMine = {}; Object.keys(entry).forEach(function (k) { if (!MAPPED_ENTRY[k]) extraMine[k] = clone(entry[k]); });
    var a = Object.assign({}, keep, {
      gcastId: gid, type: type, name: S(entry.name),
      aka: S(entry.aka).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; }),
      description: S(entry.text), mustKeep: (keep.mustKeep || []), tags: keep.tags || (entry.tier ? [entry.tier] : []),
      links: Object.assign({ ownerId: null, locationId: null, propIds: [] }, keep.links || {}),
      images: [], changes: [],
      version: { n: n, at: new Date().toISOString(), by: APP },
      extra: Object.assign({}, keep.extra || {}, { 'sitcom-garage': extraMine })
    });
    var pics = [];
    var addPic = function (pic, dir, extra) {
      var v = viewOut(pic.view);
      var img = Object.assign({ id: S(pic.id) || 'img-' + uuid().slice(0, 8), file: '', sha256: S(pic.sha), view: v.view, angle: v.angle, outfitId: null, itemIds: [], alteredIds: [], expression: null, variant: null,
        when: when(pic.ep), cutout: false, cutoutOf: null, w: pic.w || 0, h: pic.h || 0, source: pic.by === 'ai' ? 'ai' : 'import', by: APP, at: pic.at ? new Date(pic.at).toISOString() : null, main: false, note: v.label ? 'view: ' + v.label : '' }, extra || {});
      a.images.push(img); pics.push({ img: img, pic: pic, dir: dir });
    };
    if (type === 'character') {
      var rel = [];
      Object.keys(entry.rel || {}).forEach(function (k) { var r = entry.rel[k] || {}; if (!(r.label || r.note)) return; var o = byId[k]; rel.push({ gcastId: o ? linkId(k) : null, name: o ? S(o.name) : '', label: S(r.label), note: S(r.note) }); });
      a.story = Object.assign({}, keep.story || {}, { role: S(entry.role), tier: S(entry.tier || 'primary'), arch: S(entry.arch), trait: S(entry.trait), flaw: S(entry.flaw), want: S(entry.want), speech: S(entry.speech), backstory: S(entry.backstory),
        likes: clone(entry.likes || []), dislikes: clone(entry.dislikes || []), relationships: rel });
      a.offShow = { actorName: S(entry.actorName), attitudeLike: { who: S(entry.attWho), from: S(entry.attFrom) }, humorLike: { who: S(entry.humorWho), from: S(entry.humorFrom) } };
      var lk = entry.look || {}, look = {}; LOOK_KEYS.forEach(function (k) { look[k] = S(lk[LOOK_IN[k] || k]); });
      a.look = look;
      var sheets = (entry.sheets && entry.sheets.length) ? entry.sheets : [];
      var keptOutfits = {}; (keep.outfits || []).forEach(function (o) { keptOutfits[o.id] = o; });
      a.outfits = sheets.filter(function (sh) { return sh.kind !== 'prop'; }).map(function (sh) {
        var k = keptOutfits[sh.id] || {};
        return Object.assign({}, k, { id: S(sh.id), name: S(sh.name || 'Outfit'), description: S(sh.outfit), when: k.when || [], pieces: Object.assign({ top: '', bottom: '', shoes: '', outerwear: '', other: '' }, k.pieces || {}, { shoes: S(sh.shoes) }) });
      });
      a.items = (entry.items || []).map(function (it) { return { id: S(it.id), kind: ITEM_KINDS.indexOf(it.kind) >= 0 ? it.kind : 'other', name: S(it.name), description: S(it.desc), wornWith: (!it.with || it.with === 'always') ? ['always'] : [S(it.with)], propId: it.propId || null }; });
      a.altered = (entry.altered || []).map(function (x) { return { id: S(x.id), type: ALT_TYPES.indexOf(x.type) >= 0 ? x.type : 'other', name: S(x.name), area: S(x.area), severity: x.severity || 'moderate', description: S(x.look), from: when(x.from), to: when(x.to),
        stages: (x.stages || []).map(function (s) { return { when: when(s.ep), description: S(s.look) }; }) }; });
      a.expressions = keep.expressions || [];
      a.changes = (entry.lookChanges || []).filter(function (c) { return c.field && S(c.value).trim(); }).map(function (c) { return { id: S(c.id), when: when(c.ep), field: 'look.' + (LOOK_OUT[c.field] || c.field), value: S(c.value), note: S(c.note) }; });
      sheets.forEach(function (sh) {
        (sh.pics || []).forEach(function (p) { addPic(p, 'Character sheets', sh.kind === 'prop' ? { note: 'prop sheet: ' + S(sh.name) } : { outfitId: S(sh.id) }); });
      });
    } else if (type === 'location') {
      a.setType = SET_OUT[entry.setType] || keep.setType || '';
      a.look = S(entry.look);
      ['era', 'palette', 'materials', 'lighting', 'lens'].forEach(function (k) { a[k] = S(keep[k]); });
      a.variants = keep.variants || [];
      a.propIds = Object.keys(byId).filter(function (k) { return byId[k].kind === 'prop' && byId[k].place === entry.id; }).map(linkId);
      a.links.propIds = a.propIds.slice();
      (entry.pics || []).forEach(function (p) { addPic(p, 'Locations'); });
    } else {
      a.kind = S(entry.role); a.size = S(entry.size); a.material = S(entry.material); a.look = S(entry.look);
      // names too, so a link can still find its character / location in a show that doesn't know the gcastId
      a.extra['sitcom-garage'].linkNames = { owner: entry.owner && byId[entry.owner] ? S(byId[entry.owner].name) : '', place: entry.place && byId[entry.place] ? S(byId[entry.place].name) : '' };
      a.links.ownerId = linkId(entry.owner); a.links.locationId = linkId(entry.place);
      a.states = (entry.states || []).map(function (s) { return { id: S(s.id), name: S(s.name), from: when(s.from), to: when(s.to), description: S(s.look) }; });
      (entry.pics || []).forEach(function (p) { addPic(p, 'Props'); });
    }
    // the first picture of each view is the main one
    var seen = {}; a.images.forEach(function (im) { var k = im.view + ':' + (im.angle || 0) + ':' + (im.outfitId || ''); if (!seen[k]) { seen[k] = 1; im.main = true; } });
    return { asset: a, pics: pics };
  }

  // the fields of an entry that an import may change, as they map from an asset (for "what changed since last time")
  function mappedFrom(asset, ctx) {
    ctx = ctx || {}; var byGid = ctx.byGid || {}, a = asset || {};
    var ex = (a.extra && a.extra['sitcom-garage']) || {};
    var byName = ctx.byName || function () { return null; };
    var f = { name: S(a.name), aka: (a.aka || []).join(', '), text: S(a.description) };
    if (a.type === 'character') {
      var st = a.story || {}, os = a.offShow || {}, lk = a.look || {}, look = {};
      LOOK_KEYS.forEach(function (k) { if (lk[k] != null && S(lk[k]) !== '') look[LOOK_IN[k] || k] = S(lk[k]); });
      var rel = {}; (st.relationships || []).forEach(function (r) { var e = r.gcastId && byGid[r.gcastId]; if (e) rel[e.id] = { label: S(r.label), note: S(r.note) }; });
      Object.assign(f, { role: S(st.role), tier: S(st.tier || ex.tier || 'primary'), arch: S(st.arch), trait: S(st.trait), flaw: S(st.flaw), want: S(st.want), speech: S(st.speech), backstory: S(st.backstory),
        likes: clone(st.likes || []), dislikes: clone(st.dislikes || []), rel: rel,
        actorName: S(os.actorName), attWho: S((os.attitudeLike || {}).who), attFrom: S((os.attitudeLike || {}).from), humorWho: S((os.humorLike || {}).who), humorFrom: S((os.humorLike || {}).from),
        look: look,
        lookChanges: (a.changes || []).filter(function (c) { return /^look\./.test(S(c.field)); }).map(function (c) { var k = S(c.field).slice(5); return { id: S(c.id) || 'lc-' + uuid().slice(0, 8), ep: epOf(c.when), field: LOOK_IN[k] || k, value: S(c.value), note: S(c.note) }; }),
        items: (a.items || []).map(function (it) { return { id: S(it.id), kind: S(it.kind || 'other'), name: S(it.name), desc: S(it.description), with: (it.wornWith || ['always'])[0] || 'always' }; }),
        altered: (a.altered || []).map(function (x) { return { id: S(x.id), type: S(x.type || 'other'), name: S(x.name), area: S(x.area), severity: S(x.severity || 'moderate'), from: epOf(x.from), to: epOf(x.to), look: S(x.description),
          stages: (x.stages || []).map(function (s, i) { return { id: 'st-' + S(x.id) + '-' + i, ep: epOf(s.when), look: S(s.description) }; }) }; })
      });
    } else if (a.type === 'location') {
      Object.assign(f, { setType: SET_IN[a.setType] || '', look: S(a.look) });
    } else {
      Object.assign(f, { role: S(a.kind), size: S(a.size), material: S(a.material), look: S(a.look),
        owner: (a.links && a.links.ownerId && byGid[a.links.ownerId]) ? byGid[a.links.ownerId].id : ((byName('char', (ex.linkNames || {}).owner) || {}).id || ''),
        place: (a.links && a.links.locationId && byGid[a.links.locationId]) ? byGid[a.links.locationId].id : ((byName('place', (ex.linkNames || {}).place) || {}).id || ''),
        states: (a.states || []).map(function (s) { return { id: S(s.id), name: S(s.name), from: epOf(s.from), to: epOf(s.to), look: S(s.description) }; }) });
    }
    return f;
  }
  // what an imported asset has that this app keeps but doesn't use (written back on export)
  function keepOf(asset) {
    var a = asset || {}, k = {}, own = COMMON.concat(BY_TYPE[a.type] || []);
    Object.keys(a).forEach(function (x) { if (own.indexOf(x) < 0) k[x] = clone(a[x]); });
    if (a.mustKeep && a.mustKeep.length) k.mustKeep = clone(a.mustKeep);
    if (a.tags && a.tags.length) k.tags = clone(a.tags);
    if (a.links) k.links = clone(a.links);
    if (a.type === 'character') {
      if (a.story) k.story = clone(a.story);
      if (a.outfits) k.outfits = clone(a.outfits);
      if (a.expressions) k.expressions = clone(a.expressions);
    }
    var ex = Object.assign({}, a.extra || {}); delete ex['sitcom-garage']; if (Object.keys(ex).length) k.extra = ex;
    return k;
  }

  // ---------- an imported asset → a new entry, or merged into an existing one ----------
  // Never overwrites what the user changed since the last import/export (unless useTheirs): for each field, the pack's
  // value is used when the entry's value is empty or still what it was last time (gcast.base). Lists merge by id.
  function merge(entry, asset, ctx, opt) {
    opt = opt || {}; ctx = ctx || {};
    var inc = mappedFrom(asset, ctx), base = (entry && entry.gcast && entry.gcast.base) || {}, out = entry ? clone(entry) : null, kept = [], changed = [];
    var ex = (asset.extra && asset.extra['sitcom-garage']) || {};
    if (!out) {
      out = Object.assign({}, clone(ex), { id: ctx.newEntryId || ((asset.type === 'character' ? 'c' : asset.type === 'location' ? 'p' : 'r') + Date.now() + Math.random().toString(36).slice(2, 5)),
        kind: asset.type === 'character' ? 'char' : asset.type === 'location' ? 'place' : 'prop', c: ex.c || '#9aa0aa' }, inc);
      if (asset.type === 'character') out.art = out.art || 'portrait';
      Object.keys(inc).forEach(function (k) { changed.push(k); });
    } else {
      Object.keys(inc).forEach(function (k) {
        var mine = out[k], theirs = inc[k];
        if (same(mine, theirs)) return;
        var empty = mine == null || mine === '' || (Array.isArray(mine) && !mine.length) || (typeof mine === 'object' && !Array.isArray(mine) && !Object.keys(mine).length);
        if (Array.isArray(theirs) && Array.isArray(mine) && theirs.length && theirs[0] && theirs[0].id != null) {
          // lists with ids: add the new ones; replace an item the user hasn't touched since last time
          var bmap = {}; (base[k] || []).forEach(function (x) { bmap[x.id] = x; });
          var mmap = {}; mine.forEach(function (x) { mmap[x.id] = x; });
          var res = mine.map(function (x) { var t = theirs.filter(function (y) { return y.id === x.id; })[0]; if (!t || same(x, t)) return x; if (opt.useTheirs || (bmap[x.id] && same(bmap[x.id], x))) { changed.push(k); return t; } kept.push(k + ':' + x.id); return x; });
          theirs.forEach(function (t) { if (!mmap[t.id]) { res.push(t); changed.push(k); } });
          out[k] = res; return;
        }
        if (k === 'look' && theirs && typeof theirs === 'object') {
          var lk = Object.assign({}, mine || {}), bl = base.look || {};
          Object.keys(theirs).forEach(function (f) { var m = S(lk[f]); if (m === S(theirs[f])) return; if (opt.useTheirs || !m || m === S(bl[f])) { lk[f] = theirs[f]; changed.push('look.' + f); } else kept.push('look.' + f); });
          out.look = lk; return;
        }
        if (opt.useTheirs || empty || same(mine, base[k])) { out[k] = clone(theirs); changed.push(k); }
        else kept.push(k);
      });
    }
    out.gcast = { id: asset.gcastId, n: (asset.version && asset.version.n) || 1, base: clone(inc), keep: keepOf(asset) };
    return { entry: out, changed: changed, kept: kept };
  }

  // after an export: remember what was sent (the next import compares against it)
  function exported(entry, asset, ctx) { var e = clone(entry); e.gcast = { id: asset.gcastId, n: asset.version.n, base: mappedFrom(asset, ctx), keep: (entry.gcast && entry.gcast.keep) || {} }; return e; }

  function packJson(assets, opt) {
    opt = opt || {};
    var p = { format: FORMAT, version: VERSION, createdAt: new Date().toISOString(), createdBy: { app: APP, appVersion: S(opt.appVersion) },
      title: S(opt.title || (assets[0] && assets[0].name) || 'Assets'), assets: assets.map(function (a) { return { gcastId: a.gcastId, type: a.type, name: a.name }; }) };
    if (opt.show) p.show = { name: S(opt.show) };
    return p;
  }
  // check a pack.json: { ok } or { ok:false, error } (plain words for the user)
  function checkPack(p) {
    if (!p || p.format !== FORMAT) return { ok: false, error: 'This isn’t a Garage asset pack (.gcast).' };
    if ((p.version || 0) > VERSION) return { ok: false, error: 'This pack was made by a newer version — update Sitcom Garage to open it.' };
    return { ok: true };
  }
  var safe = function (s) { return S(s).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file'; };

  var API = { FORMAT: FORMAT, VERSION: VERSION, ALT_TYPES: ALT_TYPES, ITEM_KINDS: ITEM_KINDS, newId: newId, toAsset: toAsset, mappedFrom: mappedFrom, keepOf: keepOf, merge: merge, exported: exported,
    packJson: packJson, checkPack: checkPack, viewIn: viewIn, viewOut: viewOut, safe: safe, gidOf: gidOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.SCGcast = API;
})(typeof window !== 'undefined' ? window : globalThis);
