// Guided tours (Sitcom Garage, and the standalone Lore Garage's own): a layer on top of the app that highlights one part at a time
// with a tooltip window (Back · Skip all · Skip forward · Next). While a tour runs the screens show temporary filler info
// (renderer/guidefill.js) — App.dc.html's guide mode saves your work first, never saves during the tour, and puts your
// work back when it ends. Also: the first-run question (full tour / short tours as you go / no thanks), a small ? next to
// each section name, and what App settings → Guide calls (window.SC_GUIDE).
// Prefs (this device only): localStorage 'sc.guide.v1' = { asked, mode: 'full'|'short'|'none', seen: { section: true } }
(function (root) {
  'use strict';
  var doc = root.document, PREF = 'sc.guide.v1';
  var prefs = function () { try { return JSON.parse(root.localStorage.getItem(PREF) || '{}') || {}; } catch (e) { return {}; } };
  var savePrefs = function (p) { try { root.localStorage.setItem(PREF, JSON.stringify(Object.assign(prefs(), p))); } catch (e) {} };
  // really on screen for the person: has a size, not hidden or see-through, not off to the side, and not covered by
  // something else (a hidden copy of a button on another screen must never be the one we point at)
  var vis = function (el) {
    if (!el) return false; var r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0) || el.offsetParent === null || r.right < 0 || r.left > root.innerWidth) return false;
    for (var e = el; e && e !== doc.body; e = e.parentElement) { var cs = root.getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; }
    // the middle of the part that's on screen (corners can carry labels drawn on top, like a picture's “Camera” tag)
    var cx = (Math.max(r.left, 0) + Math.min(r.right, root.innerWidth)) / 2, cy = (Math.max(r.top, 0) + Math.min(r.bottom, root.innerHeight)) / 2;
    if (r.bottom > 0 && r.top < root.innerHeight) { var t = doc.elementFromPoint(cx, cy); if (t && !(el === t || el.contains(t) || t.contains(el)) && !(t.closest && t.closest('#sc-guide,.sc-gq,.sc-gpop'))) return false; }
    return true;
  };
  // finders: by CSS, or by the exact text of a small element (a heading or a label), then a container around it
  var $ = function (css) { var l = doc.querySelectorAll(css); for (var i = 0; i < l.length; i++) if (vis(l[i])) return l[i]; return null; };
  var txt = function (re, css) { var l = doc.querySelectorAll(css || 'span,div,h1,h2,h3,b,button,label,a'); for (var i = 0; i < l.length; i++) { var e = l[i]; if (e.children.length > 2) continue; var t = (e.textContent || '').replace(/\s+/g, ' ').trim(); if (t.length < 80 && re.test(t) && vis(e)) return e; } return null; };
  var btn = function (re) { return txt(re, 'button'); };
  var up = function (el, n) { while (el && n-- > 0) el = el.parentElement; return el; };
  var box = function (el) { if (!el) return null; var s = el.closest('section,article,[role=dialog]'); return s && vis(s) && s.getBoundingClientRect().height < root.innerHeight * 0.9 ? s : up(el, 1); };
  var main = function () { return $('main') || doc.body; };
  var inMain = function (re) { var m = doc.querySelectorAll('main button'); for (var i = 0; i < m.length; i++) if (re.test((m[i].textContent || '').trim()) && vis(m[i])) return m[i]; return btn(re); };

  // ---------- the tours ----------
  // each section: { id, title, screen, product?, before?(), steps: [{ at(): element, title, text }] }
  var SITCOM = [
    { id: 'dash', title: 'Dashboard', screen: 'dash', steps: [
      { at: function () { return $('nav[aria-label=Main] .psw'); }, title: 'Sitcom Garage and Lore Garage Lite', text: 'Click the logo to switch between writing your show (Sitcom Garage) and its world on a timeline (Lore Garage Lite). Same shows, same data.' },
      { at: function () { return up(txt(/^YOUR SHOWS$/), 1); }, title: 'Your shows', text: 'Each letter is one of your shows. The + starts a new show with the “Start a new show” wizard.' },
      { at: function () { return btn(/edit show/); }, title: 'The show you’re in', text: 'Its name and seasons. Click it to edit the show’s settings — format, runtime, pacing and comedy styles.' },
      { at: function () { return up(txt(/^SEASONS$/), 1); }, title: 'Seasons', text: 'Pick the season you’re working on, or add a new one with + Season.' },
      { at: function () { return up(txt(/^Drag to reorder the page$/), 1); }, title: 'This page', text: 'Jump to the episodes, the idea bank or the show bible. Drag them to put this page in the order you like.' },
      { at: function () { return inMain(/^Episode Lab$/); }, title: 'Episode Lab', text: 'Build a new episode with Claude: choose the plots and characters, and get an outline to start from.' },
      { at: function () { return box(txt(/^Season \d+ episodes$/)); }, title: 'Episodes', text: 'Every episode of the season. Click one to open its outline, timeline and script. The coloured bars show how far along each one is.' },
      { at: function () { return box(txt(/^Idea bank›?$/, 'main h2 button')); }, title: 'Idea bank', text: 'Jokes and A, B and C plots for later. Drop them into an episode when you’re ready.' },
      { at: function () { return box(txt(/^Show bible›?$/, 'main h2 button')); }, title: 'Show bible', text: 'Your show’s premise, characters, places and running gags — everything the scripts must stay true to.' },
      { at: function () { return $('button[aria-label="Open show settings"]'); }, title: 'Show settings', text: 'The format of the show at a glance. Claude writes to these settings.' },
      { at: function () { return btn(/App settings/); }, title: 'App settings', text: 'Connect Claude or ChatGPT, storyboards, App lock, the iPad — and the Guide, to take any tour again.' },
      { at: function () { return $('button[aria-label="Versions and backup"]'); }, title: 'Versions & backup', text: 'Every saved version of your work, on this computer and in your Google Drive.' }] },
    { id: 'outline', title: 'Outline', screen: 'outline', steps: [
      { at: function () { return $('nav[aria-label=Screens]'); }, title: 'One episode, five screens', text: 'Outline, Timeline, Script, Storyboard and the Bible for the episode you’re in. Dashboard takes you back.' },
      { at: function () { return box(txt(/^LOGLINE$/)); }, title: 'Logline', text: 'The episode in one line.' },
      { at: function () { return box(txt(/^EPISODE STRUCTURES$/)); }, title: 'Episode structures', text: 'The A, B and C plots with their parts (want, obstacle, result…) and the scenes. Keep several versions; one is “in use”.' },
      { at: function () { return btn(/Assign plots/); }, title: 'Assign plots', text: 'Claude places each scene in the right plot and act.' },
      { at: function () { return box(txt(/^IDEA BANK$/)); }, title: 'Ideas at hand', text: 'Your idea bank, right here — add a joke or plot to this episode.' },
      { at: function () { return box(txt(/^SCRIPT$/)); }, title: 'The script', text: 'Its length and scenes; open the script editor from here.' }] },
    { id: 'timeline', title: 'Timeline', screen: 'timeline', steps: [
      { at: function () { return up(txt(/^Scene blocks$/), 1); }, title: 'Two views', text: 'Scene blocks shows the episode as acts and plots; Plot grid shows each plot’s parts.' },
      { at: function () { return up(txt(/^STORYLINES$/), 1); }, title: 'Storylines', text: 'One lane per plot — A, B, C — and one for scenes that belong to all of them.' },
      { at: function () { return up(txt(/^Gus books a tour$/), 1); }, title: 'A scene', text: 'Each block is a scene; its width is its length. Drag it to another act or plot, click it to edit.' },
      { at: function () { return box(txt(/^Episode clock$/)); }, title: 'Episode clock', text: 'How long each act runs against the target runtime. Click an arc to jump to it.' },
      { at: function () { return box(txt(/^Episode checks$/)); }, title: 'Episode checks', text: 'Quick checks on act lengths and where the act breaks fall.' }] },
    { id: 'script', title: 'Script', screen: 'script', steps: [
      { at: function () { return $('[role=group][aria-label="Element type"]'); }, title: 'Elements', text: 'Scene heading, action, character, dialogue… Tab moves to the next one.' },
      { at: function () { return btn(/Punch up/); }, title: 'Punch-up', text: 'Ask Claude or ChatGPT for funnier versions of a line, and pick the ones you like.' },
      { at: function () { return up(btn(/^Scenes$/), 1); }, title: 'Scenes, notes, versions', text: 'Jump between scenes, find text, keep notes, and go back to any saved version.' },
      { at: function () { return txt(/^INT\. PINEWOOD BRANCH LIBRARY - DAY$/); }, title: 'The page', text: 'Your script, formatted as it will print. Scene numbers, page count and runtime update as you write.' },
      { at: function () { return btn(/Mark episode done/); }, title: 'Mark episode done', text: 'When it’s finished: then Update world brings what happened into the show bible and Lore Garage Lite.' }] },
    { id: 'storyboard', title: 'Storyboard', screen: 'storyboard', steps: [
      { at: function () { return box(txt(/^READY TO GENERATE\?$/)); }, title: 'Ready to generate?', text: 'What a storyboard needs first. Each line says what’s missing and opens it for you.' },
      { at: function () { return btn(/^Generate (storyboard|again)$/); }, title: 'Blocking and camera shots, done for you', text: 'Sitcom Garage reads your script and Claude blocks every scene: where everyone stands and moves, which shot each moment gets — wide, two-shot, close-up — and where the camera goes. You start from a first pass, not a blank page.' },
      { at: function () { return $('[role=tablist][aria-label=Scenes]'); }, title: 'Scene by scene', text: 'One tab per scene of the script. A red ! means a frame in that scene breaks a camera rule.' },
      { at: function () { var t = txt(/Rule check/); return t && box(t); }, title: 'Rule checks', text: 'Every frame is checked against real camera rules — nobody overlapping, the camera on one side of the 180° line, the right distance for each shot. Most problems are fixed for free with one click.' },
      { at: function () { return $('img[alt^="Floor plan for frame"]'); }, title: 'The floor plan', text: 'The set from above: furniture, who stands where, who moves where (the dotted line), and the camera with what it sees.' },
      { at: function () { return $('img[alt^="Camera view for frame"]'); }, title: 'What the camera sees', text: 'The same moment through the camera — the shot as it would look on screen.' },
      { at: function () { return btn(/^Re-block this frame/); }, title: 'Change one frame', text: 'Say what should be different (“have Gus enter from the back”) and Claude re-blocks just that frame. Or Edit blocking and drag people and the camera yourself.' },
      { at: function () { return $('[role=tablist][aria-label=Frames]'); }, title: 'The frames', text: 'Every key moment of the scene, in order. Print or save the whole storyboard as a PDF from the top right.' }] },
    { id: 'bible', title: 'Show bible', screen: 'bible', steps: [
      { at: function () { return $('[role=tablist][aria-label="Bible sections"]'); }, title: 'The bible', text: 'Overview, characters, locations, running gags and continuity — the lore every episode must respect.' },
      { at: function () { return up(txt(/^World as of$/), 1); }, title: 'World as of', text: 'Pick an episode to see the world as it stood then — later details stay hidden. Claude only ever knows what came before.' },
      { at: function () { return up(btn(/^\+ Add character$/), 1); }, title: 'Characters', text: 'Grouped by tier, with how complete each one is.' },
      { at: function () { var t = $('[role=tab]'); var l = doc.querySelectorAll('[role=tab]'); for (var i = 0; i < l.length; i++) if (/Story so far/.test(l[i].textContent) && vis(l[i])) return l[i].parentElement; return t; }, title: 'A character’s page', text: 'Profile, voice, likes, relationships, history, the character sheet with pictures, and their story so far.' },
      { at: function () { return btn(/Update & cross-reference/); }, title: 'Update & cross-reference', text: 'Claude checks the bible against your scripts and fills the gaps.' }] },
    { id: 'lore', title: 'Lore Garage Lite', screen: 'dash', product: 'lore', steps: [
      { at: function () { return $('section[aria-label=Timeline]'); }, title: 'Your show’s world on a timeline', text: 'Drag the slider to any episode: everything below shows what is known at that point — nothing later.' },
      { at: function () { return $('section[aria-label^="Pick"]'); }, title: 'Pick who to follow', text: 'Tick characters, places or running gags to see their cards. Sort and filter the list.' },
      { at: function () { return $('[data-lg=cards] article'); }, title: 'Cards', text: 'What is known so far, where it happened and when — and their story so far. Open ↗ shows the full page.' }] },
    { id: 'settings', title: 'App settings', screen: 'dash', before: function () { var b = btn(/App settings/); if (b) b.click(); }, after: function () { var x = btn(/^Done$/); if (x) x.click(); }, steps: [
      { at: function () { return up(txt(/^AI CONFIG$/), 1); }, title: 'Settings', text: 'Connect Claude and ChatGPT, set up storyboards, lock the app, add the iPad.' },
      { at: function () { return txt(/^Guide$/, 'button,span'); }, title: 'Guide', text: 'Take the full tour again, or the tour of any one section.' }] }
  ];
  // the standalone Lore Garage: a made-up world (a Universe of books, a film and a comic) — it's for building a world, not writing
  var openApp = function () { var b = btn(/App settings/); if (b) b.click(); }, doneApp = function () { var x = btn(/^Done$/); if (x) x.click(); };
  var LORE = [
    { id: 'lworld', title: 'Your world', screen: 'dash', steps: [
      { at: function () { return up(txt(/^YOUR WORLDS$/), 1); }, title: 'Your worlds', text: 'Each letter is one of your worlds — a book series, a TV series, films, or a whole universe. The + starts a new one.' },
      { at: function () { return $('[role=tablist][aria-label="What to show"]'); }, title: 'What to show', text: 'Characters, places, items — or everything at once, and each one’s story so far.' },
      { at: function () { return btn(/Read material/); }, title: 'Read material', text: 'Give it your books, scripts or notes. Claude reads them part by part and finds the characters, places, items and what happens when — you check everything before it goes into your world.' },
      { at: function () { return up($('select[aria-label="Kind of world"]'), 1); }, title: 'Kind of world', text: 'TV series, books, movies, parts — or a universe that holds them all on one timeline. You can change it later.' },
      { at: function () { return $('[role=group][aria-label="Slider runs along"]'); }, title: 'Story order or in-world time', text: 'Move through the world in the order the stories came out, or by the years inside the world.' },
      { at: function () { return $('section[aria-label="Universe timeline"]') || $('section[aria-label=Timeline]'); }, title: 'The timeline', text: 'Drag the gold handle to any point: everything below shows only what is known by then — nothing later.' },
      { at: function () { return $('[data-lg=ublock]') || $('[data-lg=blocks] button'); }, title: 'A work', text: 'Each block is a book, film, series or comic at its place in time. Click to pick it, double-click to zoom in, right-click to edit it.' },
      { at: function () { return $('[data-lg=addwork]') || $('[data-lg=addtop]'); }, title: 'Add to the timeline', text: 'Add a book, film, series or comic by hand — or let Read material add it for you.' },
      { at: function () { return $('section[aria-label^="Pick"]'); }, title: 'Pick who to follow', text: 'Tick characters, places or items to see their cards. Search, sort and filter the list.' },
      { at: function () { return $('[data-lg=cards] article'); }, title: 'Cards', text: 'What is known so far, where it came from and when — and their story so far.' },
      { at: function () { return $('[data-lg=open]'); }, title: 'Open ↗', text: 'Opens the full page — profile, pictures, relationships, history — under the same timeline.' },
      { at: function () { return btn(/App settings/); }, title: 'App settings', text: 'Your licence, the link to Sitcom Garage, Claude — and the Guide, to take any tour again.' },
      { at: function () { return $('button[aria-label="Versions and backup"]'); }, title: 'Versions & backup', text: 'Every saved version of your worlds, on this computer and in your Google Drive.' }] },
    { id: 'lpage', title: 'A full page', screen: 'dash', before: function () { var o = $('[data-lg=open]'); if (o) o.click(); }, after: function () { var b = btn(/Back to the world/); if (b) b.click(); }, steps: [
      { at: function () { return $('[data-lg=full]'); }, title: 'The full page', text: 'Everything about one character, place or item — under the world’s own timeline, so it shows only what is known at the slider.' },
      { at: function () { return $('[data-lg=full] [role=tablist]'); }, title: 'Its parts', text: 'Profile, voice, relationships, history, pictures — and the story so far.' },
      { at: function () { return btn(/Back to the world/); }, title: 'Back to the world', text: 'Returns to the cards, where you left them.' }] },
    { id: 'lsettings', title: 'App settings', screen: 'dash', before: openApp, after: doneApp, steps: [
      { at: function () { var l = doc.querySelectorAll('[role=tab]'); for (var i = 0; i < l.length; i++) if (/Licence|Link Lore/.test(l[i].textContent) && vis(l[i])) return l[i]; return null; }, title: 'Licence & link', text: 'Your Lore Garage licence, and the link that lets Lore Garage read your Sitcom Garage shows.' },
      { at: function () { return txt(/^Guide$/, 'button,span'); }, title: 'Guide', text: 'Take the full tour again, or the tour of any one part.' }] }
  ];
  var isLore = function () { return !!(root.SC_APP && root.SC_APP.edition() === 'lore'); };
  var tours = function () { return isLore() ? LORE : SITCOM; };
  var byId = function (id) { return tours().filter(function (t) { return t.id === id; })[0]; };

  // ---------- the layer ----------
  var css = '#sc-guide{position:fixed;inset:0;z-index:200000;pointer-events:none;font-family:Geist,system-ui,sans-serif;color:#ecebe8}' +
    '#sc-guide .hl{position:fixed;border-radius:12px;box-shadow:0 0 0 3px #f2c46b,0 0 0 9999px rgba(10,11,13,.66);transition:all .25s ease}' +
    '#sc-guide .tip{position:fixed;width:440px;max-width:calc(100vw - 24px);box-sizing:border-box;padding:16px 18px;border-radius:14px;background:#111317;border:1px solid #f2c46b;box-shadow:0 20px 60px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:9px;pointer-events:auto}' +
    '#sc-guide .ban{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);padding:8px 14px;border-radius:10px;background:#2a2412;border:1px solid #7a6428;color:#f2d48a;font:600 13px Geist,system-ui,sans-serif;pointer-events:auto}' +
    '#sc-guide .k{font-size:12px;letter-spacing:.06em;color:#f2d48a}#sc-guide .n{font-size:13.5px;line-height:1.55;color:#c9c7c2}' +
    '#sc-guide button{cursor:pointer;font:inherit;font-size:12.5px;padding:7px 12px;border-radius:9px;border:1px solid #3a3e46;background:transparent;color:#ecebe8}#sc-guide button.go{border:0;background:#ecebe8;color:#101114;font-weight:600}' +
    '.sc-gq{position:fixed;z-index:150000;width:20px;height:20px;border-radius:50%;border:1px solid #3a3e46;background:#1a1c21;color:#c9c7c2;font:700 11px Geist,system-ui,sans-serif;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center}.sc-gq:hover{background:#2a2e36;color:#ecebe8}' +
    '.sc-gpop{position:fixed;z-index:200001;width:320px;box-sizing:border-box;padding:16px 18px;border-radius:14px;background:#111317;border:1px solid #f2c46b;box-shadow:0 20px 60px rgba(0,0,0,.6);font-family:Geist,system-ui,sans-serif;color:#ecebe8;display:flex;flex-direction:column;gap:9px}' +
    '.sc-gpop button{cursor:pointer;font:inherit;font-size:12.5px;padding:7px 12px;border-radius:9px;border:1px solid #3a3e46;background:transparent;color:#ecebe8}.sc-gpop button.go{border:0;background:#ecebe8;color:#101114;font-weight:600}' +
    '.sc-gask{position:fixed;inset:0;z-index:200002;background:rgba(10,11,13,.78);display:flex;align-items:center;justify-content:center;font-family:Geist,system-ui,sans-serif;color:#ecebe8}' +
    '.sc-gask .d{width:620px;max-width:calc(100vw - 24px);box-sizing:border-box;padding:26px 30px;border-radius:20px;background:#111317;border:1px solid #2a2e36;display:flex;flex-direction:column;gap:12px}' +
    '.sc-gask .o{cursor:pointer;text-align:left;font:inherit;padding:12px 14px;border-radius:12px;border:1px solid #2a2e36;background:#15171b;color:#ecebe8;display:flex;flex-direction:column;gap:3px}.sc-gask .o.on{border-color:#3dbb85;background:rgba(61,187,133,.08)}' +
    '.sc-gask .go{align-self:flex-end;cursor:pointer;font:inherit;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px;border:0;background:#ecebe8;color:#101114}';
  var addCss = function () { if (doc.getElementById('sc-guide-css')) return; var s = doc.createElement('style'); s.id = 'sc-guide-css'; s.textContent = css; doc.head.appendChild(s); };
  var el = function (tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var until = function (fn, ms) { var t0 = Date.now(); return new Promise(function (res) { (function poll() { var v = null; try { v = fn(); } catch (e) {} if (v || Date.now() - t0 > ms) res(v); else setTimeout(poll, 120); })(); }); };
  var APP = function () { return root.SC_APP; };
  var setProduct = function (p) { var cur = doc.querySelector('nav[aria-label=Main] .psw img'); var isLore = cur && /lore/.test(cur.getAttribute('src') || ''); if ((p === 'lore') === !!isLore) return Promise.resolve();
    var b = doc.querySelector('nav[aria-label=Main] .psw'); if (b) b.click(); return wait(250).then(function () { var l = doc.querySelectorAll('[role=menuitemradio]'); for (var i = 0; i < l.length; i++) if ((p === 'lore') === /Lore Garage/.test(l[i].textContent)) { l[i].click(); break; } return wait(700); }); };

  var run = null;   // the tour running now: { sections, si, i, layer }
  function start(ids) {
    if (run || !APP() || doc.querySelector('[data-lg=activate]')) return Promise.resolve(false);   // never over the licence screen
    var secs = (ids === 'full' ? tours().slice() : [].concat(ids).map(byId)).filter(Boolean); if (!secs.length) return Promise.resolve(false);
    addCss(); closePop();
    run = { secs: secs, si: 0, i: 0, layer: el('div', null), n: 0 }; run.layer.id = 'sc-guide';
    var ban = el('div', 'ban', 'Guide · everything on screen is temporary filler info — it disappears when the guide is done'); run.layer.appendChild(ban);
    run.hl = el('div', 'hl'); run.layer.appendChild(run.hl); run.tip = el('div', 'tip'); run.tip.setAttribute('role', 'dialog'); run.tip.setAttribute('aria-label', 'Guide'); run.tip.setAttribute('data-guide', 'tip'); run.layer.appendChild(run.tip);
    doc.body.appendChild(run.layer);
    doc.addEventListener('keydown', onKey, true);
    var fill = root.SC_GUIDEFILL && (isLore() ? root.SC_GUIDEFILL.lore() : root.SC_GUIDEFILL.sitcom());
    return Promise.resolve(fill ? APP().guideStart(fill) : true).then(function () { return show(0, 0); });
  }
  function onKey(e) { if (!run) return; if (e.key === 'Escape') { e.preventDefault(); stop(); } else if (e.key === 'ArrowRight') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); } }
  function enter(sec) {
    var A = APP(), go = Promise.resolve();
    if (!isLore()) go = go.then(function () { return setProduct(sec.product === 'lore' ? 'lore' : 'sitcom'); });
    go = go.then(function () { if (A.screen() !== sec.screen) { A.go(sec.screen); return wait(1300); } });
    if (sec.before) go = go.then(function () { try { sec.before(); } catch (e) {} return wait(700); });
    return go;
  }
  function show(si, i) {
    if (!run) return Promise.resolve();
    var prev = run.secs[run.si], sec = run.secs[si];
    if (!sec) return stop();
    run.layer.style.visibility = 'hidden';
    var go = (si !== run.si || !run.entered) ? Promise.resolve(prev && prev !== sec && prev.after ? (function () { try { prev.after(); } catch (e) {} return wait(300); })() : null).then(function () { return enter(sec); }) : Promise.resolve();
    run.si = si; run.i = i; run.entered = true;
    return go.then(function () { return until(function () { return sec.steps[i] && sec.steps[i].at(); }, 2500); }).then(function (target) {
      if (!run) return;
      if (!target) { if (i + 1 < sec.steps.length) return show(si, i + 1); return show(si + 1, 0); }   // not on screen: go on to the next stop
      try { target.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
      return wait(250).then(function () { place(target, sec, i); run.layer.style.visibility = 'visible'; });
    });
  }
  function place(target, sec, i) {
    var r = target.getBoundingClientRect(), pad = 6, W = root.innerWidth, H = root.innerHeight;
    var x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), w = Math.min(W - x - 4, r.width + pad * 2), h = Math.min(H - y - 4, r.height + pad * 2);
    Object.assign(run.hl.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    var total = sec.steps.length, s = sec.steps[i], many = run.secs.length > 1;
    run.tip.innerHTML = '<span class="k">' + esc(sec.title.toUpperCase()) + ' · ' + (i + 1) + ' OF ' + total + (many ? ' · PART ' + (run.si + 1) + ' OF ' + run.secs.length : '') + '</span>' +
      '<b style="font-size:16px">' + esc(s.title) + '</b><span class="n">' + esc(s.text) + '</span>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;white-space:nowrap"><button data-g="back">◀ Back</button><span style="flex:1"></span><button data-g="all">Skip all</button>' + (many ? '<button data-g="fwd">Skip forward ▶▶</button>' : '') + '<button class="go" data-g="next">' + (i + 1 === total && run.si + 1 === run.secs.length ? 'Finish ✓' : 'Next ▶') + '</button></div>';
    run.tip.querySelector('[data-g=back]').disabled = run.si === 0 && i === 0;
    run.tip.querySelector('[data-g=back]').onclick = back; run.tip.querySelector('[data-g=next]').onclick = next; run.tip.querySelector('[data-g=all]').onclick = stop;
    var f = run.tip.querySelector('[data-g=fwd]'); if (f) f.onclick = function () { show(run.si + 1, 0); };
    // the tooltip: below the highlight, or above, or beside it — always on screen
    var tw = Math.min(440, W - 24), th = run.tip.offsetHeight || 190, tx, ty;
    // beside a narrow thing on the left (the logo, the sidebar), so whatever opens below it when clicked isn't covered
    if (x + w < W * 0.35 && x + w + 14 + tw < W) { tx = x + w + 14; ty = y; }
    else if (y + h + 14 + th < H) { ty = y + h + 14; tx = x; } else if (y - 14 - th > 0) { ty = y - 14 - th; tx = x; } else { ty = Math.max(12, Math.min(H - th - 12, y)); tx = x + w + 14 + tw < W ? x + w + 14 : Math.max(12, x - 14 - tw); }
    Object.assign(run.tip.style, { left: Math.max(12, Math.min(W - tw - 12, tx)) + 'px', top: Math.max(12, Math.min(H - th - 56, ty)) + 'px' });
  }
  function next() { if (!run) return; var sec = run.secs[run.si]; if (run.i + 1 < sec.steps.length) show(run.si, run.i + 1); else show(run.si + 1, 0); }
  function back() { if (!run) return; if (run.i > 0) show(run.si, run.i - 1); else if (run.si > 0) { var p = run.secs[run.si - 1]; show(run.si - 1, p.steps.length - 1); } }
  function stop() {
    if (!run) return Promise.resolve();
    var r = run, sec = r.secs[r.si]; run = null;
    doc.removeEventListener('keydown', onKey, true);
    try { if (sec && sec.after) sec.after(); } catch (e) {}
    try { r.layer.remove(); } catch (e) {}
    var A = APP();
    return Promise.resolve(A && A.guiding() ? A.guideEnd() : true).then(function () { r.secs.forEach(function (s) { var seen = prefs().seen || {}; seen[s.id] = true; savePrefs({ seen: seen }); }); });
  }

  // ---------- small windows: "Guide for …?" and the first-run question ----------
  var pop = null;
  function closePop() { if (pop) { try { pop.remove(); } catch (e) {} pop = null; } }
  function offerSection(id, near) {
    var sec = byId(id); if (!sec || run) return; addCss(); closePop();
    pop = el('div', 'sc-gpop', '<b style="font-size:15px">Guide for ' + esc(sec.title) + '?</b><span style="font-size:13px;line-height:1.5;color:#c9c7c2">A short tour of this section — about a minute. The screens show temporary filler info while it runs; your work comes back when it ends.</span><div style="display:flex;gap:6px;justify-content:flex-end"><button data-g="no">Not now</button><button class="go" data-g="yes">Show me ▶</button></div>');
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Guide for ' + sec.title); pop.setAttribute('data-guide', 'offer');
    var r = near ? near.getBoundingClientRect() : { left: root.innerWidth / 2 - 160, bottom: 120 };
    pop.style.left = Math.max(12, Math.min(root.innerWidth - 332, r.left)) + 'px'; pop.style.top = Math.min(root.innerHeight - 200, r.bottom + 8) + 'px';
    pop.querySelector('[data-g=no]').onclick = function () { var seen = prefs().seen || {}; seen[id] = true; savePrefs({ seen: seen }); closePop(); };
    pop.querySelector('[data-g=yes]').onclick = function () { closePop(); start([id]); };
    doc.body.appendChild(pop);
  }
  function ask() {
    if (run || doc.querySelector('.sc-gask')) return; addCss();
    var choice = 'full', o = el('div', 'sc-gask');
    o.setAttribute('data-guide', 'ask');
    o.innerHTML = '<div class="d" role="dialog" aria-modal="true" aria-label="Want a quick tour?"><span style="font-size:12px;letter-spacing:.06em;color:#8d9098">WELCOME TO ' + (isLore() ? 'LORE GARAGE' : 'SITCOM GARAGE') + '</span><span style="font-size:24px;font-weight:700">Want a quick tour?</span>' +
      '<span style="font-size:13.5px;line-height:1.55;color:#9a9ca3">We’ll point out what everything is and how it fits together. The screens fill with temporary filler info (' + (isLore() ? 'a made-up world' : 'a made-up show') + ') so there’s something to point at — it isn’t yours, it’s never saved, and it disappears when the guide is done.</span>' +
      '<button class="o on" data-c="full"><b>The full tour now</b><span style="font-size:12.5px;color:#9a9ca3">' + (isLore() ? 'Everything, about 5 minutes.' : 'Every screen, about 10 minutes.') + '</span></button>' +
      '<button class="o" data-c="short"><b>Short tours as I go</b><span style="font-size:12.5px;color:#9a9ca3">A quick one the first time you open each screen.</span></button>' +
      '<button class="o" data-c="none"><b>No thanks</b><span style="font-size:12.5px;color:#9a9ca3">Start any tour later from the ? next to a section name, or App settings → Guide.</span></button>' +
      '<button class="go" data-g="ok">Start ▶</button></div>';
    var opts = o.querySelectorAll('.o'), ok = o.querySelector('[data-g=ok]');
    Array.prototype.forEach.call(opts, function (b) { b.onclick = function () { choice = b.getAttribute('data-c'); Array.prototype.forEach.call(opts, function (x) { x.classList.toggle('on', x === b); }); ok.textContent = choice === 'full' ? 'Start ▶' : 'OK'; }; });
    ok.onclick = function () { savePrefs({ asked: true, mode: choice }); o.remove(); if (choice === 'full') start('full'); };
    doc.body.appendChild(o);
  }

  // ---------- the ? next to section names, and short tours as you go ----------
  // anchors: where a ? goes on each screen (the section's name), and which tour it offers
  var ANCHORS = [
    { id: 'dash', screen: 'dash', at: function () { return txt(/^Season \d+ episodes$/, 'main span,main h2,main div'); } },
    { id: 'dash', screen: 'dash', at: function () { return txt(/^Idea bank›?$/, 'main h2 button'); } },
    { id: 'bible', screen: 'dash', at: function () { return txt(/^Show bible›?$/, 'main h2 button'); } },
    { id: 'outline', screen: 'outline', at: function () { return txt(/— Outline$/); } },
    { id: 'timeline', screen: 'timeline', at: function () { return txt(/^TIMELINE$/); } },
    { id: 'script', screen: 'script', at: function () { return txt(/— Script$/); } },
    { id: 'storyboard', screen: 'storyboard', at: function () { return txt(/— Storyboard$/); } },
    { id: 'bible', screen: 'bible', at: function () { return txt(/^Show bible — lore & world$/); } },
    { id: 'lore', screen: 'dash', at: function () { return txt(/^LORE GARAGE LITE · /); } }
  ];
  var LANCHORS = [
    { id: 'lworld', screen: 'dash', at: function () { return $('[data-lg=full]') ? null : txt(/^LORE GARAGE · /); } },
    { id: 'lpage', screen: 'dash', at: function () { var f = $('[data-lg=full]'); return f && f.querySelector('button + span'); } }
  ];
  var qs = [], offered = {};   // offered: the short tours already offered this time the app is open
  function tick() {
    var A = APP(); if (!A) return;
    var busy = !!run || A.busy() || A.guiding() || !!doc.querySelector('[aria-modal=true]:not(.sc-gask .d)'), screen = A.screen();
    var want = busy ? [] : (isLore() ? LANCHORS : ANCHORS).filter(function (a) { return a.screen === screen; }).map(function (a) { var t = null; try { t = a.at(); } catch (e) {} return t ? { a: a, t: t } : null; }).filter(Boolean);
    while (qs.length > want.length) { try { qs.pop().remove(); } catch (e) {} }
    want.forEach(function (w, k) {
      var b = qs[k]; if (!b) { addCss(); b = el('button', 'sc-gq', '?'); b.setAttribute('data-guide', 'q'); doc.body.appendChild(b); qs[k] = b; }
      var r = w.t.getBoundingClientRect(), sec = byId(w.a.id), top = doc.elementFromPoint(r.left + Math.min(r.width / 2, 12), r.top + r.height / 2), covered = !top || !(w.t === top || w.t.contains(top) || top.contains(w.t));
      b.setAttribute('aria-label', 'Guide for ' + (sec ? sec.title : 'this section')); b.title = b.getAttribute('aria-label');
      b.style.left = Math.min(root.innerWidth - 26, r.right + 8) + 'px'; b.style.top = (r.top + r.height / 2 - 10) + 'px'; b.style.display = covered || r.bottom < 0 || r.top > root.innerHeight ? 'none' : 'flex';   // hidden when off screen or under a window
      b.onclick = function () { offerSection(w.a.id, b); };
    });
    // short tours as you go: the first time each screen is opened
    var p = prefs();
    if (!busy && p.mode === 'short' && !pop) {
      var lore = /lore/.test(((doc.querySelector('nav[aria-label=Main] .psw img') || { getAttribute: function () { return ''; } }).getAttribute('src')) || '');
      var id = isLore() ? ($('[data-lg=full]') ? 'lpage' : 'lworld') : screen === 'dash' ? (lore ? 'lore' : 'dash') : screen;
      if (byId(id) && !(p.seen || {})[id] && !offered[id]) { offered[id] = true; setTimeout(function () { if (!run && !pop && APP().screen() === screen) offerSection(id, null); }, 900); }
    }
  }
  // the first-run question: once, when the app is open with nothing else on screen
  var whenCalm = function () {   // ask once nothing else is on screen (no window open, nothing busy)
    var calm = 0, t = setInterval(function () {
      var A = APP(); if (!A || prefs().asked) { if (prefs().asked) clearInterval(t); return; }
      var quiet = !A.busy() && !A.guiding() && !doc.querySelector('[aria-modal=true],[data-lg=activate]') && !!doc.querySelector('nav[aria-label=Main]');   // not over the licence screen either
      calm = quiet ? calm + 1 : 0;
      if (calm >= 3) { clearInterval(t); ask(); }
    }, 700);
  };
  var firstAsk = function () { if (!root.__noGuidePrompt && !prefs().asked && root.sitcomDesktop) whenCalm(); };
  var api = { tours: function () { return tours().map(function (t) { return { id: t.id, title: t.title }; }); }, run: start, stop: stop, ask: ask, offer: offerSection, running: function () { return !!run; },
    prefs: prefs, setShort: function (on) { savePrefs({ mode: on ? 'short' : 'none', asked: true }); }, afterNewShow: function () { if (!prefs().asked && !root.__noGuidePrompt) whenCalm(); } };
  root.SC_GUIDE = api;
  if (doc) {
    var boot = function () { setInterval(tick, 600); var raf = 0; doc.addEventListener('scroll', function () { if (!raf) raf = root.requestAnimationFrame(function () { raf = 0; tick(); }); }, true); firstAsk(); };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 800); }); else setTimeout(boot, 800);
  }
})(typeof window !== 'undefined' ? window : this);
