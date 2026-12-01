/* Kiểm tra chính tả & thể thức văn bản (NĐ 30/2020/NĐ-CP, HD 05-HD/VPTW) – khung tác vụ trong Word.
   Bộ máy kiểm tra (VNSpell, DocxKit, VNFormat) giữ nguyên từ công cụ gốc; tệp này chỉ nối với Word:
   - đọc toàn bộ tệp .docx đang mở (Office.context.document.getFileAsync) → kiểm tra y như công cụ gốc;
   - sửa chữ: tìm đúng vị trí trong Word và thay thế (Word ghi nhận Ctrl+Z, Track Changes);
   - sửa định dạng: ghi lại tệp đã sửa bằng chính hàm của công cụ gốc (WordApi 1.5),
     hoặc đặt thuộc tính đoạn/chữ qua Word API nếu Word cũ hoặc đang bật Track Changes. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const KINDS = ['Thể thức', 'Chú thích', 'Chính tả', 'Ngữ cảnh', 'Gõ Telex', 'Gõ VNI', 'Vị trí dấu', 'Dấu thanh', 'Từ dễ nhầm', 'Dấu câu', 'Dấu cách', 'Viết hoa', 'Lặp từ', 'Ký tự lạ'];

  let D = null, R = null, active = -1, wordMap = [], busyFlag = false;
  const hidden = new Set(), session = new Set();
  let dict = new Set();
  try { dict = new Set(JSON.parse(localStorage.getItem('vnspell-dict') || '[]')); } catch (e) { }
  function saveDict() { try { localStorage.setItem('vnspell-dict', JSON.stringify([...dict])); } catch (e) { } $('dictN').textContent = dict.size; }
  try { const o = JSON.parse(localStorage.getItem('vnspell-opts') || '{}'); for (const k in o) { const el = $(k); if (el) el.type === 'checkbox' ? el.checked = o[k] : el.value = o[k]; } } catch (e) { }
  function saveOpts() { try { const o = {}; ['style', 'fmtMode'].forEach(k => o[k] = $(k).value); ['punct', 'ctx', 'notes', 'cap'].forEach(k => o[k] = $(k).checked); localStorage.setItem('vnspell-opts', JSON.stringify(o)); } catch (e) { } }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function toast(m, ms) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms || 2600); }
  function busy(msg) { busyFlag = !!msg; $('busy').classList.toggle('hidden', !msg); $('busyMsg').textContent = msg || ''; document.querySelectorAll('button').forEach(b => { if (!b.dataset.keep) b.disabled = !!msg || b._dis; }); }
  const isSet = (s, v) => { try { return Office.context.requirements.isSetSupported(s, v); } catch (e) { return false; } };

  /* ================= ĐỌC TỆP TỪ WORD ================= */
  function fetchDocx() {
    return new Promise((resolve, reject) => {
      Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: 4194304 }, r => {
        if (r.status !== Office.AsyncResultStatus.Succeeded) return reject(new Error(r.error && r.error.message || 'không đọc được văn bản'));
        const f = r.value, n = f.sliceCount, parts = new Array(n);
        let got = 0;
        const next = i => f.getSliceAsync(i, s => {
          if (s.status !== Office.AsyncResultStatus.Succeeded) { f.closeAsync(); return reject(new Error(s.error && s.error.message || 'lỗi đọc tệp')); }
          parts[i] = s.value.data instanceof Uint8Array ? s.value.data : new Uint8Array(s.value.data);
          if (++got === n) {
            f.closeAsync();
            const len = parts.reduce((a, p) => a + p.length, 0), u8 = new Uint8Array(len);
            let o = 0; for (const p of parts) { u8.set(p, o); o += p.length; }
            resolve(u8.buffer);
          } else next(i + 1);
        });
        next(0);
      });
    });
  }
  function toBase64(buf) {
    const u8 = new Uint8Array(buf); let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /* ================= KIỂM TRA (giống hệt công cụ gốc) ================= */
  function opts() { return { style: $('style').value, punct: $('punct').checked, context: $('ctx').checked, notes: $('notes').checked, cap: $('cap').checked, fm: $('fmtMode').value }; }
  function runChecks(D) {
    const o = opts();
    const ignore = new Set([...dict, ...session]);
    const text = D.model.text;
    let issues = VNSpell.checkText(text, { style: o.style, punct: o.punct, context: o.context, ignore });
    if (o.cap) {
      try {
        const ci = VNCapital.check(text, { ignore }).filter(c => !session.has('@' + c.start + '|' + c.text) && !issues.some(i => i.start < c.end && c.start < i.end));
        issues = issues.concat(ci).sort((a, b) => a.start - b.start);
      } catch (err) { console.error(err); }
    }
    let fmt = null, FA = null, NT = null;
    if (o.notes) {
      try {
        FA = DocxKit.analyzeFormat(D);
        NT = DocxKit.checkNotes(D, FA);
        const pri = NT.issues.filter(t => /trước số chú thích/.test(t.message));
        issues = issues.filter(i => !pri.some(t => i.start < t.end && t.start < i.end));
        const ni = NT.issues.filter(t => !session.has('@' + t.start + '|' + t.text) && !issues.some(i => i.start < t.end && t.start < i.end));
        issues = issues.concat(ni).sort((a, b) => a.start - b.start);
        NT.items = NT.items.filter(it => !session.has('#' + it.title + '|' + it.message));
      } catch (err) { console.error(err); NT = null; }
    }
    if (o.fm !== 'off' && text.trim()) {
      try {
        FA = FA || DocxKit.analyzeFormat(D);
        fmt = VNFormat.check(text, FA.paras, FA, o.fm);
        if (fmt.profile) {
          const ex = VNFormatExtra.check(text, FA.paras, FA, fmt);
          fmt.items = fmt.items.concat(ex.items);
          fmt.textIssues = fmt.textIssues.concat(ex.textIssues);
        }
        const ti = fmt.textIssues.filter(t => !session.has('@' + t.start + '|' + t.text) && !issues.some(i => i.start < t.end && t.start < i.end));
        issues = issues.concat(ti).sort((a, b) => a.start - b.start);
        fmt.items = fmt.items.filter(it => !session.has('#' + it.title + '|' + it.message));
      } catch (err) { console.error(err); fmt = null; }
    }
    issues = issues.filter(i => !session.has('@' + i.start + '|' + i.text));
    return { text, issues, fmt, FA, NT };
  }

  async function check(quiet) {
    if (busyFlag) return;
    busy('Đang đọc văn bản trong Word…');
    try {
      const buf = await fetchDocx();
      busy('Đang kiểm tra…');
      await new Promise(r => setTimeout(r, 20));
      D = await DocxKit.load(buf);
      await buildWordMap();
      R = runChecks(D);
      active = -1;
      busy(null);
      render();
      if (!quiet) toast('Đã kiểm tra xong.');
    } catch (err) { console.error(err); busy(null); toast('Lỗi: ' + err.message, 5000); }
  }
  function rerunLocal() { if (!D) return; R = runChecks(D); render(); }

  /* ================= ĐỐI CHIẾU ĐOẠN VĂN TRONG TỆP ↔ ĐOẠN VĂN TRONG WORD ================= */
  const key = s => (s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '');
  function align(mk, wk) {
    // mk, wk: mảng khoá; trả về mảng chỉ số Word cho từng phần tử mk (hoặc -1)
    const out = new Array(mk.length).fill(-1);
    let j = 0;
    for (let i = 0; i < mk.length; i++) {
      if (j < wk.length && mk[i] === wk[j]) { out[i] = j++; continue; }
      let f = -1;
      if (mk[i]) for (let d = 1; d <= 60 && j + d < wk.length; d++) if (wk[j + d] === mk[i]) { f = j + d; break; }
      if (f >= 0) { out[i] = f; j = f + 1; }
      else if (!mk[i] && j < wk.length && !wk[j]) out[i] = j++;
      else if (j < wk.length && mk[i] && wk[j] && (wk[j].startsWith(mk[i]) || mk[i].startsWith(wk[j]))) out[i] = j++;
    }
    return out;
  }
  async function buildWordMap() {
    wordMap = [];
    await Word.run(async ctx => {
      const ps = ctx.document.body.paragraphs; ps.load('items/text');
      let fnC = null, enC = null;
      if (isSet('WordApi', '1.5')) { fnC = ctx.document.body.footnotes; fnC.load('items'); enC = ctx.document.body.endnotes; enC.load('items'); }
      await ctx.sync();
      const notePs = { fn: [], en: [] };
      if (fnC) {
        for (const [k, c] of [['fn', fnC], ['en', enC]]) for (const it of c.items) { const pp = it.body.paragraphs; pp.load('items/text'); notePs[k].push(pp); }
        await ctx.sync();
      }
      const m = D.model;
      const bodyKeys = ps.items.map(p => key(p.text));
      const mk = []; for (let i = 0; i < m.bodyCount; i++) { const inf = m.pInfo.get(m.paras[i]); mk.push(key(m.text.slice(inf.start, inf.end))); }
      align(mk, bodyKeys).forEach((j, i) => { if (j >= 0) wordMap[i] = { w: 'body', i: j, key: bodyKeys[j] }; });
      for (const kind of ['fn', 'en']) {
        const mn = (m.notes || []).filter(n => n.kind === kind && !n.missing);
        const wl = notePs[kind].map(pp => pp.items.map(p => p.text));
        const nk = align(mn.map(n => key(n.paras.map(pi => { const inf = m.pInfo.get(m.paras[pi]); return m.text.slice(inf.start, inf.end); }).join(''))), wl.map(l => key(l.join(''))));
        mn.forEach((n, a) => { const b = nk[a]; if (b < 0) return; n.paras.forEach((pi, q) => { if (q < wl[b].length) wordMap[pi] = { w: kind, n: b, i: q, key: key(wl[b][q]) }; }); });
      }
    });
  }
  function paraIdxOf(pos) {
    const m = D.model;
    let lo = 0, hi = m.paras.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (m.pInfo.get(m.paras[mid]).start <= pos) lo = mid; else hi = mid - 1; }
    return lo;
  }
  async function wordPara(ctx, cache, mi) {
    const loc = wordMap[mi]; if (!loc) return null;
    if (loc.w === 'body') {
      if (!cache.body) { const ps = ctx.document.body.paragraphs; ps.load('items/text'); await ctx.sync(); cache.body = ps.items; cache.bodyKeys = ps.items.map(p => key(p.text)); }
      if (cache.bodyKeys[loc.i] === loc.key) return cache.body[loc.i];
      // văn bản đã thay đổi: tìm đoạn gần nhất có cùng nội dung
      for (let d = 1; d < 80; d++) for (const j of [loc.i - d, loc.i + d]) if (j >= 0 && j < cache.body.length && cache.bodyKeys[j] === loc.key) return cache.body[j];
      return null;
    }
    if (!cache[loc.w]) { const c = loc.w === 'fn' ? ctx.document.body.footnotes : ctx.document.body.endnotes; c.load('items'); await ctx.sync(); cache[loc.w] = c.items; cache[loc.w + 'P'] = []; }
    const note = cache[loc.w][loc.n]; if (!note) return null;
    if (!cache[loc.w + 'P'][loc.n]) { const pp = note.body.paragraphs; pp.load('items/text'); await ctx.sync(); cache[loc.w + 'P'][loc.n] = pp.items; }
    return cache[loc.w + 'P'][loc.n][loc.i] || null;
  }

  /* ================= TÌM ĐÚNG VỊ TRÍ LỖI TRONG WORD ================= */
  const wEsc = s => s.replace(/\^/g, '^^').replace(/\t/g, '^t').replace(/\n/g, '^l').replace(/ /g, '^s');
  function occIndex(hay, needle, pos) {
    if (!needle) return -1;
    let k = 0, i = hay.indexOf(needle);
    while (i >= 0 && i <= pos) { if (i === pos) return k; k++; i = hay.indexOf(needle, i + needle.length); }
    return -1;
  }
  async function locate(ctx, cache, is) {
    const m = D.model, mi = paraIdxOf(is.start), inf = m.pInfo.get(m.paras[mi]);
    if (is.end > inf.end) return null;
    const p = await wordPara(ctx, cache, mi); if (!p) return null;
    const pt = m.text.slice(inf.start, inf.end), ls = is.start - inf.start, le = is.end - inf.start, it = pt.slice(ls, le);
    if (!it) return null;
    const tried = new Set();
    for (const L of [24, 8, 0]) for (const form of ['NFC', 'NFD']) {
      const a = Math.max(0, ls - L);
      if (tried.has(a + form)) continue; tried.add(a + form);
      if (form === 'NFD' && pt.slice(a, le).normalize('NFD') === pt.slice(a, le)) continue;
      const win = pt.slice(a, le);
      if (win.length > 240) continue;
      const k = occIndex(pt, win, a); if (k < 0) continue;
      const res = p.search(wEsc(win.normalize(form)), { matchCase: true }); res.load('items/text');
      try { await ctx.sync(); } catch (e) { continue; }
      if (res.items.length <= k) continue;
      let r = res.items[k];
      if (a < ls) {
        const kk = occIndex(win, it, ls - a); if (kk < 0) continue;
        const sub = r.search(wEsc(it.normalize(form)), { matchCase: true }); sub.load('items/text');
        try { await ctx.sync(); } catch (e) { continue; }
        if (sub.items.length <= kk) continue;
        r = sub.items[kk];
      }
      return r;
    }
    return null;
  }

  async function selectIssue(idx) {
    const is = R.issues[idx]; if (!is) return;
    try {
      await Word.run(async ctx => { const r = await locate(ctx, {}, is); if (r) { r.select(); await ctx.sync(); } else toast('Không định vị được chỗ này trong Word (văn bản đã đổi?). Bấm "Kiểm tra" lại.'); });
    } catch (e) { console.error(e); }
  }
  async function selectPara(mi) {
    try { await Word.run(async ctx => { const p = await wordPara(ctx, {}, mi); if (p) { p.select(); await ctx.sync(); } }); } catch (e) { console.error(e); }
  }
  async function replaceRange(r, rep) { if (rep === '') r.delete(); else r.insertText(rep, 'Replace'); }

  async function applyText(idx, j) {
    const is = R.issues[idx]; if (!is) return;
    const rep = is.suggestions[j];
    busy('Đang sửa…');
    let ok = false;
    try { await Word.run(async ctx => { const r = await locate(ctx, {}, is); if (r) { await replaceRange(r, rep); await ctx.sync(); ok = true; } }); } catch (e) { console.error(e); }
    busy(null);
    if (!ok) { toast('Không định vị được chỗ này trong Word. Bấm "Kiểm tra" lại rồi sửa.'); return; }
    await check(true);
  }
  async function fixAll() {
    const vis = visible().filter(i => i.suggestions.length).sort((a, b) => b.start - a.start);
    if (!vis.length) return;
    busy('Đang sửa ' + vis.length + ' chỗ…');
    let ok = 0, fail = 0;
    try {
      await Word.run(async ctx => {
        const cache = {};
        for (const is of vis) {
          const r = await locate(ctx, cache, is);
          if (!r) { fail++; continue; }
          await replaceRange(r, is.suggestions[0]); await ctx.sync(); ok++;
          if ((ok + fail) % 10 === 0) $('busyMsg').textContent = 'Đang sửa… ' + (ok + fail) + '/' + vis.length;
        }
      });
    } catch (e) { console.error(e); }
    busy(null);
    await check(true);
    toast('Đã sửa ' + ok + ' chỗ' + (fail ? ', ' + fail + ' chỗ không định vị được' : '') + '. Hãy đọc lại các chỗ còn lại. Ctrl+Z trong Word để hoàn tác.', 5000);
  }
  async function markAll() {
    const vis = visible();
    if (!vis.length) return;
    busy('Đang bôi vàng…');
    let ok = 0;
    try {
      await Word.run(async ctx => {
        const cache = {};
        for (const is of vis) { const r = await locate(ctx, cache, is); if (r) { r.font.highlightColor = 'Yellow'; ok++; } }
        await ctx.sync();
      });
    } catch (e) { console.error(e); }
    busy(null);
    toast('Đã bôi vàng ' + ok + ' chỗ trong văn bản.');
  }

  /* ================= SỬA ĐỊNH DẠNG ================= */
  // Thay gạch chân chữ bằng đường kẻ 0,5pt sát dưới dòng chữ (đoạn trống có viền dưới, space 0)
  const RPR_ORDER = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'];
  const PPR_ORDER = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'];
  const kidsW = (n, name) => n ? [...n.childNodes].filter(c => c.nodeType === 1 && c.namespaceURI === W && (!name || c.localName === name)) : [];
  function childW(parent, name, order) {
    let el = kidsW(parent, name)[0]; if (el) return el;
    el = parent.ownerDocument.createElementNS(W, 'w:' + name);
    const my = order.indexOf(name), ref = kidsW(parent).find(c => order.indexOf(c.localName) > my);
    parent.insertBefore(el, ref || null); return el;
  }
  const setW = (el, k, v) => el.setAttributeNS(W, 'w:' + k, String(v));
  const getW = (el, k) => el ? (el.getAttributeNS(W, k) || el.getAttribute('w:' + k)) : null;
  let cvs = null;
  function measurePt(str, sz, bold) {
    cvs = cvs || document.createElement('canvas');
    const c = cvs.getContext('2d'); c.font = (bold ? 'bold ' : '') + sz + 'pt "Times New Roman", Times, serif';
    return c.measureText(str).width * 0.75;
  }
  function containerPt(p, D) {
    for (let n = p.parentNode; n; n = n.parentNode) {
      if (n.nodeType === 1 && n.namespaceURI === W && n.localName === 'tc') {
        const tcW = kidsW(kidsW(n, 'tcPr')[0], 'tcW')[0];
        let w = tcW && (getW(tcW, 'type') || 'dxa') === 'dxa' ? +getW(tcW, 'w') : 0;
        if (!w) { // theo lưới bảng
          const tr = n.parentNode, tbl = tr && tr.parentNode, grid = kidsW(kidsW(tbl, 'tblGrid')[0], 'gridCol');
          const ci = kidsW(tr, 'tc').indexOf(n); w = grid[ci] ? +getW(grid[ci], 'w') : 0;
        }
        if (w) return (w - 216) / 20;
      }
    }
    const body = D.doc.getElementsByTagNameNS(W, 'body')[0], sp = kidsW(body, 'sectPr')[0];
    const pg = kidsW(sp, 'pgSz')[0], mar = kidsW(sp, 'pgMar')[0];
    return ((pg ? +getW(pg, 'w') : 11906) - (mar ? +getW(mar, 'left') + +getW(mar, 'right') : 2835)) / 20;
  }
  function ulineXml(D, FA, fix) {
    fix.idx.forEach((i, k) => {
      const fp = FA.paras[i]; if (!fp) return;
      const p = fp.node, kind = fix.kinds[k];
      // bỏ gạch chân chữ
      const killU = rPr => { kidsW(rPr, 'u').forEach(u => rPr.removeChild(u)); setW(childW(rPr, 'u', RPR_ORDER), 'val', 'none'); };
      for (const r of [...p.getElementsByTagNameNS(W, 'r')]) {
        let rPr = kidsW(r, 'rPr')[0]; if (!rPr) { rPr = p.ownerDocument.createElementNS(W, 'w:rPr'); r.insertBefore(rPr, r.firstChild); }
        killU(rPr);
      }
      let pPr = kidsW(p, 'pPr')[0]; if (!pPr) { pPr = p.ownerDocument.createElementNS(W, 'w:pPr'); p.insertBefore(pPr, p.firstChild); }
      const mark = kidsW(pPr, 'rPr')[0]; if (mark) kidsW(mark, 'u').forEach(u => mark.removeChild(u));
      if (kind === 'none') return;
      // đã có đường kẻ (đoạn có viền dưới / hình vẽ) ngay sau thì thôi
      let nx = p.nextSibling; while (nx && nx.nodeType !== 1) nx = nx.nextSibling;
      if (nx && nx.localName === 'p' && (nx.getElementsByTagNameNS(W, 'pBdr').length || nx.getElementsByTagNameNS(W, 'drawing').length || nx.getElementsByTagNameNS(W, 'pict').length) && !nx.textContent.trim()) return;
      const last = fp.text.split('\n').pop().trim();
      const tw = measurePt(last, fp.sz || 13, fp.bold > 0.5);
      const lw = Math.max(36, kind === 'short' ? tw * 0.4 : tw);
      const avail = containerPt(p, D) - (fp.indL || 0);
      let left, right;
      if (kind === 'full-right' || fp.jc === 'right' || fp.jc === 'end') { right = 0; left = Math.max(0, avail - (kind === 'short' ? (tw + lw) / 2 : lw)); }
      else if (fp.jc === 'center') { left = right = Math.max(0, (avail - lw) / 2); }
      else { left = Math.max(0, (tw - lw) / 2); right = Math.max(0, avail - left - lw); }
      left += fp.indL || 0;
      const np = p.ownerDocument.createElementNS(W, 'w:p');
      const ppr = p.ownerDocument.createElementNS(W, 'w:pPr'); np.appendChild(ppr);
      const bdr = childW(ppr, 'pBdr', PPR_ORDER), bot = p.ownerDocument.createElementNS(W, 'w:bottom');
      setW(bot, 'val', 'single'); setW(bot, 'sz', 4); setW(bot, 'space', 0); setW(bot, 'color', '000000'); bdr.appendChild(bot);
      const spc = childW(ppr, 'spacing', PPR_ORDER); setW(spc, 'before', 0); setW(spc, 'after', Math.max(60, Math.round((fp.after || 0) * 20))); setW(spc, 'line', 240); setW(spc, 'lineRule', 'auto');
      const ind = childW(ppr, 'ind', PPR_ORDER); setW(ind, 'left', Math.round(left * 20)); setW(ind, 'right', Math.round(right * 20)); setW(ind, 'firstLine', 0);
      setW(childW(ppr, 'jc', PPR_ORDER), 'val', 'left');
      const mr = childW(ppr, 'rPr', PPR_ORDER); setW(childW(mr, 'sz', RPR_ORDER), 'val', 2); setW(childW(mr, 'szCs', RPR_ORDER), 'val', 2);
      p.parentNode.insertBefore(np, p.nextSibling);
      // sát chữ: bỏ khoảng cách sau của dòng chữ
      const sp0 = childW(pPr, 'spacing', PPR_ORDER); setW(sp0, 'after', 0);
    });
  }

  // Thêm dấu "*" dưới tên cơ quan ban hành (văn bản của Đảng)
  function starXml(D, FA, fix) {
    const fp = FA.paras[fix.idx]; if (!fp) return;
    let after = fp.node, nx = after.nextSibling;
    while (nx && (nx.nodeType !== 1 || (nx.localName === 'p' && !nx.textContent.trim() && nx.getElementsByTagNameNS(W, 'pBdr').length))) { if (nx.nodeType === 1) after = nx; nx = nx.nextSibling; }
    const doc = after.ownerDocument, np = doc.createElementNS(W, 'w:p'), ppr = doc.createElementNS(W, 'w:pPr');
    np.appendChild(ppr);
    const spc = childW(ppr, 'spacing', PPR_ORDER); setW(spc, 'before', 0); setW(spc, 'after', 0);
    const ind = childW(ppr, 'ind', PPR_ORDER); setW(ind, 'firstLine', 0);
    setW(childW(ppr, 'jc', PPR_ORDER), 'val', 'center');
    const r = doc.createElementNS(W, 'w:r'), rpr = doc.createElementNS(W, 'w:rPr'); r.appendChild(rpr);
    const f = childW(rpr, 'rFonts', RPR_ORDER); ['ascii', 'hAnsi', 'cs'].forEach(a => setW(f, a, 'Times New Roman'));
    setW(childW(rpr, 'sz', RPR_ORDER), 'val', Math.round((fp.sz || 14) * 2)); setW(childW(rpr, 'szCs', RPR_ORDER), 'val', Math.round((fp.sz || 14) * 2));
    const t = doc.createElementNS(W, 'w:t'); t.textContent = '*'; r.appendChild(t); np.appendChild(r);
    after.parentNode.insertBefore(np, after.nextSibling);
  }
  // Unicode tổ hợp → dựng sẵn (TCVN 6909:2001)
  function nfcXml(D) { for (const x of [D.doc, D.fn, D.en]) if (x) for (const t of x.getElementsByTagNameNS(W, 't')) { const v = t.textContent, n = v.normalize('NFC'); if (v !== n) t.textContent = n; } }
  // khoảng cách đầu trang (vị trí số trang)
  function hdrXml(D, fix) { for (const sp of D.doc.getElementsByTagNameNS(W, 'sectPr')) { const m = kidsW(sp, 'pgMar')[0]; if (m) setW(m, 'header', Math.round(fix.mm * 56.6929)); } }
  const CUSTOM = ['uline', 'star', 'nfc', 'hdr'];
  const itemKey = it => it.title + '|' + it.message;
  async function trackingOn() {
    if (!isSet('WordApi', '1.4')) return false;
    let on = false;
    await Word.run(async ctx => { ctx.document.load('changeTrackingMode'); await ctx.sync(); on = ctx.document.changeTrackingMode && ctx.document.changeTrackingMode !== 'Off'; });
    return on;
  }
  async function fixFormat(items) {
    items = items.filter(it => it.fix); if (!items.length) return;
    let route = 'file';
    if (!isSet('WordApi', '1.5')) route = 'api';
    else { try { if (await trackingOn()) route = 'api'; } catch (e) { } }
    let msg = '';
    if (route === 'file') {
      busy('Đang sửa định dạng…');
      try {
        // đọc lại tệp mới nhất, kiểm tra lại để lấy đúng các mục cần sửa
        const D2 = await DocxKit.load(await fetchDocx());
        const R2 = runChecks(D2);
        const want = new Set(items.map(itemKey)), wantT = new Set(items.map(it => it.title));
        const fresh = [].concat(R2.fmt ? R2.fmt.items : [], R2.NT ? R2.NT.items : []).filter(it => it.fix && (want.has(itemKey(it)) || wantT.has(it.title)));
        if (!fresh.length) { busy(null); await check(true); toast('Các mục này đã được sửa.'); return; }
        for (const it of fresh.filter(x => x.fix.type === 'uline')) ulineXml(D2, R2.FA, it.fix);
        for (const it of fresh.filter(x => x.fix.type === 'star')) starXml(D2, R2.FA, it.fix);
        for (const it of fresh.filter(x => x.fix.type === 'hdr')) hdrXml(D2, it.fix);
        if (fresh.some(x => x.fix.type === 'nfc')) nfcXml(D2);
        const rest = fresh.filter(x => !CUSTOM.includes(x.fix.type)).map(x => x.fix);
        if (rest.length) DocxKit.applyFormatFixes(D2, rest);
        const blob = await DocxKit.save(D2, null);
        const b64 = toBase64(await blob.arrayBuffer());
        await Word.run(async ctx => {
          const before = ctx.document.body.paragraphs; before.load('items'); await ctx.sync();
          const nBefore = before.items.length + fresh.filter(x => x.fix.type === 'uline').reduce((a, x) => a + x.fix.kinds.filter(k => k !== 'none').length, 0) + fresh.filter(x => x.fix.type === 'star').length;
          try { ctx.document.insertFileFromBase64(b64, 'Replace', { importTheme: true, importStyles: true, importParagraphSpacing: true, importPageColor: true, importDifferentOddEvenPages: true }); await ctx.sync(); }
          catch (e) { ctx.document.insertFileFromBase64(b64, 'Replace'); await ctx.sync(); }
          const after = ctx.document.body.paragraphs; after.load('items/text'); await ctx.sync();
          if (after.items.length > nBefore) { const lp = after.items[after.items.length - 1]; if (!lp.text) { try { lp.getRange('Whole').delete(); await ctx.sync(); } catch (e) { } } }
        });
        msg = 'Đã sửa ' + fresh.length + ' mục định dạng. Ctrl+Z trong Word để hoàn tác.';
      } catch (e) {
        console.error(e); route = 'api'; msg = '';
      }
    }
    if (route === 'api') {
      busy('Đang sửa định dạng…');
      const left = [];
      try { await Word.run(async ctx => { await fixViaApi(ctx, items, left); }); } catch (e) { console.error(e); left.push('lỗi: ' + e.message); }
      msg = 'Đã sửa định dạng.' + (left.length ? ' Cần sửa tay: ' + [...new Set(left)].join('; ') + '.' : '');
    }
    busy(null);
    await check(true);
    toast(msg, 7000);
  }
  const JC = { both: 'Justified', distribute: 'Justified', center: 'Centered', right: 'Right', end: 'Right', left: 'Left', start: 'Left' };
  async function fixViaApi(ctx, items, left) {
    const cache = {};
    items = items.filter(x => x.fix.type !== 'star').concat(items.filter(x => x.fix.type === 'star')); // chèn đoạn mới sau cùng
    for (const it of items) {
      const f = it.fix;
      if (f.type === 'page') {
        if (isSet('WordApiDesktop', '1.3')) {
          const secs = ctx.document.sections; secs.load('items'); await ctx.sync();
          for (const s of secs.items) {
            const ps = s.pageSetup;
            if (f.props.margins) { const pt = mm => mm * 72 / 25.4; ps.topMargin = pt(f.props.margins.top); ps.bottomMargin = pt(f.props.margins.bottom); ps.leftMargin = pt(f.props.margins.left); ps.rightMargin = pt(f.props.margins.right); }
            if (f.props.a4) { ps.load('orientation'); await ctx.sync(); const land = ps.orientation === 'Landscape'; ps.pageWidth = land ? 841.9 : 595.3; ps.pageHeight = land ? 595.3 : 841.9; }
          }
          await ctx.sync();
        } else left.push(f.props.margins ? 'lề trang (Layout › Margins › Custom: ' + ['top', 'bottom', 'left', 'right'].map(k => ({ top: 'trên', bottom: 'dưới', left: 'trái', right: 'phải' }[k]) + ' ' + f.props.margins[k] / 10 + ' cm').join(', ') + ')' : 'khổ giấy A4');
        continue;
      }
      if (f.type === 'nfc') { left.push('chuyển chữ Unicode tổ hợp sang dựng sẵn (Unikey Toolkit: Unicode tổ hợp → Unicode)'); continue; }
      if (f.type === 'hdr') {
        if (isSet('WordApiDesktop', '1.3')) { const secs = ctx.document.sections; secs.load('items'); await ctx.sync(); for (const sc of secs.items) sc.pageSetup.headerDistance = f.mm * 72 / 25.4; await ctx.sync(); }
        else left.push('khoảng cách đầu trang 1 cm (Layout › Margins › Custom › Layout › Header)');
        continue;
      }
      if (f.type === 'star') {
        const p = await wordPara(ctx, cache, f.idx); if (!p) { left.push('dấu * dưới tên cơ quan'); continue; }
        p.load('font/size'); await ctx.sync();
        const np = p.insertParagraph('*', 'After'); np.alignment = 'Centered'; np.firstLineIndent = 0; np.spaceAfter = 0; np.spaceBefore = 0; np.font.underline = 'None'; np.font.bold = false; np.font.size = p.font.size || 14;
        await ctx.sync(); continue;
      }
      const idx = it.paras || (f.idx) || [];
      for (const mi of idx) {
        const p = await wordPara(ctx, cache, mi); if (!p) continue;
        const rr = f.runs || {}, pp = f.para || {};
        if (rr.font) p.font.name = rr.font;
        if (rr.sz) p.font.size = rr.sz;
        if (rr.b !== undefined) p.font.bold = !!rr.b;
        if (rr.i !== undefined) p.font.italic = !!rr.i;
        if (rr.u !== undefined) p.font.underline = rr.u ? 'Single' : 'None';
        if (rr.color) p.font.color = '#' + rr.color;
        if (rr.caps !== undefined) { try { p.font.allCaps = !!rr.caps; } catch (e) { } }
        if (f.type === 'uline') { p.font.underline = 'None'; left.push('kẻ đường 0,5pt sát dưới dòng chữ đã bỏ gạch chân (Word bản này không tự chèn được)'); }
        if (pp.jc) p.alignment = JC[pp.jc] || 'Justified';
        if (pp.firstLine !== undefined) p.firstLineIndent = pp.firstLine / 20;
        if (pp.after !== undefined) p.spaceAfter = pp.after / 20;
        if (pp.before !== undefined) p.spaceBefore = pp.before / 20;
        if (pp.line !== undefined) {
          if (pp.lineRule === 'exact') {
            const fp = R.FA && R.FA.paras[mi];
            p.lineSpacing = pp.line / 20;
            if (!fp || fp.lineRule !== 'exact') left.push('giãn dòng Exactly ' + pp.line / 20 + ' pt (Paragraph › Line spacing › Exactly)');
          } else p.lineSpacing = pp.line / 240 * 12;
        }
      }
      await ctx.sync();
    }
  }

  /* ================= GIAO DIỆN ================= */
  const visible = () => R ? R.issues.filter(i => !hidden.has(i.kind)) : [];
  function render() {
    const vis = visible();
    if (!R) { $('list').innerHTML = '<div class="empty">Bấm <b>Kiểm tra</b> để kiểm tra văn bản đang mở.</div>'; $('count').innerHTML = '–<small>chỗ cần sửa</small>'; $('chips').innerHTML = ''; return; }
    const fmt = R.fmt, NT = R.NT;
    const nItems = (fmt && !hidden.has('Thể thức') ? fmt.items.length : 0) + (NT && !hidden.has('Chú thích') ? NT.items.length : 0);
    $('count').innerHTML = (vis.length + nItems) + '<small>' + (vis.length === R.issues.length ? 'chỗ cần sửa' : '/ ' + R.issues.length + ' (đang lọc)') + '</small>';
    const counts = {}; R.issues.forEach(i => counts[i.kind] = (counts[i.kind] || 0) + 1);
    if (fmt && fmt.items.length) counts['Thể thức'] = (counts['Thể thức'] || 0) + fmt.items.length;
    if (NT && NT.items.length) counts['Chú thích'] = (counts['Chú thích'] || 0) + NT.items.length;
    $('chips').innerHTML = KINDS.filter(k => counts[k] || hidden.has(k)).map(k => '<span class="chip' + (hidden.has(k) ? ' off' : '') + '" data-k="' + esc(k) + '">' + esc(k) + '<b>' + (counts[k] || 0) + '</b></span>').join('');
    let h = fmtHTML() + notesHTML();
    if (!vis.length && !nItems) h += '<div class="empty"><div class="ok">✓</div>Không phát hiện lỗi nào' + (R.issues.length ? ' (một số loại đang bị ẩn)' : '') + '.</div>';
    else h += vis.map(i => itemHTML(i, R.issues.indexOf(i))).join('');
    $('list').innerHTML = h;
    setDis('btnFixAll', !vis.some(i => i.suggestions.length));
    setDis('btnMark', !vis.length);
  }
  function setDis(id, v) { const b = $(id); b._dis = v; b.disabled = v || busyFlag; }
  function fmtHTML() {
    const fmt = R.fmt;
    if (!fmt || !fmt.profile || hidden.has('Thể thức')) return '';
    const P = fmt.profile, fixable = fmt.items.filter(it => it.fix);
    let h = '<div class="fmtbox"><h3>📐 Thể thức theo ' + esc(P.name) + '</h3><div class="sub">' + ($('fmtMode').value === 'auto' ? 'Tự nhận biết loại văn bản. ' : '') + 'Kiểm tra trang, phông, cỡ chữ, căn lề, giãn dòng, các thành phần thể thức.</div>';
    if (!fmt.items.length) h += '<div class="fok">✓ Không phát hiện lỗi định dạng' + (fmt.textIssues.length ? ' (lỗi cách ghi liệt kê bên dưới)' : '') + '.</div>';
    if (fixable.length > 1) h += '<div class="acts" style="margin-bottom:6px"><button class="fx" data-fixall="1">Sửa tự động ' + fixable.length + ' mục định dạng</button></div>';
    fmt.items.forEach((it, k) => {
      h += '<div class="fitem" data-fi="' + k + '"><b>' + esc(it.title) + '</b>' + (it.paras && it.paras.length > 1 ? ' · ' + it.paras.length + ' đoạn' : '') + '<div class="m">' + esc(it.message) + '</div><div class="acts">' + (it.fix ? '<button class="fx" data-fix="' + k + '">Sửa tự động</button>' : '') + (it.paras && it.paras.length ? '<button class="act" data-goto="' + k + '">Xem</button>' : '') + '<button class="act" data-fign="' + k + '">Bỏ qua</button></div></div>';
    });
    return h + '</div>';
  }
  function notesHTML() {
    const NT = R.NT;
    if (!NT || hidden.has('Chú thích') || (!NT.count && !NT.items.length)) return '';
    let h = '<div class="fmtbox nbox"><h3>🔖 Chú thích (footnote)</h3><div class="sub">' + NT.count + ' chú thích, ' + NT.refs + ' vị trí đánh số.</div>';
    if (!NT.items.length) h += '<div class="fok">✓ Không phát hiện lỗi cấu trúc, trình bày chú thích.</div>';
    NT.items.forEach((it, k) => {
      h += '<div class="fitem" data-ni="' + k + '"><b>' + esc(it.title) + '</b>' + (it.paras && it.paras.length > 1 ? ' · ' + it.paras.length + ' đoạn' : '') + '<div class="m">' + esc(it.message) + '</div><div class="acts">' + (it.fix ? '<button class="fx" data-nfix="' + k + '">Sửa tự động</button>' : '') + (it.paras && it.paras.length ? '<button class="act" data-ngoto="' + k + '">Xem</button>' : '') + '<button class="act" data-nign="' + k + '">Bỏ qua</button></div></div>';
    });
    return h + '</div>';
  }
  const isWordIssue = i => /\p{L}/u.test(i.text) && !['Dấu câu', 'Dấu cách', 'Viết hoa', 'Lặp từ', 'Thể thức', 'Chú thích'].includes(i.kind);
  function sugHTML(i, idx) {
    const s = i.suggestions.map((g, j) => '<span class="sug' + (g.trim() === '' ? ' del' : '') + '" data-i="' + idx + '" data-j="' + j + '">' + (g === '' ? 'xoá' : g === ' ' ? '1 dấu cách' : esc(g)) + '</span>').join('');
    return '<div class="sugs">' + s + '<button class="act" data-ign="' + idx + '">Bỏ qua</button>' + (isWordIssue(i) ? '<button class="act" data-dict="' + idx + '">Thêm vào từ điển</button>' : '') + '</div>';
  }
  function itemHTML(i, idx) {
    const shown = /^[ \t ]+$/.test(i.text) ? '␣'.repeat(i.text.length) : i.text;
    const m = D.model, pi = paraIdxOf(i.start), inf = m.pInfo.get(m.paras[pi]);
    const ctxL = m.text.slice(Math.max(inf.start, i.start - 28), i.start), ctxR = m.text.slice(i.end, Math.min(inf.end, i.end + 28));
    return '<div class="item' + (idx === active ? ' active' : '') + '" data-item="' + idx + '"><div class="top"><span class="w">' + esc(shown) + '</span><span class="k">' + esc(i.kind) + (inf.note ? ' · chú thích' : '') + '</span></div><div class="ctx">…' + esc(ctxL) + '<u>' + esc(shown) + '</u>' + esc(ctxR) + '…</div><div class="msg">' + esc(i.message) + '</div>' + sugHTML(i, idx) + '</div>';
  }
  function gotoPara(src, k, step) {
    const it = src && src.items[k]; if (!it || !it.paras || !it.paras.length) return;
    it._cur = step ? ((it._cur == null ? -1 : it._cur) + 1) % it.paras.length : (it._cur || 0);
    selectPara(it.paras[it._cur]);
  }

  document.addEventListener('click', e => {
    if (busyFlag) return;
    const t = e.target;
    const sug = t.closest('.sug'); if (sug) { applyText(+sug.dataset.i, +sug.dataset.j); return; }
    const fx = t.closest('[data-fix]'); if (fx) { fixFormat([R.fmt.items[+fx.dataset.fix]]); return; }
    const fa = t.closest('[data-fixall]'); if (fa) { fixFormat(R.fmt.items.filter(it => it.fix)); return; }
    const fg = t.closest('[data-fign]'); if (fg) { const it = R.fmt.items[+fg.dataset.fign]; session.add('#' + it.title + '|' + it.message); rerunLocal(); return; }
    const gt = t.closest('[data-goto]'); if (gt) { gotoPara(R.fmt, +gt.dataset.goto, true); return; }
    const nf = t.closest('[data-nfix]'); if (nf) { fixFormat([R.NT.items[+nf.dataset.nfix]]); return; }
    const ng = t.closest('[data-nign]'); if (ng) { const it = R.NT.items[+ng.dataset.nign]; session.add('#' + it.title + '|' + it.message); rerunLocal(); return; }
    const nt = t.closest('[data-ngoto]'); if (nt) { gotoPara(R.NT, +nt.dataset.ngoto, true); return; }
    const ig = t.closest('[data-ign]'); if (ig) { const i = R.issues[+ig.dataset.ign]; if (i) { if (isWordIssue(i)) session.add(i.text.toLowerCase()); else session.add('@' + i.start + '|' + i.text); rerunLocal(); } return; }
    const dc = t.closest('[data-dict]'); if (dc) { const i = R.issues[+dc.dataset.dict]; if (i) { dict.add(i.text.toLowerCase()); saveDict(); rerunLocal(); toast('Đã thêm “' + i.text + '” vào từ điển riêng.'); } return; }
    const nI = t.closest('[data-ni]'); if (nI) { gotoPara(R.NT, +nI.dataset.ni, false); return; }
    const fi = t.closest('.fitem'); if (fi) { gotoPara(R.fmt, +fi.dataset.fi, false); return; }
    const it = t.closest('.item'); if (it) {
      active = +it.dataset.item;
      document.querySelectorAll('.item.active').forEach(x => x.classList.remove('active')); it.classList.add('active');
      selectIssue(active); return;
    }
    const ch = t.closest('.chip'); if (ch) { const k = ch.dataset.k; hidden.has(k) ? hidden.delete(k) : hidden.add(k); render(); return; }
  });
  $('btnCheck').onclick = () => check();
  $('btnFixAll').onclick = fixAll;
  $('btnMark').onclick = markAll;
  $('btnOpts').onclick = () => $('opts').classList.toggle('hidden');
  ['style', 'punct', 'ctx', 'notes', 'cap', 'fmtMode'].forEach(k => $(k).onchange = () => { saveOpts(); rerunLocal(); });
  $('dictClear').onclick = () => { dict.clear(); saveDict(); rerunLocal(); };
  $('dictN').textContent = dict.size;

  Office.onReady(info => {
    if (info.host !== Office.HostType.Word) { $('list').innerHTML = '<div class="empty">Công cụ này chạy bên trong Microsoft Word.<br>Mở Word › Trang đầu › <b>Kiểm tra VB</b>.</div>'; return; }
    render();
    if (!isSet('WordApi', '1.5')) $('ver').textContent = 'Word bản cũ: một số mục định dạng (giãn dòng Exactly, đường kẻ) sẽ hướng dẫn sửa tay.';
    check(true);
  });
  window.__kt = { check, runChecks, get R() { return R; }, get D() { return D; }, get map() { return wordMap; } };
})();
