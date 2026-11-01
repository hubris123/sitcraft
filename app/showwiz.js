// "Start a new show" wizard (Sitcom Garage): the words for each choice, the AI request that organizes the user's summary
// into suggestions, cleaning the answer, and building the show + its bible from what the user kept.
// Used by screens/Dashboard.dc.html (window.SC_SHOWWIZ); also a Node module for tools/test/show-wizard-unit.js.
// Privacy: only what the user typed in the wizard is sent (their summary and their picks) — never actor names or the
// "Attitude / Humor is like" fields (the wizard has neither).
(function (root) {
  'use strict';
  var STEPS = ['Your show, in your words', 'The show', 'Format', 'The world', 'Main cast', 'Running gags & season 1', 'Existing content', 'Review'];
  // Format: plain explanations of what each choice changes (no AI on this step)
  var FORMAT = {
    format: [
      ['single', 'Single-camera', 'Filmed like a movie, no laugh track.', 'More locations and quick cutaways; jokes can be quiet and visual; scripts use standard screenplay layout.'],
      ['multi', 'Multi-camera', 'Live studio audience and laugh track.', 'Fewer, bigger sets and longer scenes; room for the laugh after each punchline; scripts use CAPS action and double-spaced dialogue.'],
      ['animated', 'Animated', 'Drawn or CG.', 'Cutaways and impossible visual gags cost nothing, so scenes can jump around and pacing can run fast.']
    ],
    runtime: [
      [21, 'Network · 21 min', '~21 minutes of story in a 30-minute slot.', 'Three acts around two ad breaks; tight A plot, short B and C plots.'],
      [26, 'Streaming · 26 min', 'No ad breaks, a little longer.', 'More room for B and C plots and a scene or two that breathes.'],
      [30, 'Streaming · 30 min', 'The longest half hour.', 'Roomier scenes, longer runners, slower build-ups to the big joke.']
    ],
    pacing: [
      ['slow', 'Slow burn · ~4 jokes/min', 4, 'Character-driven; laughs come from awkwardness, delayed payoffs and farce.'],
      ['classic', 'Classic · ~6 jokes/min', 6, 'A steady joke rhythm with room for story beats — the most popular zone.'],
      ['rapid', 'Rapid-fire · ~7+ jokes/min', 7, 'Stacked jokes and a reaction after nearly every line; scenes feel faster.']
    ],
    cast: [
      ['single', 'Single lead', 'One hero.', 'Every episode is their story; subplots fill the time around them.'],
      ['team', 'Team as one hero', 'The group shares one goal.', 'Each member has their own motive, so the team argues its way to the goal.'],
      ['two', 'Two leads + side character', 'Two on one quest, a third on their own.', 'An A plot for the pair and a B plot for the third, every week.'],
      ['pairs', 'Ensemble in pairs', 'Four or five leads.', 'They split into pairs each episode, giving several plots of equal weight.']
    ],
    styles: [
      ['cringe', 'Cringe & reaction', 'Laughs come from awkward moments and the faces watching them.'],
      ['word', 'Wordplay', 'Puns, banter and clever lines carry the jokes.'],
      ['farce', 'Farce & mistaken identity', 'Misunderstandings snowball until everything collides.'],
      ['satire', 'Satire', 'The show pokes at real institutions and habits.'],
      ['absurd', 'Absurd & cutaways', 'Surreal turns and quick cutaways to jokes elsewhere.'],
      ['gags', 'Running gags & callbacks', 'Jokes come back across episodes and pay off later.'],
      ['catch', 'Catchphrases', 'Characters have lines the audience waits for.']
    ]
  };
  var ARCHS = ['The Anchor / Straight Man', 'The Buffoon / Wild Card', 'The Cynic / Sarcastic One', 'The Neurotic / Overachiever', 'The Eccentric Coworker / Neighbor', 'The Love Interest / Foil', 'The Authority Figure', 'Atmosphere Extras', 'The “One-Line” Service Worker'];
  var S = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n || 300); };
  var A = function (v) { return Array.isArray(v) ? v : []; };

  // The request: organize the summary into suggestions. part = 'all' | 'show' | 'world' | 'cast' | 'season'
  // `have` = what the user already has on that step (so "Suggest more" doesn't repeat it)
  function prompt(o) {
    var part = o.part || 'all', have = o.have || {}, L = [];
    L.push('You help a writer set up a new sitcom. Read their summary and organize it into a starting point for the show. Use what the summary says; where it is silent, suggest what fits its tone. Keep every suggestion short and concrete. Never use the names of real actors or real people.');
    L.push('');
    L.push('=== THE WRITER’S SUMMARY ===');
    L.push(S(o.summary, 20000) || '(no summary — suggest from the title and premise)');
    if (o.title || o.premise) { L.push(''); L.push('Title so far: ' + S(o.title, 120) + (o.premise ? ' · Premise so far: ' + S(o.premise, 400) : '')); }
    var want = { show: part === 'all' || part === 'show', world: part === 'all' || part === 'world', cast: part === 'all' || part === 'cast', season: part === 'all' || part === 'season' };
    var skip = function (label, list) { if (list && list.length) L.push('Already have (do not repeat): ' + label + ': ' + list.join('; ')); };
    L.push('');
    L.push('=== WHAT TO SUGGEST ===');
    if (want.show) L.push('- The show: a title (keep the writer’s if they gave one) and a one-line premise: the story engine that makes new episodes.');
    if (want.world) { L.push('- The world: 2-5 main locations (name, INT. or EXT., what happens there), the era (when it is set), the tone and comedy voice in a sentence or two, and up to 4 rules of the world.'); skip('locations', have.locations); }
    if (want.cast) { L.push('- Main cast: 3-6 characters (name, role/job, tier primary/secondary, an archetype from this list: ' + ARCHS.slice(0, 7).join(', ') + ', and one line on who they are).'); skip('characters', have.cast); }
    if (want.season) { L.push('- Running gags: up to 3 (name, what it is). Season 1: ' + (o.count || 6) + ' episodes, each a title and a one-line logline, in order.'); skip('running gags', have.gags); skip('episodes', have.eps); }
    L.push('');
    L.push('Reply with ONLY one JSON object (leave out any part not asked for):');
    L.push('{"title": string, "premise": string, "locations": [{"name": string, "set": "INT."|"EXT.", "what": string}], "era": string, "tone": string, "rules": [string], "cast": [{"name": string, "role": string, "tier": "primary"|"secondary", "arch": string, "who": string}], "gags": [{"name": string, "what": string}], "eps": [{"title": string, "logline": string}]}');
    return L.join('\n');
  }
  // The answer, cleaned: only known fields, short strings, no empty rows
  function clean(r) {
    r = r && typeof r === 'object' ? r : {};
    var out = { title: S(r.title, 120), premise: S(r.premise, 400), era: S(r.era, 160), tone: S(r.tone, 500), rules: A(r.rules).map(function (x) { return S(x, 300); }).filter(Boolean).slice(0, 8) };
    out.locations = A(r.locations).map(function (x) { return { name: S(x && x.name, 80), set: /EXT/i.test(S(x && x.set)) ? 'EXT.' : 'INT.', what: S(x && x.what, 300) }; }).filter(function (x) { return x.name; }).slice(0, 8);
    out.cast = A(r.cast).map(function (x) { var arch = S(x && x.arch, 80), m = ARCHS.filter(function (a) { return a.toLowerCase().indexOf(arch.toLowerCase().replace(/^the /, '')) >= 0 && arch; })[0];
      return { name: S(x && x.name, 80), role: S(x && x.role, 120), tier: S(x && x.tier) === 'secondary' ? 'secondary' : 'primary', arch: m || '', who: S(x && x.who, 300) }; }).filter(function (x) { return x.name; }).slice(0, 10);
    out.gags = A(r.gags).map(function (x) { return { name: S(x && x.name, 80), what: S(x && x.what, 300) }; }).filter(function (x) { return x.name; }).slice(0, 6);
    out.eps = A(r.eps).map(function (x) { return { title: S(x && x.title, 100), logline: S(x && x.logline, 300) }; }).filter(function (x) { return x.title || x.logline; }).slice(0, 26);
    return out;
  }
  var key = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
  // add suggestions to a list without repeating names; each row { ..., on: true (ticked), sug: true (from AI) }
  function addRows(list, rows, field) {
    var seen = {}; (list || []).forEach(function (x) { seen[key(x[field || 'name'])] = 1; });
    return (list || []).concat((rows || []).filter(function (x) { var k = key(x[field || 'name']); if (!k || seen[k]) return false; seen[k] = 1; return true; }).map(function (x) { return Object.assign({ on: true, sug: true }, x); }));
  }

  // Build the show and its bible from the wizard's answers (only ticked rows)
  function build(w, now) {
    now = now || Date.now();
    var PAL = ['#e8b845', '#2ec4b0', '#ee6e9b', '#7fa2e8', '#9b80f2', '#3dbb85', '#c98a5a', '#8daba7'];
    var id = 's' + now.toString(36), name = S(w.title, 120) || 'Untitled show';
    var on = function (l) { return A(l).filter(function (x) { return x && x.on !== false && S(x.name || x.title || x.logline); }); };
    var eps = on(w.eps), n = Math.max(1, Math.min(40, parseInt(w.count, 10) || eps.length || 6));
    var epList = []; for (var i = 0; i < Math.max(n, eps.length); i++) { var e = eps[i] || {}; epList.push({ id: 'ep' + now.toString(36) + '_' + i, num: i + 1, title: S(e.title, 100) || 'Episode ' + (i + 1), logline: S(e.logline, 300), status: 'Not started' }); }
    var cfg = Object.assign({ format: 'single', runtime: 21, pacing: 'classic', jpm: 6, cast: '', styles: [] }, w.cfg || {});
    var show = { id: id, name: name, initial: name.charAt(0).toUpperCase(), c: w.c || PAL[1], cfg: cfg, seasons: [{ n: 1, eps: epList }] };
    var bible = [{ id: 'premise', kind: 'premise', name: 'Premise', role: '', text: S(w.premise, 400), c: '#9aa0aa', art: 'object' }], k = 0;
    on(w.locations).forEach(function (x) { bible.push({ id: 'p' + now.toString(36) + (k++), kind: 'place', name: S(x.name, 80), role: '', setType: x.set === 'EXT.' ? 'EXT.' : 'INT.', match: S(x.name, 80).toUpperCase(), text: S(x.what, 300), c: PAL[k % PAL.length], art: 'place', facts: [] }); });
    on(w.cast).forEach(function (x) { bible.push({ id: 'c' + now.toString(36) + (k++), kind: 'char', name: S(x.name, 80), role: S(x.role, 120), tier: x.tier === 'secondary' ? 'secondary' : 'primary', arch: x.arch || '', text: S(x.who, 300), trait: '', flaw: '', want: '', c: PAL[k % PAL.length], art: 'portrait' }); });
    on(w.gags).forEach(function (x) { bible.push({ id: 'g' + now.toString(36) + (k++), kind: 'gag', name: S(x.name, 80), role: 'Running gag', text: S(x.what, 300), c: PAL[k % PAL.length], art: 'object', keywords: S(x.name, 80).toLowerCase(), who: [], uses: [] }); });
    var rules = on((w.rules || []).map(function (r) { return typeof r === 'string' ? { name: r, on: true } : r; })).map(function (r) { return S(r.name, 300); });
    if (S(w.era)) rules.unshift('When: ' + S(w.era, 160));
    var notes = { tone: S(w.tone, 500), rules: rules };
    if (S(w.summary)) notes.summary = String(w.summary).slice(0, 50000);
    return { show: show, bible: bible, notes: notes };
  }
  var api = { STEPS: STEPS, FORMAT: FORMAT, ARCHS: ARCHS, prompt: prompt, clean: clean, addRows: addRows, build: build };
  root.SC_SHOWWIZ = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
