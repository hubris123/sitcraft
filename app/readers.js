// Lore Garage — reading material: turn a file into story parts (chapters / scenes / episodes / sections) with their text.
// Formats: plain text & Markdown, Fountain, Final Draft (.fdx), subtitles (.srt / .vtt), Word (.docx), EPUB, PDF.
// Script formats reuse Sitcom Garage's own readers (renderer/format.js: SCFormat); PDF uses pdf.js (renderer/vendor/pdfjs,
// passed in as deps.pdfjs). Word and EPUB are zip files: read with a small zip reader here (deflate via the browser's
// DecompressionStream, or deps.inflateRaw in tests). Nothing is sent anywhere: this only reads the file on this computer.
// read(name, bytes, deps) → Promise<{ kind, title, unit, parts: [{ label, title, text, words }], words }>
(function (root) {
  'use strict';
  var NUMWORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty';
  var CHAPTER = new RegExp('^\\s*(chapter|book|part|prologue|epilogue|interlude)\\b(\\s+([0-9]+|[ivxlcdm]+|' + NUMWORDS + ')\\b)?[\\s.:—–-]*(.*)$', 'i');
  var SECTION_WORDS = 4000;

  function words(t) { var m = String(t || '').match(/\S+/g); return m ? m.length : 0; }
  function clean(t) { return String(t || '').replace(/\r\n?/g, '\n').replace(/^﻿/, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
  function decode(bytes) { try { return new TextDecoder('utf-8').decode(bytes); } catch (e) { return String.fromCharCode.apply(null, new Uint8Array(bytes)); } }
  function ents(s) { return String(s || '').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); }).replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); }).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
  function baseTitle(name) { return String(name || 'Untitled').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim(); }
  function part(label, title, text) { text = clean(text); return { label: label, title: String(title || '').trim(), text: text, words: words(text) }; }
  function result(kind, title, unit, parts) {
    parts = parts.filter(function (p) { return p.words > 0; });
    return { kind: kind, title: title, unit: unit, parts: parts, words: parts.reduce(function (n, p) { return n + p.words; }, 0) };
  }

  // ---------- plain text / Markdown: chapter headings, else ~4,000-word sections ----------
  function splitText(text, opts) {
    opts = opts || {};
    var lines = clean(text).split('\n'), heads = [];
    lines.forEach(function (l, i) {
      var s = l.trim(), md = s.match(/^(#{1,2})\s+(.+)$/);
      if (md) heads.push({ i: i, title: md[2].replace(/#+\s*$/, '').trim(), md: md[1].length });
      else if (s.length < 90 && CHAPTER.test(s) && (i === 0 || !lines[i - 1].trim())) heads.push({ i: i, title: s });
    });
    // Markdown: the top level used more than once is the chapter level (a lone "# Title" is the book's title)
    var lvl = heads.filter(function (h) { return h.md === 1; }).length > 1 ? 1 : (heads.some(function (h) { return h.md === 2; }) ? 2 : 0);
    var title = '';
    if (lvl === 2) { var t1 = heads.filter(function (h) { return h.md === 1; })[0]; if (t1) title = t1.title; }
    heads = heads.filter(function (h) { return !h.md || h.md === lvl; });
    if (heads.length >= 2 || (heads.length === 1 && heads[0].i > 0)) {
      var out = [], pre = lines.slice(0, heads[0].i).join('\n');
      if (words(pre) > 150) out.push(part('Opening', 'Opening', pre));
      heads.forEach(function (h, k) { out.push(part('Chapter ' + (out.filter(function (p) { return p.label !== 'Opening'; }).length + 1), h.title, lines.slice(h.i + 1, k + 1 < heads.length ? heads[k + 1].i : lines.length).join('\n'))); });
      return { unit: 'chapter', parts: out, title: title };
    }
    // no chapters: sections of about 4,000 words, cut at paragraph breaks
    var paras = clean(text).split(/\n\s*\n/), cur = [], n = 0, outS = [];
    var flush = function () { if (cur.length) { outS.push(part('Section ' + (outS.length + 1), '', cur.join('\n\n'))); cur = []; n = 0; } };
    paras.forEach(function (p) { cur.push(p); n += words(p); if (n >= (opts.sectionWords || SECTION_WORDS)) flush(); });
    flush();
    return { unit: 'section', parts: outS, title: title };
  }

  // ---------- scripts: Fountain / Final Draft / screenplay PDFs → scenes ----------
  function scenesFromEls(els) {
    var out = [], cur = null, n = 0;
    (els || []).forEach(function (e) {
      if (e.type === 'heading') { n++; cur = { label: 'Scene ' + n, title: e.text, lines: [] }; out.push(cur); return; }
      if (!cur) { cur = { label: 'Opening', title: 'Before the first scene', lines: [] }; out.push(cur); }
      var t = String(e.text || '');
      if (e.type === 'character') cur.lines.push('\n' + t + ':'); else if (e.type === 'dialogue' || e.type === 'paren') cur.lines.push('  ' + t); else if (e.type !== 'act') cur.lines.push(t);
    });
    return out.map(function (s) { return part(s.label, s.title, s.lines.join('\n')); });
  }

  // ---------- subtitles / transcripts ----------
  function fromSubtitles(text) {
    return clean(text).split('\n').filter(function (l) {
      var s = l.trim();
      return s && !/^WEBVTT/i.test(s) && !/^\d+$/.test(s) && !/-->/.test(s) && !/^(NOTE|STYLE|REGION)\b/.test(s);
    }).map(function (l) { return l.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '').trim(); }).join('\n');
  }
  function episodeLabel(name) { var m = String(name).match(/s(\d{1,2})\s*[ ._-]?\s*e(\d{1,3})/i) || String(name).match(/(\d{1,2})x(\d{1,3})/i); return m ? 'S' + (+m[1]) + ' E' + (+m[2]) : ''; }

  // ---------- zip (Word, EPUB) ----------
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function inflateRaw(data, deps) {
    if (deps && deps.inflateRaw) return Promise.resolve(deps.inflateRaw(data));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('no_inflate'));
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close();
    return new Response(ds.readable).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  // → { names: [...], get(name) → Promise<Uint8Array> }
  function unzip(bytes, deps) {
    var b = new Uint8Array(bytes), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not_zip');
    var count = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {};
    for (var k = 0; k < count; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error('bad_zip');
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), xlen = u16(b, off + 30), clen = u16(b, off + 32), loc = u32(b, off + 42);
      var name = decode(b.subarray(off + 46, off + 46 + nlen));
      files[name] = { method: method, csize: csize, loc: loc };
      off += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(files),
      get: function (name) {
        var f = files[name]; if (!f) return Promise.resolve(null);
        var o = f.loc, start = o + 30 + u16(b, o + 26) + u16(b, o + 28), data = b.subarray(start, start + f.csize);
        if (f.method === 0) return Promise.resolve(data);
        if (f.method === 8) return inflateRaw(data, deps);
        return Promise.reject(new Error('zip_method'));
      },
      text: function (name) { return this.get(name).then(function (d) { return d ? decode(d) : null; }); }
    };
  }

  // ---------- Word (.docx): headings → chapters ----------
  function fromDocx(bytes, name, deps) {
    var z = unzip(bytes, deps);
    return Promise.all([z.text('word/document.xml'), z.text('docProps/core.xml')]).then(function (r) {
      var xml = r[0]; if (!xml) throw new Error('not_docx');
      var paras = [];
      (xml.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || []).forEach(function (p) {
        var st = (p.match(/<w:pStyle w:val="([^"]+)"/) || [])[1] || '';
        var t = ents((p.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').match(/<w:t(?: [^>]*)?>[^<]*<\/w:t>|\t|\n/g) || []).map(function (x) { return x.replace(/<[^>]+>/g, ''); }).join(''));
        paras.push({ style: st, text: t });
      });
      var title = ents(((r[1] || '').match(/<dc:title>([^<]*)<\/dc:title>/) || [])[1] || '');
      var lev = function (s) { var m = s.match(/^(?:Heading|heading)\s*([1-9])$/) || s.match(/^Heading([1-9])$/); return m ? +m[1] : (/^Title$/i.test(s) ? 0 : -1); };
      var counts = {}; paras.forEach(function (p) { var l = lev(p.style); if (l > 0) counts[l] = (counts[l] || 0) + 1; });
      var L = counts[1] > 1 ? 1 : (counts[2] > 1 ? 2 : (counts[1] ? 1 : 0));
      if (!title) { var tp = paras.filter(function (p) { return lev(p.style) === 0; })[0]; if (tp) title = tp.text; }
      if (!L) { var sp = splitText(paras.map(function (p) { return p.text; }).join('\n\n')); return result('docx', title || sp.title || baseTitle(name), sp.unit, sp.parts); }
      var out = [], cur = null, pre = [];
      paras.forEach(function (p) {
        var l = lev(p.style);
        if (l === L) { cur = { title: p.text, lines: [] }; out.push(cur); return; }
        if (l === 0) return;
        (cur ? cur.lines : pre).push(p.text);
      });
      var parts = out.map(function (c, i) { return part('Chapter ' + (i + 1), c.title, c.lines.join('\n\n')); });
      if (words(pre.join(' ')) > 150) parts.unshift(part('Opening', 'Opening', pre.join('\n\n')));
      return result('docx', title || baseTitle(name), 'chapter', parts);
    });
  }

  // ---------- EPUB: the reading order (spine) → chapters ----------
  function htmlText(h) {
    return ents(String(h || '').replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n\n').replace(/<[^>]+>/g, ''));
  }
  function fromEpub(bytes, name, deps) {
    var z = unzip(bytes, deps);
    return z.text('META-INF/container.xml').then(function (c) {
      var opfPath = ((c || '').match(/full-path="([^"]+)"/) || [])[1]; if (!opfPath) throw new Error('not_epub');
      var dir = opfPath.indexOf('/') >= 0 ? opfPath.replace(/[^/]+$/, '') : '';
      return z.text(opfPath).then(function (opf) {
        var title = ents(((opf || '').match(/<dc:title[^>]*>([^<]*)<\/dc:title>/) || [])[1] || '');
        var items = {}; ((opf || '').match(/<item\b[^>]*>/g) || []).forEach(function (it) { var id = (it.match(/\bid="([^"]+)"/) || [])[1], href = (it.match(/\bhref="([^"]+)"/) || [])[1], mt = (it.match(/media-type="([^"]+)"/) || [])[1] || ''; if (id && href) items[id] = { href: decodeURIComponent(href), mt: mt, nav: /properties="[^"]*nav/.test(it) }; });
        var spine = ((opf || '').match(/<itemref\b[^>]*>/g) || []).map(function (r) { return (r.match(/idref="([^"]+)"/) || [])[1]; }).filter(function (id) { return items[id] && /html/.test(items[id].mt) && !items[id].nav; });
        return Promise.all(spine.map(function (id) { return z.text(dir + items[id].href); })).then(function (docs) {
          var parts = [];
          docs.forEach(function (h) {
            if (!h) return;
            var head = htmlText((h.match(/<h[12][^>]*>[\s\S]*?<\/h[12]>/i) || [''])[0]).trim() || htmlText((h.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
            var body = htmlText((h.match(/<body[\s\S]*<\/body>/i) || [h])[0]);
            if (head && body.trim().indexOf(head) === 0) body = body.trim().slice(head.length);
            if (words(body) < 150 && !CHAPTER.test(head)) return;   // cover, contents, copyright page…
            parts.push(part('Chapter ' + (parts.length + 1), head, body));
          });
          return result('epub', title || baseTitle(name), 'chapter', parts);
        });
      });
    });
  }

  // ---------- PDF: a screenplay (scenes) or a book / document (chapters, else sections) ----------
  function fromPdf(bytes, name, deps) {
    var L = deps && deps.pdfjs; if (!L) return Promise.reject(new Error('no_pdfjs'));
    return L.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise.then(function (doc) {
      var pages = [], n = doc.numPages, p = Promise.resolve();
      for (var i = 1; i <= n; i++) (function (k) {
        p = p.then(function () { return doc.getPage(k); }).then(function (pg) {
          var vp = pg.getViewport({ scale: 1 });
          return pg.getTextContent().then(function (tc) { pages.push({ w: vp.width, h: vp.height, items: tc.items.map(function (it) { return { x: it.transform[4], y: it.transform[5], str: it.str, w: it.width }; }) }); });
        });
      })(i);
      return p.then(function () {
        var all = pages.map(function (pg) { return pg.items.map(function (it) { return it.str; }).join(' '); }).join('\n');
        var heads = (all.match(/(^|\s)(INT|EXT|INT\.?\/EXT|I\/E)\.\s+[A-Z]/g) || []).length;
        var F = root.SCFormat || (deps && deps.format);
        if (F && heads >= 3) return result('pdf', baseTitle(name), 'scene', scenesFromEls(F.fromPdfLines(pages)));
        // a book / document: lines in reading order, then chapters
        var text = pages.map(function (pg) {
          var lines = [], items = pg.items.filter(function (it) { return it.str && it.str.trim(); }).sort(function (a, b) { return b.y - a.y || a.x - b.x; });
          items.forEach(function (it) { var l = lines.filter(function (x) { return Math.abs(x.y - it.y) < 2.5; })[0]; if (!l) { l = { y: it.y, s: [] }; lines.push(l); } l.s.push(it); });
          return lines.map(function (l) { return l.s.sort(function (a, b) { return a.x - b.x; }).map(function (x) { return x.str; }).join(' ').replace(/\s+/g, ' ').trim(); })
            .filter(function (t) { return !/^(page\s*)?\d+$/i.test(t); }).join('\n');
        }).join('\n\n');
        var sp = splitText(text);
        return result('pdf', sp.title || baseTitle(name), sp.unit, sp.parts);
      });
    });
  }

  var KINDS = { txt: 'text', text: 'text', md: 'markdown', markdown: 'markdown', fountain: 'fountain', spmd: 'fountain', fdx: 'fdx', srt: 'subtitles', vtt: 'subtitles', docx: 'docx', epub: 'epub', pdf: 'pdf' };
  function kindOf(name) { var ext = String(name || '').toLowerCase().replace(/^.*\./, ''); return KINDS[ext] || ''; }
  function read(name, bytes, deps) {
    deps = deps || {};
    var kind = kindOf(name), F = root.SCFormat || deps.format;
    try {
      if (kind === 'docx') return fromDocx(bytes, name, deps);
      if (kind === 'epub') return fromEpub(bytes, name, deps);
      if (kind === 'pdf') return fromPdf(bytes, name, deps);
      var text = decode(bytes);
      if (kind === 'fountain' || kind === 'fdx') {
        if (!F) return Promise.reject(new Error('no_format'));
        var r = kind === 'fdx' ? F.fromFdx(text, deps.DOMParser) : F.fromFountain(text);
        return Promise.resolve(result(kind, r.title || baseTitle(name), 'scene', scenesFromEls(r.els)));
      }
      if (kind === 'subtitles') return Promise.resolve(result(kind, baseTitle(name), 'episode', [part(episodeLabel(name) || 'Episode', baseTitle(name), fromSubtitles(text))]));
      if (kind === 'text' || kind === 'markdown') {
        // a transcript or subtitles saved as .txt reads fine as text; a whole script in .txt becomes scenes
        var sc = (text.match(/^\s*(INT|EXT|INT\.?\/EXT|I\/E)[. ]/gm) || []).length;
        if (F && sc >= 3) { var fr = F.fromFountain(text); return Promise.resolve(result(kind, fr.title || baseTitle(name), 'scene', scenesFromEls(fr.els))); }
        var sp = splitText(text);
        return Promise.resolve(result(kind, sp.title || baseTitle(name), sp.unit, sp.parts));
      }
      return Promise.reject(new Error('unsupported'));
    } catch (e) { return Promise.reject(e); }
  }
  var api = { read: read, kindOf: kindOf, splitText: splitText, unzip: unzip, words: words, KINDS: KINDS,
    ACCEPT: '.txt,.md,.markdown,.fountain,.spmd,.fdx,.srt,.vtt,.docx,.epub,.pdf' };
  root.SCReaders = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
