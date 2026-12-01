/* Đọc – hiển thị – sửa – ghi tệp .docx, giữ nguyên định dạng gốc. Cần JSZip. */
(function (root) {
  'use strict';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
  const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  const VML = 'urn:schemas-microsoft-com:vml';
  const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

  const kids = (n, name, ns) => n ? [...n.childNodes].filter(c => c.nodeType === 1 && (!name || c.localName === name) && (!ns || c.namespaceURI === (ns || W))) : [];
  const kid = (n, name, ns) => kids(n, name, ns || W)[0] || null;
  const wa = (n, name) => n ? (n.getAttributeNS(W, name) ?? n.getAttribute('w:' + name)) : null;
  const tw2pt = v => (parseFloat(v) || 0) / 20;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const onOff = el => { if (!el) return undefined; const v = wa(el, 'val'); return !(v === '0' || v === 'false' || v === 'off'); };

  function parseXML(str) { return new DOMParser().parseFromString(str, 'application/xml'); }

  /* Nằm trong vùng không kiểm tra (fallback, textbox, bản xoá)? */
  function isExcluded(node, stopAt) {
    for (let n = node.parentNode; n && n !== stopAt; n = n.parentNode) {
      if (n.nodeType !== 1) continue;
      if (n.namespaceURI === MC && n.localName === 'Fallback') return true;
      if (n.namespaceURI === W && (n.localName === 'txbxContent' || n.localName === 'del' || n.localName === 'moveFrom')) return true;
    }
    return false;
  }
  function ownerP(node) { for (let n = node.parentNode; n; n = n.parentNode) if (n.nodeType === 1 && n.namespaceURI === W && n.localName === 'p') return n; return null; }

  /* ---------- Trích văn bản + bản đồ vị trí ---------- */
  function extract(doc, notes) {
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    const bodyParas = [...body.getElementsByTagNameNS(W, 'p')].filter(p => !isExcluded(p, body));
    const pInfo = new Map(), segOf = new Map();
    const paras = [], refs = [];
    let text = '', pos = 0;
    const addPara = (p, extra) => {
      if (paras.length) { text += '\n'; pos++; }
      const idx = paras.length; paras.push(p);
      const info = Object.assign({ start: pos, segs: [], idx }, extra || {});
      const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_ELEMENT);
      let n, first = true;
      while ((n = walker.nextNode())) {
        if (n.namespaceURI !== W) continue;
        const ln = n.localName;
        if ((ln === 'footnoteReference' || ln === 'endnoteReference') && ownerP(n) === p && !isExcluded(n, p)) {
          refs.push({ kind: ln[0] === 'f' ? 'fn' : 'en', id: wa(n, 'id'), pos, node: n, para: idx }); continue;
        }
        let s = null;
        if (ln === 't') s = n.textContent;
        else if ((ln === 'tab' || ln === 'br' || ln === 'cr' || ln === 'noBreakHyphen') && n.parentNode && n.parentNode.localName === 'r') s = ln === 'tab' ? '\t' : ln === 'noBreakHyphen' ? '-' : '\n';
        if (s === null) continue;
        if (ownerP(n) !== p || isExcluded(n, p)) continue;
        let off = 0;
        // chú thích: bỏ qua khoảng trắng Word tự chèn sau số chú thích
        if (info.note && first) { if (ln === 'tab') { first = false; continue; } off = s.length - s.replace(/^[\s ]+/, '').length; s = s.slice(off); }
        if (s) first = false;
        const seg = { node: n, kind: ln, start: pos, end: pos + s.length, off };
        info.segs.push(seg); segOf.set(n, seg);
        text += s; pos += s.length;
      }
      info.end = pos;
      pInfo.set(p, info);
    };
    bodyParas.forEach(p => addPara(p));
    const bodyEnd = pos;
    const noteList = [], refNum = new Map();
    if (notes) for (const kind of ['fn', 'en']) {
      const nd = notes[kind]; if (!nd) continue;
      const tag = kind === 'fn' ? 'footnote' : 'endnote';
      const all = [...nd.getElementsByTagNameNS(W, tag)].filter(n => { const t = wa(n, 'type'); return !t || t === 'normal'; });
      const byId = new Map(all.map(n => [wa(n, 'id'), n]));
      const order = [];
      for (const r of refs) if (r.kind === kind && !order.includes(r.id)) order.push(r.id);
      const referenced = new Set(order);
      for (const n of all) if (!order.includes(wa(n, 'id'))) order.push(wa(n, 'id'));
      let num = 0;
      for (const id of order) {
        const nn = byId.get(id);
        if (referenced.has(id)) refNum.set(kind + ':' + id, ++num);
        if (!nn) { noteList.push({ kind, id, num: refNum.get(kind + ':' + id), missing: true, paras: [], start: pos, end: pos }); continue; }
        const ps = [...nn.getElementsByTagNameNS(W, 'p')];
        const nInfo = { kind, id, num: refNum.get(kind + ':' + id) || null, node: nn, referenced: referenced.has(id), paras: [] };
        ps.forEach((p, k) => { addPara(p, { note: kind, noteId: id }); nInfo.paras.push(pInfo.get(p).idx); if (k === 0) nInfo.start = pInfo.get(p).start; });
        nInfo.end = pos; if (nInfo.start == null) nInfo.start = pos;
        noteList.push(nInfo);
      }
    }
    return { text, paras, pInfo, segOf, refs, notes: noteList, refNum, bodyEnd, bodyCount: bodyParas.length };
  }
  const extractD = D => Object.assign(extract(D.doc, { fn: D.fn, en: D.en }), { doc: D.doc });

  /* ---------- Sửa văn bản trực tiếp trong XML ---------- */
  function setT(node, str) {
    node.textContent = str;
    node.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  }
  function replaceRange(model, s, e, rep) {
    const segs = [];
    for (const info of model.pInfo.values()) {
      if (info.end < s || info.start > e) continue;
      for (const g of info.segs) if (g.start < e && g.end > s || (s === e && g.start <= s && g.end >= s)) segs.push(g);
    }
    if (!segs.length) return false;
    let placed = false;
    for (const g of segs) {
      if (g.kind === 't') {
        const txt = g.node.textContent, off = g.off || 0;
        const a = Math.max(s, g.start) - g.start + off, b = Math.min(e, g.end) - g.start + off;
        setT(g.node, txt.slice(0, a) + (placed ? '' : rep) + txt.slice(b));
        placed = true;
      } else if (g.start >= s && g.end <= e) {
        if (!placed && rep) { // thay ký tự tab/xuống dòng bằng chữ
          const t = g.node.ownerDocument.createElementNS(W, 'w:t'); setT(t, rep);
          g.node.parentNode.replaceChild(t, g.node); placed = true;
        } else g.node.parentNode.removeChild(g.node);
      }
    }
    return true;
  }

  /* ---------- Bôi vàng khi xuất tệp ---------- */
  const RPR_AFTER_HL = ['u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];
  function addHighlight(run, color) {
    const doc = run.ownerDocument;
    let rPr = kid(run, 'rPr');
    if (!rPr) { rPr = doc.createElementNS(W, 'w:rPr'); run.insertBefore(rPr, run.firstChild); }
    kids(rPr, 'highlight').forEach(h => rPr.removeChild(h));
    const hl = doc.createElementNS(W, 'w:highlight'); hl.setAttributeNS(W, 'w:val', color || 'yellow');
    const ref = kids(rPr).find(c => c.namespaceURI === W && RPR_AFTER_HL.includes(c.localName));
    rPr.insertBefore(hl, ref || null);
  }
  function highlightAll(model, issues) {
    const byRun = new Map();
    for (const is of issues) {
      for (const info of model.pInfo.values()) {
        if (info.end <= is.start || info.start >= is.end) continue;
        for (const g of info.segs) {
          if (!(g.start < is.end && g.end > is.start)) continue;
          const run = g.node.parentNode;
          if (!run || run.localName !== 'r') continue;
          if (!byRun.has(run)) byRun.set(run, new Map());
          const m = byRun.get(run);
          if (!m.has(g.node)) m.set(g.node, []);
          m.get(g.node).push([Math.max(is.start, g.start) - g.start + (g.off || 0), Math.min(is.end, g.end) - g.start + (g.off || 0)]);
        }
      }
    }
    for (const [run, nodes] of byRun) {
      const doc = run.ownerDocument;
      const rPr = kid(run, 'rPr');
      const mk = (children, hl) => {
        const r = doc.createElementNS(W, 'w:r');
        for (const at of [...run.attributes]) r.setAttributeNode(at.cloneNode());
        if (rPr) r.appendChild(rPr.cloneNode(true));
        children.forEach(c => r.appendChild(c));
        if (hl) addHighlight(r);
        return r;
      };
      const tNode = str => { const t = doc.createElementNS(W, 'w:t'); setT(t, str); return t; };
      const out = []; let cur = [];
      const flush = () => { if (cur.length) out.push(mk(cur, false)); cur = []; };
      for (const c of [...run.childNodes]) {
        if (c === rPr) continue;
        const ranges = nodes.get(c);
        if (!ranges) { cur.push(c.cloneNode(true)); continue; }
        if (c.localName !== 't') { flush(); out.push(mk([c.cloneNode(true)], true)); continue; }
        ranges.sort((x, y) => x[0] - y[0]);
        const txt = c.textContent; let p = 0;
        for (let [a, b] of ranges) {
          a = Math.max(a, p); if (b <= a) continue;
          if (a > p) cur.push(tNode(txt.slice(p, a)));
          flush(); out.push(mk([tNode(txt.slice(a, b))], true)); p = b;
        }
        if (p < txt.length) cur.push(tNode(txt.slice(p)));
      }
      flush();
      const parent = run.parentNode;
      out.forEach(r => parent.insertBefore(r, run));
      parent.removeChild(run);
    }
  }

  /* ---------- Tải tệp ---------- */
  async function load(arrayBuffer) {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docPath = await mainPath(zip);
    const get = async p => { const f = zip.file(p); return f ? f.async('string') : null; };
    const dir = docPath.replace(/[^/]+$/, '');
    const docXml = await get(docPath);
    if (!docXml) throw new Error('không tìm thấy nội dung tài liệu');
    const D = {
      zip, docPath, dir,
      doc: parseXML(docXml),
      styles: parseXML((await get(dir + 'styles.xml')) || '<w:styles xmlns:w="' + W + '"/>'),
      numbering: (await get(dir + 'numbering.xml')) ? parseXML(await get(dir + 'numbering.xml')) : null,
      rels: await loadRels(zip, docPath),
      theme: null, media: new Map(), parts: new Map()
    };
    const themeT = Object.entries(D.rels).find(([, r]) => /theme$/.test(r.type));
    if (themeT) { const tx = await get(resolve(dir, themeT[1].target)); if (tx) D.theme = parseXML(tx); }
    // ảnh
    for (const [id, r] of Object.entries(D.rels)) {
      if (/\/image$/.test(r.type) && r.mode !== 'External') {
        const f = zip.file(resolve(dir, r.target));
        if (f) { const b = await f.async('blob'); D.media.set(id, URL.createObjectURL(new Blob([b], { type: mimeOf(r.target) }))); }
      }
      if (/\/(header|footer)$/.test(r.type)) {
        const p = resolve(dir, r.target); const x = await get(p);
        if (x) D.parts.set(id, { doc: parseXML(x), rels: await loadRels(zip, p), media: new Map(), path: p });
      }
    }
    for (const part of D.parts.values()) {
      for (const [id, r] of Object.entries(part.rels)) if (/\/image$/.test(r.type)) {
        const f = zip.file(resolve(part.path.replace(/[^/]+$/, ''), r.target));
        if (f) part.media.set(id, URL.createObjectURL(new Blob([await f.async('blob')], { type: mimeOf(r.target) })));
      }
    }
    for (const [id, r] of Object.entries(D.rels)) {
      if (/\/footnotes$/.test(r.type)) { D.fnPath = resolve(dir, r.target); const x = await get(D.fnPath); if (x) D.fn = parseXML(x); }
      if (/\/endnotes$/.test(r.type)) { D.enPath = resolve(dir, r.target); const x = await get(D.enPath); if (x) D.en = parseXML(x); }
    }
    D.model = extractD(D);
    D.history = [];
    return D;
  }
  function mimeOf(p) { const e = p.split('.').pop().toLowerCase(); return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp', emf: 'image/emf', wmf: 'image/wmf', tif: 'image/tiff', tiff: 'image/tiff' }[e] || 'application/octet-stream'; }
  function resolve(dir, target) {
    if (target.startsWith('/')) return target.slice(1);
    const parts = (dir + target).split('/'); const out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.') out.push(p); }
    return out.join('/');
  }
  async function mainPath(zip) {
    const rels = zip.file('_rels/.rels');
    if (rels) {
      const d = parseXML(await rels.async('string'));
      for (const r of d.getElementsByTagName('Relationship')) if (/officeDocument$/.test(r.getAttribute('Type'))) return r.getAttribute('Target').replace(/^\//, '');
    }
    return 'word/document.xml';
  }
  async function loadRels(zip, partPath) {
    const p = partPath.replace(/([^/]+)$/, '_rels/$1.rels');
    const f = zip.file(p); const out = {};
    if (!f) return out;
    const d = parseXML(await f.async('string'));
    for (const r of d.getElementsByTagName('Relationship')) out[r.getAttribute('Id')] = { type: r.getAttribute('Type'), target: r.getAttribute('Target'), mode: r.getAttribute('TargetMode') };
    return out;
  }

  /* ---------- Lưu tệp ---------- */
  function serialize(doc) {
    let s = new XMLSerializer().serializeToString(doc);
    if (!s.startsWith('<?xml')) s = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s;
    return s;
  }
  async function save(D, issues) {
    let xml = serialize(D.doc), fnx = D.fn ? serialize(D.fn) : null, enx = D.en ? serialize(D.en) : null;
    if (issues && issues.length) {
      const c = { doc: parseXML(xml), fn: fnx ? parseXML(fnx) : null, en: enx ? parseXML(enx) : null };
      const m = extract(c.doc, { fn: c.fn, en: c.en });
      highlightAll(m, issues);
      xml = serialize(c.doc); if (c.fn) fnx = serialize(c.fn); if (c.en) enx = serialize(c.en);
    }
    D.zip.file(D.docPath, xml);
    if (fnx) D.zip.file(D.fnPath, fnx);
    if (enx) D.zip.file(D.enPath, enx);
    return D.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  /* ---------- Sửa + hoàn tác ---------- */
  function snapshot(D) { D.history.push({ doc: serialize(D.doc), fn: D.fn ? serialize(D.fn) : null, en: D.en ? serialize(D.en) : null }); if (D.history.length > 50) D.history.shift(); }
  function applyFix(D, s, e, rep) { snapshot(D); replaceRange(D.model, s, e, rep); D.model = extractD(D); }
  function applyMany(D, list) {
    snapshot(D);
    [...list].sort((a, b) => b.start - a.start).forEach(f => replaceRange(D.model, f.start, f.end, f.rep));
    D.model = extractD(D);
  }
  function undo(D) {
    if (!D.history.length) return false;
    const h = D.history.pop();
    D.doc = parseXML(h.doc); if (h.fn) D.fn = parseXML(h.fn); if (h.en) D.en = parseXML(h.en);
    D.model = extractD(D);
    return true;
  }

  /* ================== HIỂN THỊ ================== */
  function Styles(D) {
    const st = D.styles;
    const byId = {};
    for (const s of st.getElementsByTagNameNS(W, 'style')) byId[wa(s, 'styleId')] = s;
    const dd = kid(st.documentElement, 'docDefaults');
    const defR = dd && kid(kid(dd, 'rPrDefault'), 'rPr');
    const defP = dd && kid(kid(dd, 'pPrDefault'), 'pPr');
    const defaultPStyle = [...st.getElementsByTagNameNS(W, 'style')].find(s => wa(s, 'type') === 'paragraph' && (wa(s, 'default') === '1' || wa(s, 'default') === 'true'));
    const defaultTStyle = [...st.getElementsByTagNameNS(W, 'style')].find(s => wa(s, 'type') === 'table' && (wa(s, 'default') === '1' || wa(s, 'default') === 'true'));
    const chain = id => { const out = []; let g = 0; while (id && byId[id] && g++ < 20) { out.unshift(byId[id]); id = wa(kid(byId[id], 'basedOn'), 'val'); } return out; };
    const theme = {};
    if (D.theme) {
      const maj = D.theme.getElementsByTagNameNS(A_NS, 'majorFont')[0], min = D.theme.getElementsByTagNameNS(A_NS, 'minorFont')[0];
      theme.major = maj && kid(maj, 'latin', A_NS) && kid(maj, 'latin', A_NS).getAttribute('typeface');
      theme.minor = min && kid(min, 'latin', A_NS) && kid(min, 'latin', A_NS).getAttribute('typeface');
    }
    return { byId, defR, defP, chain, theme, defaultPStyle: defaultPStyle ? wa(defaultPStyle, 'styleId') : null, defaultTStyle: defaultTStyle ? wa(defaultTStyle, 'styleId') : null };
  }

  function applyRPr(o, rPr, S) {
    if (!rPr) return o;
    for (const c of kids(rPr)) {
      if (c.namespaceURI !== W) continue;
      switch (c.localName) {
        case 'b': o.b = onOff(c); break;
        case 'i': o.i = onOff(c); break;
        case 'strike': o.strike = onOff(c); break;
        case 'dstrike': o.strike = onOff(c); break;
        case 'caps': o.caps = onOff(c); break;
        case 'smallCaps': o.smallCaps = onOff(c); break;
        case 'vanish': o.hidden = onOff(c); break;
        case 'u': { const v = wa(c, 'val'); o.u = v && v !== 'none' ? v : null; break; }
        case 'sz': o.sz = parseFloat(wa(c, 'val')) / 2; break;
        case 'color': { const v = wa(c, 'val'); o.color = v && v !== 'auto' ? '#' + v : null; break; }
        case 'highlight': { const v = wa(c, 'val'); o.hl = v && v !== 'none' ? v : null; break; }
        case 'shd': { const f = wa(c, 'fill'); if (f && f !== 'auto') o.shd = '#' + f; break; }
        case 'vertAlign': o.va = wa(c, 'val'); break;
        case 'spacing': o.spacing = tw2pt(wa(c, 'val')); break;
        case 'rFonts': {
          let f = wa(c, 'ascii') || wa(c, 'hAnsi');
          const th = wa(c, 'asciiTheme') || wa(c, 'hAnsiTheme');
          if (!f && th) f = /major/i.test(th) ? S.theme.major : S.theme.minor;
          if (f) o.font = f;
          break;
        }
      }
    }
    return o;
  }
  function mergePPr(o, pPr) {
    if (!pPr) return o;
    for (const c of kids(pPr)) {
      if (c.namespaceURI !== W) continue;
      switch (c.localName) {
        case 'jc': o.jc = wa(c, 'val'); break;
        case 'ind': {
          const l = wa(c, 'left') ?? wa(c, 'start'), r = wa(c, 'right') ?? wa(c, 'end');
          if (l != null) o.indL = tw2pt(l);
          if (r != null) o.indR = tw2pt(r);
          if (wa(c, 'firstLine') != null) { o.first = tw2pt(wa(c, 'firstLine')); o.hanging = 0; }
          if (wa(c, 'hanging') != null) { o.hanging = tw2pt(wa(c, 'hanging')); o.first = 0; }
          break;
        }
        case 'spacing': {
          if (wa(c, 'before') != null) o.before = tw2pt(wa(c, 'before'));
          if (wa(c, 'after') != null) o.after = tw2pt(wa(c, 'after'));
          if (wa(c, 'line') != null) { o.line = parseFloat(wa(c, 'line')); o.lineRule = wa(c, 'lineRule') || 'auto'; }
          if (wa(c, 'beforeAutospacing') === '1') o.before = 14;
          if (wa(c, 'afterAutospacing') === '1') o.after = 14;
          break;
        }
        case 'numPr': {
          const id = wa(kid(c, 'numId'), 'val'), lv = wa(kid(c, 'ilvl'), 'val');
          if (id != null) o.numId = id;
          if (lv != null) o.ilvl = +lv;
          break;
        }
        case 'pageBreakBefore': o.pbb = onOff(c); break;
        case 'shd': { const f = wa(c, 'fill'); if (f && f !== 'auto') o.shd = '#' + f; break; }
        case 'pBdr': o.pBdr = c; break;
        case 'contextualSpacing': o.ctxSp = onOff(c); break;
      }
    }
    return o;
  }

  function cssRun(r) {
    let css = '';
    if (r.font) css += "font-family:'" + r.font.replace(/['"]/g, '') + "'," + fallbackFont(r.font) + ';';
    if (r.sz) css += 'font-size:' + r.sz + 'pt;';
    if (r.b) css += 'font-weight:bold;';
    if (r.i) css += 'font-style:italic;';
    const deco = [];
    if (r.u) deco.push('underline');
    if (r.strike) deco.push('line-through');
    if (deco.length) css += 'text-decoration:' + deco.join(' ') + (r.u === 'double' ? ' double' : r.u === 'dotted' ? ' dotted' : r.u === 'dash' ? ' dashed' : r.u === 'wave' ? ' wavy' : '') + ';';
    if (r.color) css += 'color:' + r.color + ';';
    if (r.hl) css += 'background:' + (HL[r.hl] || r.hl) + ';';
    else if (r.shd) css += 'background:' + r.shd + ';';
    if (r.caps) css += 'text-transform:uppercase;';
    if (r.smallCaps) css += 'font-variant:small-caps;';
    if (r.spacing) css += 'letter-spacing:' + r.spacing + 'pt;';
    if (r.va === 'superscript') css += 'vertical-align:super;font-size:' + ((r.sz || 11) * 0.65) + 'pt;';
    if (r.va === 'subscript') css += 'vertical-align:sub;font-size:' + ((r.sz || 11) * 0.65) + 'pt;';
    return css;
  }
  const HL = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000' };
  function fallbackFont(f) { return /arial|calibri|helvetica|tahoma|verdana|segoe|roboto|cambria/i.test(f) ? (/cambria/i.test(f) ? 'Georgia,serif' : 'Arial,Helvetica,sans-serif') : /courier|consol|mono/i.test(f) ? "'Courier New',monospace" : "'Times New Roman',Times,serif"; }

  /* Đánh số tự động */
  function Numbering(D) {
    const N = D.numbering; const nums = {}, abs = {};
    if (N) {
      for (const a of N.getElementsByTagNameNS(W, 'abstractNum')) abs[wa(a, 'abstractNumId')] = a;
      for (const n of N.getElementsByTagNameNS(W, 'num')) nums[wa(n, 'numId')] = n;
    }
    const counters = {};
    const lvlOf = (numId, ilvl) => {
      const n = nums[numId]; if (!n) return null;
      const ov = kids(n, 'lvlOverride').find(o => +wa(o, 'ilvl') === ilvl);
      if (ov && kid(ov, 'lvl')) return { lvl: kid(ov, 'lvl'), start: ov };
      const a = abs[wa(kid(n, 'abstractNumId'), 'val')]; if (!a) return null;
      let lvl = kids(a, 'lvl').find(l => +wa(l, 'ilvl') === ilvl);
      const link = kid(a, 'numStyleLink');
      return lvl ? { lvl, start: ov && kid(ov, 'startOverride') } : null;
    };
    const fmt = (n, f) => {
      switch (f) {
        case 'lowerLetter': return alpha(n).toLowerCase();
        case 'upperLetter': return alpha(n);
        case 'lowerRoman': return roman(n).toLowerCase();
        case 'upperRoman': return roman(n);
        case 'decimalZero': return (n < 10 ? '0' : '') + n;
        case 'none': return '';
        default: return String(n);
      }
    };
    return {
      label(numId, ilvl) {
        if (!numId || numId === '0') return null;
        const L = lvlOf(numId, ilvl); if (!L) return null;
        const c = counters[numId] || (counters[numId] = []);
        const startOf = k => { const x = lvlOf(numId, k); const so = x && x.start && kid(x.start, 'startOverride') ? kid(x.start, 'startOverride') : (x && x.start && x.start.localName === 'startOverride' ? x.start : null); return so ? +wa(so, 'val') : x ? +(wa(kid(x.lvl, 'start'), 'val') || 1) : 1; };
        for (let k = 0; k < ilvl; k++) if (c[k] == null) c[k] = startOf(k);
        c[ilvl] = c[ilvl] == null ? startOf(ilvl) : c[ilvl] + 1;
        c.length = ilvl + 1;
        const numFmt = wa(kid(L.lvl, 'numFmt'), 'val') || 'decimal';
        let txt = wa(kid(L.lvl, 'lvlText'), 'val') || '';
        if (numFmt === 'bullet') txt = BUL[txt] || txt || '•';
        else txt = txt.replace(/%(\d)/g, (_, d) => { const k = +d - 1; const x = lvlOf(numId, k); const f = x ? wa(kid(x.lvl, 'numFmt'), 'val') : 'decimal'; return fmt(c[k] || 1, f); });
        const pPr = kid(L.lvl, 'pPr'), rPr = kid(L.lvl, 'rPr');
        const suff = wa(kid(L.lvl, 'suff'), 'val') || 'tab';
        return { txt, pPr, rPr, suff };
      }
    };
  }
  const BUL = { '': '•', '': '▪', '': '➢', '': '❖', '': '✓', '': '□', '': '●', '': '■', '': '❑', 'o': '◦', '-': '–', '': '–' };
  function alpha(n) { let s = ''; while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; }
  function roman(n) { const m = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; for (const [v, r] of m) while (n >= v) { s += r; n -= v; } return s; }

  /* Bộ dựng HTML: chia trang */
  function render(D, container, issues, opts) {
    opts = opts || {};
    const S = Styles(D), NUM = Numbering(D);
    const model = D.model;
    const doc = D.doc;
    const body = doc.getElementsByTagNameNS(W, 'body')[0];
    const markerMode = doc.getElementsByTagNameNS(W, 'lastRenderedPageBreak').length > 0;
    // vùng bôi vàng
    const iss = issues.map((x, k) => ({ s: x.start, e: x.end, k: x.idx != null ? x.idx : k, cls: x.cls || '' })).sort((a, b) => a.s - b.s);
    const textHTML = (str, start, active) => {
      let out = '', p = 0;
      const end = start + str.length;
      for (const x of iss) {
        if (x.e <= start) continue;
        if (x.s >= end) break;
        const a = Math.max(x.s, start) - start, b = Math.min(x.e, end) - start;
        if (a > p) out += esc(str.slice(p, a));
        out += '<mark data-i="' + x.k + '" class="' + x.cls + (/^[\s]+$/.test(str.slice(a, b)) ? ' sp' : '') + '">' + esc(str.slice(a, b)) + '</mark>';
        p = b;
      }
      return out + esc(str.slice(p));
    };

    const defR = applyRPr({}, S.defR, S);
    const sections = [];
    // tìm các sectPr theo thứ tự
    const blocks = [];
    (function collect(parent) {
      for (const c of kids(parent)) {
        if (c.namespaceURI !== W) continue;
        if (c.localName === 'p' || c.localName === 'tbl') blocks.push(c);
        else if (c.localName === 'sdt') collect(kid(c, 'sdtContent') || c);
        else if (c.localName === 'customXml' || c.localName === 'ins' || c.localName === 'smartTag') collect(c);
        else if (c.localName === 'sectPr') blocks.push(c);
      }
    })(body);
    const finalSect = kid(body, 'sectPr');

    const sectInfo = sp => {
      const pg = kid(sp, 'pgSz'), mar = kid(sp, 'pgMar');
      const o = {
        w: pg ? tw2pt(wa(pg, 'w')) : 595, h: pg ? tw2pt(wa(pg, 'h')) : 842,
        mt: mar ? Math.abs(tw2pt(wa(mar, 'top'))) : 72, mb: mar ? Math.abs(tw2pt(wa(mar, 'bottom'))) : 72,
        ml: mar ? tw2pt(wa(mar, 'left') ?? wa(mar, 'start')) : 72, mr: mar ? tw2pt(wa(mar, 'right') ?? wa(mar, 'end')) : 72,
        hd: mar ? tw2pt(wa(mar, 'header')) : 36, fd: mar ? tw2pt(wa(mar, 'footer')) : 36,
        header: null, footer: null, firstHeader: null, firstFooter: null, titlePg: !!kid(sp, 'titlePg')
      };
      for (const h of kids(sp, 'headerReference')) { const t = wa(h, 'type'); const id = h.getAttributeNS(R_NS, 'id') || h.getAttribute('r:id'); if (t === 'default') o.header = id; if (t === 'first') o.firstHeader = id; }
      for (const h of kids(sp, 'footerReference')) { const t = wa(h, 'type'); const id = h.getAttributeNS(R_NS, 'id') || h.getAttribute('r:id'); if (t === 'default') o.footer = id; if (t === 'first') o.firstFooter = id; }
      return o;
    };
    // gán section cho từng block
    let secList = []; let curBlocks = [];
    for (const b of blocks) {
      if (b.localName === 'sectPr') continue;
      curBlocks.push(b);
      const sp = b.localName === 'p' ? kid(kid(b, 'pPr'), 'sectPr') : null;
      if (sp) { secList.push({ info: sectInfo(sp), blocks: curBlocks, type: wa(kid(sp, 'type'), 'val') }); curBlocks = []; }
    }
    secList.push({ info: sectInfo(finalSect || doc.createElementNS(W, 'w:sectPr')), blocks: curBlocks });
    // kế thừa header/footer giữa các section
    for (let i = 1; i < secList.length; i++) for (const k of ['header', 'footer', 'firstHeader', 'firstFooter']) if (!secList[i].info[k]) secList[i].info[k] = secList[i - 1].info[k];

    container.innerHTML = '';
    let page = null, content = null, fnBox = null, pageNo = 0, cur = null, firstOfSection = true;
    let pendingNotes = [];
    const noteById = new Map((model.notes || []).filter(n => !n.missing).map(n => [n.kind + ':' + n.id, n]));
    const renderNote = (n) => n.paras.map(i => renderP(model.paras[i], { noteNum: n.num || '' }).filter(Boolean).join('')).join('');
    const newPage = () => {
      pageNo++;
      const I = cur;
      page = document.createElement('div');
      page.className = 'dpage';
      page.style.cssText = 'width:' + I.w + 'pt;' + (markerMode ? 'min-height:' : 'height:') + I.h + 'pt;padding:' + I.mt + 'pt ' + I.mr + 'pt ' + I.mb + 'pt ' + I.ml + 'pt;';
      const hid = firstOfSection && I.titlePg ? I.firstHeader : I.header;
      const fid = firstOfSection && I.titlePg ? I.firstFooter : I.footer;
      if (hid && D.parts.get(hid)) page.appendChild(hf(D.parts.get(hid), 'dheader', 'top:' + I.hd + 'pt;left:' + I.ml + 'pt;right:' + I.mr + 'pt;'));
      if (fid && D.parts.get(fid)) page.appendChild(hf(D.parts.get(fid), 'dfooter', 'bottom:' + I.fd + 'pt;left:' + I.ml + 'pt;right:' + I.mr + 'pt;'));
      content = document.createElement('div');
      content.className = 'dcontent';
      page.appendChild(content);
      fnBox = document.createElement('div'); fnBox.className = 'dfn'; page.appendChild(fnBox);
      const num = document.createElement('div'); num.className = 'dpageno'; num.textContent = 'Trang ' + pageNo; page.appendChild(num);
      container.appendChild(page);
      page.querySelectorAll('.pgnum').forEach(e => e.textContent = pageNo);
      firstOfSection = false;
    };
    const hf = (part, cls, css) => {
      const d = document.createElement('div'); d.className = cls; d.style.cssText = css;
      const ctx = { media: part.media, plain: true };
      d.innerHTML = kids(part.doc.documentElement).map(b => b.localName === 'p' ? renderP(b, ctx).join('') : b.localName === 'tbl' ? renderTbl(b, ctx).join('') : '').join('');
      return d;
    };
    const pageEmpty = () => !content || (!content.textContent.replace(/[\u200b\s]/g, '') && !content.querySelector('img,table'));
    const breakPage = () => { if (!pageEmpty()) newPage(); };
    const avail = () => {
      const I = cur; return I.h - I.mt - I.mb;
    };
    const place = (html, allowMove) => {
      const tmp = document.createElement('div'); tmp.innerHTML = html;
      const nodes = [...tmp.childNodes];
      nodes.forEach(n => content.appendChild(n));
      // chú thích cuối trang của khối vừa đặt
      const notesHTML = pendingNotes.map(id => noteById.get('fn:' + id)).filter(Boolean).map(renderNote).join('');
      pendingNotes = [];
      const nTmp = document.createElement('div'); nTmp.innerHTML = notesHTML;
      const nNodes = [...nTmp.childNodes];
      nNodes.forEach(n => fnBox.appendChild(n));
      if (!markerMode && allowMove !== false) {
        const h = content.scrollHeight + (fnBox.childNodes.length ? fnBox.offsetHeight : 0);
        if (h > avail() + 1 && content.childNodes.length > nodes.length) {
          nodes.forEach(n => content.removeChild(n));
          nNodes.forEach(n => fnBox.removeChild(n));
          newPage();
          nodes.forEach(n => content.appendChild(n));
          nNodes.forEach(n => fnBox.appendChild(n));
        }
      }
    };

    /* ---- đoạn văn ---- */
    function pProps(p) {
      const pPr = kid(p, 'pPr');
      const sid = wa(kid(pPr, 'pStyle'), 'val') || S.defaultPStyle;
      const ch = S.chain(sid);
      const o = mergePPr({}, S.defP);
      let r = applyRPr({}, S.defR, S);
      for (const s of ch) { mergePPr(o, kid(s, 'pPr')); applyRPr(r, kid(s, 'rPr'), S); }
      mergePPr(o, pPr);
      return { o, r, sid };
    }
    function pCSS(o, isCont) {
      let css = '';
      const jc = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify', left: 'left', start: 'left' }[o.jc] || 'left';
      css += 'text-align:' + jc + ';';
      if (o.indL) css += 'padding-left:' + o.indL + 'pt;';
      if (o.indR) css += 'padding-right:' + o.indR + 'pt;';
      if (!isCont) {
        if (o.first) css += 'text-indent:' + o.first + 'pt;';
        if (o.hanging) css += 'text-indent:-' + o.hanging + 'pt;';
        css += 'padding-top:' + (o.before || 0) + 'pt;';
      }
      css += 'padding-bottom:' + (o.after != null ? o.after : 0) + 'pt;';
      if (o.line) {
        if (o.lineRule === 'exact') css += 'line-height:' + (o.line / 20) + 'pt;';
        else if (o.lineRule === 'atLeast') css += 'line-height:max(1.15em,' + (o.line / 20) + 'pt);';
        else css += 'line-height:' + (o.line / 240 * 1.15).toFixed(3) + ';';
      } else css += 'line-height:1.15;';
      if (o.shd) css += 'background:' + o.shd + ';';
      if (o.pBdr) for (const side of ['top', 'bottom', 'left', 'right']) { const b = kid(o.pBdr, side); if (b && wa(b, 'val') !== 'none' && wa(b, 'val') !== 'nil') css += 'border-' + side + ':' + Math.max(0.5, (+wa(b, 'sz') || 4) / 8) + 'pt solid ' + (wa(b, 'color') && wa(b, 'color') !== 'auto' ? '#' + wa(b, 'color') : '#000') + ';'; }
      return css;
    }

    // trả về danh sách mảnh HTML; mảnh i>0 bắt đầu trang mới
    function renderP(p, ctx) {
      ctx = ctx || {};
      const { o, r: pr, sid } = pProps(p);
      const pieces = [''];
      const breakHere = () => pieces.push('');
      let label = null;
      if (o.numId && !ctx.plain) label = NUM.label(o.numId, o.ilvl || 0);
      else if (o.numId && ctx.plain) label = null;
      if (label && label.pPr) { const lp = mergePPr({}, label.pPr); if (!kid(kid(p, 'pPr'), 'ind')) Object.assign(o, { indL: lp.indL ?? o.indL, hanging: lp.hanging ?? o.hanging, first: lp.first ?? o.first }); }
      const info = model.pInfo.get(p);
      const runStyle = (rEl, extra) => {
        const r = Object.assign({}, pr);
        const rPr = kid(rEl, 'rPr');
        const rs = wa(kid(rPr, 'rStyle'), 'val');
        if (rs) for (const s of S.chain(rs)) applyRPr(r, kid(s, 'rPr'), S);
        applyRPr(r, rPr, S);
        return r;
      };
      let fld = 0; // 0: ngoài field; 1: phần mã; 2: phần kết quả
      let fldIsPage = false;
      const emitRun = (rEl) => {
        const r = runStyle(rEl);
        if (r.hidden) return;
        const css = cssRun(r);
        let h = '';
        for (const c of kids(rEl)) {
          if (c.namespaceURI === MC && c.localName === 'AlternateContent') { const ch = kid(c, 'Choice', MC) || kid(c, 'Fallback', MC); if (ch) h += drawingHTML(ch, ctx); continue; }
          if (c.namespaceURI !== W) continue;
          const ln = c.localName;
          if (ln === 'footnoteReference' || ln === 'endnoteReference') {
            const kind = ln[0] === 'f' ? 'fn' : 'en', id = wa(c, 'id');
            const n = model.refNum && model.refNum.get(kind + ':' + id);
            h += '<sup class="fnref' + (kind === 'en' ? ' en' : '') + (noteById.has(kind + ':' + id) ? '' : ' broken') + '">' + (n || '?') + (kind === 'en' ? '' : '') + '</sup>';
            if (kind === 'fn' && !ctx.plain) pendingNotes.push(id);
            continue;
          }
          if (ln === 'footnoteRef' || ln === 'endnoteRef') { h += '<sup class="fnnum">' + (ctx.noteNum || '') + '</sup> '; continue; }
          if (ln === 'fldChar') { const t = wa(c, 'fldCharType'); if (t === 'begin') { fld = 1; fldIsPage = false; } else if (t === 'separate') fld = 2; else if (t === 'end') fld = 0; continue; }
          if (ln === 'instrText') { if (/\bPAGE\b/.test(c.textContent)) fldIsPage = true; continue; }
          if (fld === 1) continue;
          if (ln === 't') {
            const seg = model.segOf.get(c);
            const t = c.textContent;
            if (fld === 2 && fldIsPage && ctx.plain) { h += '<span class="pgnum">' + esc(t) + '</span>'; continue; }
            if (seg && !ctx.plain) { const off = seg.off || 0; h += (off && !ctx.noteNum ? esc(t.slice(0, off)) : '') + textHTML(t.slice(off), seg.start); }
            else h += esc(t);
          } else if (ln === 'tab') {
            const seg = model.segOf.get(c);
            h += seg && !ctx.plain ? textHTML('\t', seg.start) : '\t';
          } else if (ln === 'br' || ln === 'cr') {
            const ty = wa(c, 'type');
            if (ty === 'page' && !ctx.plain && !ctx.inTable) { if (h) pieces[pieces.length - 1] += css ? '<span style="' + css + '">' + h + '</span>' : h; h = ''; breakHere(); }
            else h += '<br>';
          } else if (ln === 'lastRenderedPageBreak') {
            if (!ctx.plain && !ctx.inTable) { if (h) pieces[pieces.length - 1] += css ? '<span style="' + css + '">' + h + '</span>' : h; h = ''; breakHere(); }
          } else if (ln === 'drawing' || ln === 'pict' || ln === 'object') h += drawingHTML(c, ctx);
          else if (ln === 'noBreakHyphen') h += '-';
          else if (ln === 'softHyphen') h += '­';
          else if (ln === 'sym') { const code = parseInt(wa(c, 'char'), 16); h += esc(BUL[String.fromCharCode(code)] || String.fromCharCode(code > 0xF000 ? code - 0xF000 : code)); }
        }
        if (h) pieces[pieces.length - 1] += css ? '<span style="' + css + '">' + h + '</span>' : h;
      };
      const walk = (el) => {
        for (const c of kids(el)) {
          if (c.namespaceURI === M_NS) { pieces[pieces.length - 1] += '<i>' + esc(c.textContent) + '</i>'; continue; }
          if (c.namespaceURI === MC && c.localName === 'AlternateContent') { walk(kid(c, 'Choice', MC) || c); continue; }
          if (c.namespaceURI !== W) continue;
          switch (c.localName) {
            case 'r': emitRun(c); break;
            case 'hyperlink': case 'ins': case 'smartTag': case 'customXml': case 'fldSimple': case 'moveTo': case 'dir': case 'bdo':
              if (c.localName === 'fldSimple' && /\bPAGE\b/.test(wa(c, 'instr') || '') && ctx.plain) { pieces[pieces.length - 1] += '<span class="pgnum">' + esc(c.textContent) + '</span>'; break; }
              walk(c); break;
            case 'sdt': walk(kid(c, 'sdtContent') || c); break;
          }
        }
      };
      walk(p);
      // nhãn đánh số
      let lab = '';
      if (label && label.txt) {
        const lr = applyRPr(Object.assign({}, pr), label.rPr, S);
        const minW = label.suff === 'tab' ? Math.max(o.hanging || 18, 0) : 0;
        lab = '<span class="dnum" style="' + cssRun(lr).replace(/text-decoration:[^;]+;/, '') + (minW ? 'display:inline-block;min-width:' + minW + 'pt;text-indent:0;' : '') + '">' + esc(label.txt) + (label.suff === 'space' ? ' ' : '') + '</span>';
      }
      const baseCss = cssRun(pr);
      const tag = /^(heading|Heading|u)/.test(sid || '') ? 'p' : 'p';
      return buildPieces();

      function buildPieces() {
        const out = [];
        pieces.forEach((h, k) => {
          const empty = !h.replace(/<[^>]+>/g, '').replace(/​/g, '').trim() && !/<img/.test(h);
          if (k === 0 && pieces.length > 1 && empty) { out.push(null); return; } // ngắt trang ngay đầu đoạn
          const isCont = k > 0 && !(out.length === 1 && out[0] === null && k === 1);
          const withLab = (k === 0 || (k === 1 && out[0] === null)) ? lab : '';
          if (k > 0 && empty && k < pieces.length - 1) { out.push(''); return; }
          const fl = !ctx.plain && info && opts.paraFlags ? opts.paraFlags.get(info.idx) : null;
          out.push('<p class="dp' + (fl ? ' fmtbad' : '') + '"' + (info && !ctx.plain ? ' data-p="' + info.idx + '"' : '') + ' style="' + pCSS(o, isCont) + baseCss + '">' + withLab + (h || '​') + '</p>');
        });
        return out;
      }
    }

    /* ---- bảng ---- */
    function renderTbl(tbl, ctx) {
      ctx = Object.assign({}, ctx || {}, { inTable: true });
      const tblPr = kid(tbl, 'tblPr');
      const sid = wa(kid(tblPr, 'tblStyle'), 'val') || S.defaultTStyle;
      let borders = null, cellMar = null;
      for (const s of S.chain(sid)) { const tp = kid(s, 'tblPr'); if (tp && kid(tp, 'tblBorders')) borders = kid(tp, 'tblBorders'); if (tp && kid(tp, 'tblCellMar')) cellMar = kid(tp, 'tblCellMar'); }
      if (kid(tblPr, 'tblBorders')) borders = kid(tblPr, 'tblBorders');
      if (kid(tblPr, 'tblCellMar')) cellMar = kid(tblPr, 'tblCellMar');
      const bcss = (b) => { if (!b) return null; const v = wa(b, 'val'); if (!v || v === 'none' || v === 'nil') return 'none'; return Math.max(0.5, (+wa(b, 'sz') || 4) / 8) + 'pt ' + (v === 'double' ? 'double' : v === 'dotted' ? 'dotted' : v === 'dashed' ? 'dashed' : 'solid') + ' ' + (wa(b, 'color') && wa(b, 'color') !== 'auto' ? '#' + wa(b, 'color') : '#000'); };
      const tb = {}; for (const k of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) tb[k] = bcss(borders && (kid(borders, k) || kid(borders, k === 'left' ? 'start' : k === 'right' ? 'end' : '')));
      const cm = { l: 5.4, r: 5.4, t: 0, b: 0 };
      if (cellMar) { const g = n => kid(cellMar, n); if (g('left') || g('start')) cm.l = tw2pt(wa(g('left') || g('start'), 'w')); if (g('right') || g('end')) cm.r = tw2pt(wa(g('right') || g('end'), 'w')); if (g('top')) cm.t = tw2pt(wa(g('top'), 'w')); if (g('bottom')) cm.b = tw2pt(wa(g('bottom'), 'w')); }
      const grid = kids(kid(tbl, 'tblGrid'), 'gridCol').map(g => tw2pt(wa(g, 'w')));
      const jc = wa(kid(tblPr, 'jc'), 'val');
      const ind = kid(tblPr, 'tblInd') ? tw2pt(wa(kid(tblPr, 'tblInd'), 'w')) : 0;
      const tblW = kid(tblPr, 'tblW');
      const rows = kids(tbl, 'tr');
      // vMerge -> rowspan
      const matrix = rows.map(tr => { let col = 0; return kids(tr, 'tc').map(tc => { const tcPr = kid(tc, 'tcPr'); const span = +(wa(kid(tcPr, 'gridSpan'), 'val') || 1); const vm = kid(tcPr, 'vMerge'); const c = { tc, col, span, vm: vm ? (wa(vm, 'val') || 'continue') : null, rowspan: 1 }; col += span; return c; }); });
      matrix.forEach((row, ri) => row.forEach(c => { if (c.vm === 'restart') { let k = ri + 1; while (k < matrix.length) { const d = matrix[k].find(x => x.col === c.col); if (d && d.vm === 'continue') { c.rowspan++; d.skip = true; k++; } else break; } } else if (c.vm === 'continue' && !c.skip) { /* lẻ: hiển thị bình thường */ } }));
      const pieces = [];
      let cur = '';
      const open = () => '<table class="dtbl" style="border-collapse:collapse;table-layout:fixed;' + (grid.length ? 'width:' + grid.reduce((a, b) => a + b, 0) + 'pt;' : (tblW && wa(tblW, 'type') === 'pct' ? 'width:' + (parseFloat(wa(tblW, 'w')) / 50) + '%;' : '')) + (jc === 'center' ? 'margin-left:auto;margin-right:auto;' : jc === 'right' || jc === 'end' ? 'margin-left:auto;' : ind ? 'margin-left:' + ind + 'pt;' : '') + '"><colgroup>' + grid.map(w => '<col style="width:' + w + 'pt">').join('') + '</colgroup>';
      cur = open();
      matrix.forEach((row, ri) => {
        const tr = rows[ri];
        // ngắt trang theo dấu của Word ở hàng này
        if (!ctx.plain && ri > 0 && tr.getElementsByTagNameNS(W, 'lastRenderedPageBreak').length && ctx.top) { pieces.push(cur + '</table>'); cur = open(); }
        const trPr = kid(tr, 'trPr'); const hh = kid(trPr, 'trHeight');
        cur += '<tr' + (hh ? ' style="height:' + tw2pt(wa(hh, 'val')) + 'pt"' : '') + '>';
        for (const c of row) {
          if (c.skip) continue;
          const tcPr = kid(c.tc, 'tcPr');
          let css = 'padding:' + cm.t + 'pt ' + cm.r + 'pt ' + cm.b + 'pt ' + cm.l + 'pt;vertical-align:' + ({ center: 'middle', bottom: 'bottom' }[wa(kid(tcPr, 'vAlign'), 'val')] || 'top') + ';';
          const isTop = ri === 0, isBot = ri + c.rowspan >= matrix.length, isL = c.col === 0, isR = c.col + c.span >= Math.max(grid.length, row.reduce((a, x) => Math.max(a, x.col + x.span), 0));
          const b = { top: isTop ? tb.top : tb.insideH, bottom: isBot ? tb.bottom : tb.insideH, left: isL ? tb.left : tb.insideV, right: isR ? tb.right : tb.insideV };
          const tcb = kid(tcPr, 'tcBorders');
          if (tcb) for (const k of ['top', 'bottom', 'left', 'right']) { const e = kid(tcb, k) || kid(tcb, k === 'left' ? 'start' : k === 'right' ? 'end' : ''); if (e) b[k] = bcss(e); }
          for (const k in b) css += 'border-' + k + ':' + (b[k] || 'none') + ';';
          const shd = kid(tcPr, 'shd'); if (shd && wa(shd, 'fill') && wa(shd, 'fill') !== 'auto') css += 'background:#' + wa(shd, 'fill') + ';';
          let inner = '';
          for (const b2 of kids(c.tc)) {
            if (b2.localName === 'p') inner += renderP(b2, ctx).filter(Boolean).join('');
            else if (b2.localName === 'tbl') inner += renderTbl(b2, Object.assign({}, ctx, { top: false })).join('');
            else if (b2.localName === 'sdt') for (const x of kids(kid(b2, 'sdtContent'))) inner += x.localName === 'p' ? renderP(x, ctx).filter(Boolean).join('') : '';
          }
          cur += '<td' + (c.span > 1 ? ' colspan="' + c.span + '"' : '') + (c.rowspan > 1 ? ' rowspan="' + c.rowspan + '"' : '') + ' style="' + css + '">' + inner + '</td>';
        }
        cur += '</tr>';
      });
      pieces.push(cur + '</table>');
      return pieces;
    }

    function drawingHTML(el, ctx) {
      let h = '';
      const media = ctx.media || D.media;
      for (const blip of el.getElementsByTagNameNS(A_NS, 'blip')) {
        const id = blip.getAttributeNS(R_NS, 'embed') || blip.getAttribute('r:embed');
        let cont = blip; let ext = null;
        while (cont && !(cont.namespaceURI === WP && (cont.localName === 'inline' || cont.localName === 'anchor'))) cont = cont.parentNode;
        if (cont) ext = kid(cont, 'extent', WP);
        const w = ext ? (+ext.getAttribute('cx')) / 12700 : null, hh = ext ? (+ext.getAttribute('cy')) / 12700 : null;
        const url = media.get(id);
        if (url) h += '<img class="dimg" src="' + url + '" style="' + (w ? 'width:' + w + 'pt;height:' + hh + 'pt;' : 'max-width:100%;') + (cont && cont.localName === 'anchor' ? 'display:block;margin:4pt auto;' : '') + '">';
        else h += '<span class="dimgph" style="' + (w ? 'width:' + w + 'pt;height:' + hh + 'pt;' : '') + '">[hình]</span>';
      }
      for (const im of el.getElementsByTagNameNS(VML, 'imagedata')) {
        const id = im.getAttributeNS(R_NS, 'id') || im.getAttribute('r:id'); const url = media.get(id);
        const shape = im.parentNode; const st = (shape && shape.getAttribute('style')) || '';
        const w = (st.match(/width:([\d.]+)pt/) || [])[1], hh = (st.match(/height:([\d.]+)pt/) || [])[1];
        if (url) h += '<img class="dimg" src="' + url + '" style="' + (w ? 'width:' + w + 'pt;height:' + hh + 'pt;' : 'max-width:100%') + '">';
      }
      // hộp văn bản: hiển thị tĩnh
      const tx = el.getElementsByTagNameNS(W, 'txbxContent')[0];
      if (tx && !h) h += '<span class="dtxbx">' + kids(tx, 'p').map(p => esc(p.textContent)).join('<br>') + '</span>';
      return h;
    }

    // ---- dựng các trang ----
    secList.forEach((sec, si) => {
      cur = sec.info; firstOfSection = true;
      if (si === 0 || sec.type !== 'continuous' || true) newPage();
      for (const b of sec.blocks) {
        if (b.localName === 'p') {
          const pPr = kid(b, 'pPr'); const props = pProps(b).o;
          if (props.pbb) breakPage();
          const parts = renderP(b, {});
          parts.forEach((h, k) => {
            if (k > 0) breakPage();
            if (h) place(h);
          });
        } else if (b.localName === 'tbl') {
          const parts = renderTbl(b, { top: true });
          parts.forEach((h, k) => { if (k > 0) breakPage(); place(h, !markerMode); });
        }
      }
    });
    // chú thích cuối văn bản (endnote) và chú thích không được dẫn
    const ens = (model.notes || []).filter(n => !n.missing && n.kind === 'en');
    const orphan = (model.notes || []).filter(n => !n.missing && n.kind === 'fn' && !n.referenced);
    if (ens.length || orphan.length) {
      place('<div class="dennote-h">' + (ens.length ? 'Chú thích cuối văn bản' : 'Chú thích không được dẫn trong nội dung') + '</div>');
      for (const n of ens.concat(orphan)) place(renderNote(n));
    }
    container.querySelectorAll('.dpage').forEach((pg, k) => pg.querySelectorAll('.pgnum').forEach(e => e.textContent = k + 1));
    return { pages: pageNo, markerMode };
  }


  /* ================== ĐỌC ĐỊNH DẠNG ĐỂ KIỂM TRA THỂ THỨC ================== */
  function inTable(p) { for (let n = p.parentNode; n; n = n.parentNode) if (n.nodeType === 1 && n.namespaceURI === W && n.localName === 'tbl') return n; return null; }
  function analyzeFormat(D) {
    const S = Styles(D);
    const body = D.doc.getElementsByTagNameNS(W, 'body')[0];
    const paras = D.model.paras.map((p, idx) => {
      const pPr = kid(p, 'pPr');
      const sid = wa(kid(pPr, 'pStyle'), 'val') || S.defaultPStyle;
      const o = mergePPr({}, S.defP);
      const base = applyRPr({}, S.defR, S);
      for (const st of S.chain(sid)) { mergePPr(o, kid(st, 'pPr')); applyRPr(base, kid(st, 'rPr'), S); }
      mergePPr(o, pPr);
      const runs = [];
      for (const r of p.getElementsByTagNameNS(W, 'r')) {
        if (ownerP(r) !== p || isExcluded(r, p)) continue;
        let t = '';
        for (const c of kids(r)) if (c.localName === 't') t += c.textContent; else if (c.localName === 'tab') t += '\t';
        if (!t) continue;
        const rp = Object.assign({}, base);
        const rPr = kid(r, 'rPr');
        const rs = wa(kid(rPr, 'rStyle'), 'val');
        if (rs) for (const st of S.chain(rs)) applyRPr(rp, kid(st, 'rPr'), S);
        applyRPr(rp, rPr, S);
        runs.push({ text: t, sz: rp.sz || 10, font: rp.font || '', b: !!rp.b, i: !!rp.i, u: !!rp.u, caps: !!rp.caps, color: rp.color || null });
      }
      const info = D.model.pInfo.get(p);
      const text = D.model.text.slice(info.start, info.end);
      // cỡ chữ, phông chiếm đa số theo số ký tự
      const tally = (f) => { const m = new Map(); for (const r of runs) { const k = f(r); const n = r.text.replace(/\s/g, '').length; m.set(k, (m.get(k) || 0) + n); } let best = null, bn = -1; for (const [k, n] of m) if (n > bn) { best = k; bn = n; } return best; };
      const letters = runs.reduce((a, r) => a + r.text.replace(/\s/g, '').length, 0);
      const share = f => letters ? runs.filter(f).reduce((a, r) => a + r.text.replace(/\s/g, '').length, 0) / letters : 0;
      return {
        idx, node: p, start: info.start, end: info.end, text, note: info.note || null, noteId: info.noteId || null,
        inTable: !!inTable(p), table: inTable(p),
        jc: o.jc || 'left', indL: o.indL || 0, first: o.first || 0, hanging: o.hanging || 0,
        before: o.before || 0, after: o.after || 0, line: o.line || 240, lineRule: o.lineRule || 'auto',
        numbered: !!(o.numId && o.numId !== '0'),
        sz: tally(r => r.sz), sizes: [...new Set(runs.filter(r => r.text.trim()).map(r => r.sz))],
        fonts: [...new Set(runs.filter(r => r.text.trim()).map(r => r.font || '(mặc định)'))],
        colors: [...new Set(runs.filter(r => r.text.trim() && r.color && !/^#(000000|000)$/i.test(r.color)).map(r => r.color))],
        bold: share(r => r.b), italic: share(r => r.i), underline: share(r => r.u), runs
      };
    });
    // trang
    const sects = [...body.getElementsByTagNameNS(W, 'sectPr')];
    const pages = sects.map(sp => {
      const pg = kid(sp, 'pgSz'), mar = kid(sp, 'pgMar');
      const mm = v => Math.round((parseFloat(v) || 0) / 56.6929 * 10) / 10;
      return {
        node: sp, w: pg ? mm(wa(pg, 'w')) : null, h: pg ? mm(wa(pg, 'h')) : null, orient: pg ? wa(pg, 'orient') : null,
        top: mar ? Math.abs(mm(wa(mar, 'top'))) : null, bottom: mar ? Math.abs(mm(wa(mar, 'bottom'))) : null,
        left: mar ? mm(wa(mar, 'left') ?? wa(mar, 'start')) : null, right: mar ? mm(wa(mar, 'right') ?? wa(mar, 'end')) : null,
        titlePg: !!kid(sp, 'titlePg'),
        headers: kids(sp, 'headerReference').map(h => ({ type: wa(h, 'type'), id: h.getAttributeNS(R_NS, 'id') || h.getAttribute('r:id') })),
        footers: kids(sp, 'footerReference').map(h => ({ type: wa(h, 'type'), id: h.getAttributeNS(R_NS, 'id') || h.getAttribute('r:id') }))
      };
    });
    const partInfo = id => {
      const part = D.parts.get(id); if (!part) return null;
      const x = part.doc;
      const instr = [...x.getElementsByTagNameNS(W, 'instrText')].map(n => n.textContent).join(' ') + ' ' + [...x.getElementsByTagNameNS(W, 'fldSimple')].map(n => wa(n, 'instr')).join(' ');
      const ps = [...x.getElementsByTagNameNS(W, 'p')];
      const pgP = ps.find(pp => /\bPAGE\b/.test([...pp.getElementsByTagNameNS(W, 'instrText')].map(n => n.textContent).join(' ') + [...pp.getElementsByTagNameNS(W, 'fldSimple')].map(n => wa(n, 'instr')).join(' ')));
      return { hasPage: /\bPAGE\b/.test(instr), jc: pgP ? (wa(kid(kid(pgP, 'pPr'), 'jc'), 'val') || 'left') : null, text: x.documentElement.textContent.trim() };
    };
    return { paras, pages, partInfo };
  }

  /* ---- sửa định dạng trực tiếp trong XML ---- */
  const ORDER = {
    rPr: ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'],
    pPr: ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'],
    sectPr: ['headerReference', 'footerReference', 'footnotePr', 'endnotePr', 'type', 'pgSz', 'pgMar', 'paperSrc', 'pgBorders', 'lnNumType', 'pgNumType', 'cols', 'formProt', 'vAlign', 'noEndnote', 'titlePg', 'textDirection', 'bidi', 'rtlGutter', 'docGrid', 'printerSettings', 'sectPrChange']
  };
  function child(parent, name, kind) {
    let el = kid(parent, name);
    if (el) return el;
    el = parent.ownerDocument.createElementNS(W, 'w:' + name);
    const ord = ORDER[kind]; const myI = ord.indexOf(name);
    const ref = kids(parent).find(c => c.namespaceURI === W && ord.indexOf(c.localName) > myI);
    parent.insertBefore(el, ref || null);
    return el;
  }
  const setA = (el, attrs) => { for (const k in attrs) { if (attrs[k] === null) { el.removeAttributeNS(W, k); el.removeAttribute('w:' + k); } else el.setAttributeNS(W, 'w:' + k, String(attrs[k])); } };
  function pPrOf(p) { let pPr = kid(p, 'pPr'); if (!pPr) { pPr = p.ownerDocument.createElementNS(W, 'w:pPr'); p.insertBefore(pPr, p.firstChild); } return pPr; }
  function rPrOf(r) { let rPr = kid(r, 'rPr'); if (!rPr) { rPr = r.ownerDocument.createElementNS(W, 'w:rPr'); r.insertBefore(rPr, r.firstChild); } return rPr; }
  function fixRuns(p, props) {
    for (const r of [...p.getElementsByTagNameNS(W, 'r')]) {
      if (ownerP(r) !== p || isExcluded(r, p)) continue;
      const rPr = rPrOf(r);
      if (props.font) { const f = child(rPr, 'rFonts', 'rPr'); for (const a of ['asciiTheme', 'hAnsiTheme', 'cstheme', 'eastAsiaTheme']) { f.removeAttributeNS(W, a); f.removeAttribute('w:' + a); } setA(f, { ascii: props.font, hAnsi: props.font, cs: props.font, eastAsia: props.font }); }
      if (props.sz) { setA(child(rPr, 'sz', 'rPr'), { val: props.sz * 2 }); setA(child(rPr, 'szCs', 'rPr'), { val: props.sz * 2 }); }
      for (const k of ['b', 'i', 'caps']) if (props[k] !== undefined) { const e = child(rPr, k, 'rPr'); if (props[k]) setA(e, { val: null }); else setA(e, { val: 0 }); }
      if (props.u !== undefined) setA(child(rPr, 'u', 'rPr'), { val: props.u ? 'single' : 'none' });
      if (props.color) setA(child(rPr, 'color', 'rPr'), { val: props.color, themeColor: null, themeShade: null, themeTint: null });
    }
    if (props.font || props.sz) { // cả dấu đoạn
      const rPr = child(pPrOf(p), 'rPr', 'pPr');
      if (props.sz) { setA(child(rPr, 'sz', 'rPr'), { val: props.sz * 2 }); setA(child(rPr, 'szCs', 'rPr'), { val: props.sz * 2 }); }
      if (props.font) setA(child(rPr, 'rFonts', 'rPr'), { ascii: props.font, hAnsi: props.font, cs: props.font, eastAsia: props.font });
    }
  }
  function fixPara(p, props) {
    const pPr = pPrOf(p);
    if (props.jc) setA(child(pPr, 'jc', 'pPr'), { val: props.jc });
    if (props.firstLine !== undefined) setA(child(pPr, 'ind', 'pPr'), { firstLine: props.firstLine, hanging: null });
    if (props.after !== undefined || props.line !== undefined || props.before !== undefined) {
      const sp = child(pPr, 'spacing', 'pPr');
      if (props.after !== undefined) setA(sp, { after: props.after, afterAutospacing: null });
      if (props.before !== undefined) setA(sp, { before: props.before, beforeAutospacing: null });
      if (props.line !== undefined) setA(sp, { line: props.line, lineRule: props.lineRule || 'auto' });
    }
  }
  function fixPage(D, props) {
    const body = D.doc.getElementsByTagNameNS(W, 'body')[0];
    for (const sp of body.getElementsByTagNameNS(W, 'sectPr')) {
      if (props.a4) { const pg = child(sp, 'pgSz', 'sectPr'); const land = wa(pg, 'orient') === 'landscape'; setA(pg, land ? { w: 16838, h: 11906 } : { w: 11906, h: 16838, orient: null }); }
      if (props.margins) { const m = child(sp, 'pgMar', 'sectPr'); const tw = v => Math.round(v * 56.6929); setA(m, { top: tw(props.margins.top), bottom: tw(props.margins.bottom), left: tw(props.margins.left), right: tw(props.margins.right) }); if (!wa(m, 'header')) setA(m, { header: 709, footer: 709, gutter: 0 }); }
    }
  }
  function applyFormatFixes(D, list) {
    snapshot(D);
    for (const f of list) {
      if (f.type === 'page') fixPage(D, f.props);
      else for (const p of f.nodes) { if (f.runs) fixRuns(p, f.runs); if (f.para) fixPara(p, f.para); }
    }
    D.model = extractD(D);
  }


  /* ================== KIỂM TRA CHÚ THÍCH (FOOTNOTE / ENDNOTE) ================== */
  function checkNotes(D, FA) {
    const m = D.model, text = m.text;
    const issues = [], items = [];
    const iss = (start, end, message, sugs) => issues.push({ start, end, text: text.slice(start, end), kind: 'Chú thích', message, suggestions: sugs || [] });
    const name = n => (n.kind === 'fn' ? 'Chú thích cuối trang ' : 'Chú thích cuối văn bản ') + (n.num || '(không số)');
    const notes = m.notes || [];
    if (!notes.length && !m.refs.length) {
      // không có chú thích tự động: tìm số chú thích gõ tay
    }
    // 1. tham chiếu trong thân văn bản
    const seen = new Map();
    for (const r of m.refs) {
      const key = r.kind + ':' + r.id;
      const n = notes.find(x => x.kind === r.kind && x.id === r.id);
      if (!n || n.missing) items.push({ title: 'Số chú thích lỗi', message: 'Số chú thích tại đây trỏ tới chú thích không tồn tại (có thể do sao chép từ văn bản khác).', paras: [r.para], fix: null });
      if (seen.has(key)) items.push({ title: 'Chú thích bị dẫn lặp', message: name(n || r) + ' được đánh dấu nhiều lần trong nội dung.', paras: [r.para], fix: null });
      seen.set(key, true);
      // dấu cách trước số chú thích
      let k = r.pos; while (k > 0 && /[ \t ]/.test(text[k - 1])) k--;
      if (k < r.pos && k > 0 && text[k - 1] !== '\n') iss(k, r.pos, 'Không để dấu cách trước số chú thích; số chú thích đặt sát ngay sau chữ hoặc dấu câu.', ['']);
    }
    // 2. nội dung từng chú thích
    for (const n of notes) {
      if (n.missing) continue;
      const raw = text.slice(n.start, n.end);
      const t = raw.trim();
      if (!t) { items.push({ title: 'Chú thích trống', message: name(n) + ' không có nội dung.', paras: n.paras.length ? n.paras : [], fix: null }); continue; }
      if (!n.referenced) items.push({ title: 'Chú thích không được dẫn', message: 'Có một chú thích không gắn với vị trí nào trong nội dung: "' + t.slice(0, 50) + (t.length > 50 ? '…' : '') + '".', paras: n.paras, fix: null });
      const lead = raw.length - raw.replace(/^\s+/, '').length;
      const first = /^\S+/.exec(raw.slice(lead));
      if (first && /^\p{Ll}/u.test(first[0]) && !/^(tr|tlđd|sđd|x\.|xem|https?|www|e\.g|v\.v)/i.test(first[0])) {
        const s0 = n.start + lead; iss(s0, s0 + first[0].length, 'Chữ đầu chú thích nên viết hoa.', [first[0][0].toUpperCase() + first[0].slice(1)]);
      }
      const end = n.start + raw.replace(/\s+$/, '').length;
      const last = text[end - 1];
      if (!/[.!?…)\]”"»]/.test(last) && !/https?:\/\/\S+$/.test(t)) iss(end - 1, end, 'Chú thích nên kết thúc bằng dấu chấm.', [last + '.']);
    }
    // 3. số chú thích gõ tay (chữ số mũ) trong thân văn bản
    const S = Styles(D);
    for (let i = 0; i < m.bodyCount; i++) {
      const p = m.paras[i]; const info = m.pInfo.get(p);
      for (const g of info.segs) {
        if (g.kind !== 't') continue;
        const r = g.node.parentNode; if (!r || r.localName !== 'r') continue;
        const o = applyRPr({}, kid(r, 'rPr'), S);
        const rs = wa(kid(kid(r, 'rPr'), 'rStyle'), 'val');
        if (rs) for (const st of S.chain(rs)) { const x = applyRPr({}, kid(st, 'rPr'), S); if (x.va) o.va = o.va || x.va; }
        if (o.va !== 'superscript') continue;
        const tt = text.slice(g.start, g.end);
        if (!/^\s*(\d{1,3}|\*{1,3})\s*$/.test(tt)) continue;
        const prev = text.slice(Math.max(0, g.start - 3), g.start);
        if (/(m|cm|km|mm|dm)$/i.test(prev) && /^[23]$/.test(tt.trim())) continue; // m², km³
        iss(g.start, g.end, 'Số chú thích gõ tay (chữ số mũ). Nên dùng chú thích tự động của Word (References › Insert Footnote) để số thứ tự và nội dung chú thích luôn khớp nhau.', []);
      }
    }
    // 4. trình bày chú thích
    if (FA) {
      const nps = FA.paras.filter(p => p.note && p.text.trim());
      const fontBad = nps.filter(p => p.fonts.some(f => !/times new roman/i.test(f)));
      if (fontBad.length) items.push({ title: 'Phông chữ chú thích', message: fontBad.length + ' đoạn chú thích dùng phông ' + [...new Set(fontBad.flatMap(p => p.fonts.filter(f => !/times new roman/i.test(f))))].join(', ') + '; văn bản dùng phông Times New Roman.', paras: fontBad.map(p => p.idx), fix: { type: 'para', nodes: fontBad.map(p => p.node), runs: { font: 'Times New Roman' } } });
      const colBad = nps.filter(p => p.colors.length);
      if (colBad.length) items.push({ title: 'Màu chữ chú thích', message: colBad.length + ' đoạn chú thích có chữ màu; quy định chữ màu đen.', paras: colBad.map(p => p.idx), fix: { type: 'para', nodes: colBad.map(p => p.node), runs: { color: '000000' } } });
      const sizes = new Map(); nps.forEach(p => sizes.set(p.sz, (sizes.get(p.sz) || 0) + 1));
      if (sizes.size > 1) {
        const main = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0][0];
        const odd = nps.filter(p => p.sz !== main);
        items.push({ title: 'Cỡ chữ chú thích', message: 'Cỡ chữ các chú thích không thống nhất (' + [...sizes.keys()].sort((a, b) => a - b).join(', ') + '); đa số dùng cỡ ' + main + '.', paras: odd.map(p => p.idx), fix: { type: 'para', nodes: odd.map(p => p.node), runs: { sz: main } } });
      }
      const big = nps.filter(p => p.sz > 14);
      if (big.length) items.push({ title: 'Cỡ chữ chú thích', message: big.length + ' đoạn chú thích có cỡ chữ lớn hơn phần nội dung (' + [...new Set(big.map(p => p.sz))].join(', ') + ').', paras: big.map(p => p.idx), fix: null });
    }
    return { issues, items, count: notes.filter(n => !n.missing).length, refs: m.refs.length };
  }

  root.DocxKit = { checkNotes, load, save, render, applyFix, applyMany, undo, extract, serialize, analyzeFormat, applyFormatFixes };
})(typeof window !== 'undefined' ? window : globalThis);

