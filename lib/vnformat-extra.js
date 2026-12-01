/* Luật bổ sung, chạy sau VNFormat.check. Mỗi luật ghi nguồn:
   [NĐ30] Phụ lục I Nghị định 30/2020/NĐ-CP; [HD05] Hướng dẫn 05-HD/VPTW ngày 27/5/2026 (kèm Phụ lục 2);
   [PV01] mẫu trình bày của Phòng Tham mưu CATP Huế. */
(function (root) {
  'use strict';
  const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const norm = s => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const RE_TN = /^Độc lập\s*[-–—]?\s*Tự do\s*[-–—]?\s*Hạnh phúc\.?$/i;
  const RE_TD = /^ĐẢNG CỘNG SẢN VIỆT NAM$/i;
  const RE_QH = /^CỘNG\s*H(Ò|O|OÀ)/i;
  const RE_KHAN = /^(HỎA TỐC|HOẢ TỐC|THƯỢNG KHẨN|KHẨN)$/i;
  const RE_RANK = /^(Đại tướng|Thượng tướng|Trung tướng|Thiếu tướng|Đại tá|Thượng tá|Trung tá|Thiếu tá|Đại u[ýy]|Thượng u[ýy]|Trung u[ýy]|Thiếu u[ýy]|Thiếu u[ýy]|Chuẩn u[ýy]|Thượng sĩ|Trung sĩ|Hạ sĩ)\s+/;
  const RE_LEGACY = /^(\.Vn|VNI[- ]|VN[- ]?Times|Vn[A-Z])/i;
  const upper = s => s === s.toUpperCase() && /\p{Lu}/u.test(s);

  function lineKind(t) {
    const last = norm(t.split('\n').pop());
    if (RE_TN.test(last)) return 'full';
    if (RE_TD.test(last)) return 'full-right';
    if (RE_QH.test(last)) return 'none'; // dưới Quốc hiệu không kẻ
    if (/^Nơi nhận/i.test(last)) return 'full';
    return 'short';
  }

  function check(text, paras, fa, res) {
    const out = { items: [], textIssues: [] };
    if (!res || !res.profile) return out;
    const P = res.profile, pid = P.id, F = res.found || {};
    const nd = pid === 'nd30', REF = nd ? 'Phụ lục I NĐ 30/2020/NĐ-CP' : 'Hướng dẫn 05-HD/VPTW';
    const T = i => paras[i] && !paras[i].note ? norm(paras[i].text) : '';
    const add = o => out.items.push(Object.assign({ ref: P.ref }, o));
    const tIssue = (start, end, message, sugs) => out.textIssues.push({ start, end, text: text.slice(start, end), kind: 'Thể thức', message: message + ' (' + P.short + ')', suggestions: sugs });
    const fmtR = r => r[0] === r[1] ? String(r[0]) : r[0] + '–' + r[1];
    const inR = (v, r) => v >= r[0] && v <= r[1];
    // kiểm tra cỡ/đậm/nghiêng một đoạn, gom vào một mục
    const props = (i, label, spec) => {
      if (!fa || i < 0 || !paras[i]) return;
      const p = paras[i], probs = [], fx = {};
      if (spec.sz && p.sz && !inR(p.sz, spec.sz)) { probs.push('cỡ chữ ' + p.sz + ' (cần ' + fmtR(spec.sz) + ')'); fx.sz = spec.sz[1]; }
      if (spec.b === true && p.bold < 0.8) { probs.push('chưa in đậm'); fx.b = true; }
      if (spec.b === false && p.bold > 0.5) { probs.push('không in đậm'); fx.b = false; }
      if (spec.i === true && p.italic < 0.8) { probs.push('chưa in nghiêng'); fx.i = true; }
      if (spec.i === false && p.italic > 0.5) { probs.push('kiểu chữ đứng, không nghiêng'); fx.i = false; }
      if (probs.length) add({ level: 'para', title: label, message: label + ': ' + probs.join(', ') + ' — ' + spec.src + '.', paras: [i], fix: { type: 'para', nodes: [i], runs: fx } });
    };

    const headIdx = [F.iQH, F.iTD, F.iTN, F.iSo, F.iDate, F.iTL, F.iTY].filter(x => x >= 0);
    const H = headIdx.length ? Math.max(...headIdx) : -1;

    // 0) Bảng mã Unicode TCVN 6909:2001 [NĐ30 mục I.2; HD05 mục 1]
    if (fa) {
      const leg = [], legF = new Set();
      paras.forEach((p, i) => { const f = (p.fonts || []).filter(x => RE_LEGACY.test(x)); if (f.length) { leg.push(i); f.forEach(x => legF.add(x)); } });
      if (leg.length) {
        add({ level: 'doc', title: 'Bảng mã chữ (Unicode)', message: leg.length + ' đoạn dùng phông bảng mã cũ (' + [...legF].join(', ') + '), không phải Unicode TCVN 6909:2001. Chuyển mã bằng Unikey Toolkit (Ctrl+Shift+F6: nguồn TCVN3/VNI → đích Unicode) rồi mới đổi sang Times New Roman; đổi phông trực tiếp sẽ làm hỏng chữ.', paras: leg, fix: null });
        // không cho "Sửa tự động" đổi phông các đoạn này
        for (const it of res.items) if (it.title === 'Phông chữ' && it.fix) { it.fix = null; it.message += ' (Có phông bảng mã cũ: chuyển mã Unicode trước, không đổi phông tự động.)'; }
      }
    }
    if (text !== text.normalize('NFC')) add({ level: 'doc', title: 'Bảng mã chữ (Unicode)', message: 'Văn bản có chữ gõ kiểu Unicode tổ hợp (dấu tách rời chữ). Theo TCVN 6909:2001 dùng Unicode dựng sẵn; chữ tổ hợp dễ lỗi khi tìm kiếm, sắp xếp, ký số.', fix: { type: 'nfc' } });

    // 1) Gạch chân chữ ở phần đầu văn bản [PV01; HD05 mục 2.1: đường kẻ liền]
    if (fa && H >= 0) {
      const bad = [];
      for (let i = 0; i <= Math.min(H + 1, paras.length - 1); i++) {
        const p = paras[i], t = T(i);
        if (!t || p.underline < 0.3 || /^Nơi nhận/i.test(t)) continue;
        bad.push(i);
      }
      if (bad.length) add({
        level: 'para', title: 'Gạch chân chữ ở đầu văn bản',
        message: bad.length + ' dòng (' + bad.map(i => '"' + T(i).split('\n').pop().slice(0, 30) + '"').join(', ') + ') đang dùng gạch chân chữ (Underline), đè lên dấu nặng. Thay bằng đường kẻ nét đơn 0,5pt đặt sát dưới dòng chữ.',
        paras: bad, fix: { type: 'uline', idx: bad.slice(), kinds: bad.map(i => lineKind(paras[i].text)) }
      });
    }

    // Tên cơ quan: dòng in hoa ngay trên "Số …" (bỏ qua dấu *, đường kẻ)
    const agency = [];
    if (F.iSo > 0) for (let i = F.iSo - 1; i >= 0; i--) {
      const t = T(i); if (!t || /^\*+$/.test(t)) continue;
      if (upper(t) && !RE_QH.test(t) && !RE_TD.test(t) && !RE_KHAN.test(t) && (!fa || !paras[F.iSo].table || paras[i].table === paras[F.iSo].table)) agency.unshift(i); else break;
      if (agency.length >= 3) break;
    }
    const iBH = agency.length ? agency[agency.length - 1] : -1;

    // 1b) Thiếu đường kẻ [NĐ30: dưới tên cơ quan ban hành, tiêu ngữ, trích yếu; HD05: dưới tiêu đề, dưới "Nơi nhận"]
    if (fa && H >= 0) {
      const hasShape = n => n && n.nodeType === 1 && (n.getElementsByTagNameNS(WNS, 'drawing').length || n.getElementsByTagNameNS(WNS, 'pict').length);
      const sib = (n, dir) => { let x = dir > 0 ? n.nextSibling : n.previousSibling; while (x && x.nodeType !== 1) x = dir > 0 ? x.nextSibling : x.previousSibling; return x; };
      const hasLine = i => {
        const n = fa.paras[i] && fa.paras[i].node; if (!n) return true;
        const pBdr = n.getElementsByTagNameNS(WNS, 'pBdr')[0];
        if (pBdr && pBdr.getElementsByTagNameNS(WNS, 'bottom').length) return true;
        if (hasShape(n) || hasShape(sib(n, -1))) return true;
        let x = sib(n, 1);
        for (let k = 0; k < 2 && x && x.localName === 'p' && !x.textContent.trim(); k++, x = sib(x, 1)) if (x.getElementsByTagNameNS(WNS, 'pBdr').length || hasShape(x)) return true;
        return false;
      };
      const targets = [];
      if (nd) {
        if (iBH >= 0) targets.push([iBH, 'tên cơ quan ban hành', 'short']);
        if (F.iTN >= 0) targets.push([F.iTN, 'tiêu ngữ', 'full']);
        if (F.iTL >= 0 && F.iTY >= 0) targets.push([F.iTY, 'trích yếu', 'short']);
      } else {
        if (F.iTD >= 0) targets.push([F.iTD, '"ĐẢNG CỘNG SẢN VIỆT NAM"', 'full-right']);
        if (F.iNN >= 0) targets.push([F.iNN, '"Nơi nhận"', 'full']);
      }
      const miss = targets.filter(([i]) => paras[i].underline < 0.3 && !hasLine(i));
      if (miss.length) add({
        level: 'para', title: 'Đường kẻ dưới dòng chữ',
        message: 'Chưa thấy đường kẻ dưới ' + miss.map(x => x[1]).join(', ') + ' (nét liền 0,5pt, sát dưới dòng chữ' + (nd ? '; dưới tên cơ quan và trích yếu dài 1/3–1/2 dòng chữ, dưới tiêu ngữ dài bằng tiêu ngữ' : '; dưới tiêu đề dài bằng tiêu đề, canh phải') + '). Nếu đã kẻ bằng hình vẽ thì bấm "Bỏ qua".',
        paras: miss.map(x => x[0]), fix: { type: 'uline', idx: miss.map(x => x[0]), kinds: miss.map(x => x[2]) }
      });
    }

    // 2) Tên cơ quan cấp trên / cơ quan ban hành [NĐ30 mục II.2: 12–13, in hoa, ban hành đậm; HD05 PL2: 14, in hoa, ban hành đậm]
    const szCQ = nd ? [12, 13] : [14, 14], srcCQ = nd ? 'NĐ 30: in hoa, cỡ 12–13' : 'HD 05: in hoa, cỡ 14';
    agency.forEach((i, k) => {
      const last = k === agency.length - 1;
      props(i, last ? 'Tên cơ quan ban hành' : 'Tên cơ quan cấp trên', { sz: szCQ, b: last ? true : false, src: srcCQ + (last ? ', đứng, đậm' : ', đứng, không đậm') });
    });

    // 3) Dấu chỉ mức độ khẩn [NĐ30: 13–14 in hoa đứng đậm; HD05 PL2: 14 in hoa đứng đậm]
    for (let i = 0; i < Math.min(paras.length, H + 4); i++) if (RE_KHAN.test(T(i))) props(i, 'Dấu chỉ mức độ khẩn', { sz: nd ? [13, 14] : [14, 14], b: true, src: nd ? 'NĐ 30: in hoa, cỡ 13–14, đứng, đậm' : 'HD 05: in hoa, cỡ 14, đứng, đậm' });

    if (!nd) {
      // 4) Dấu * dưới tên cơ quan ban hành [HD05 mục 2.2.1]
      const lim = Math.min(paras.length, Math.max(H + 3, 12));
      let star = -1;
      for (let i = 0; i < lim; i++) if (/^\*+$/.test(T(i))) { star = i; break; }
      if (F.iTD >= 0 && star < 0) add({ level: 'doc', title: 'Dấu * dưới tên cơ quan', message: 'HD 05 mục 2.2.1: dưới tên cơ quan ban hành' + (iBH >= 0 ? ' "' + T(iBH) + '"' : '') + ' có dấu sao (*), ngăn cách với số và ký hiệu.', paras: iBH >= 0 ? [iBH] : undefined, fix: iBH >= 0 ? { type: 'star', idx: iBH } : null });
      // 5) "ĐẢNG CỘNG SẢN VIỆT NAM" góc phải [HD05 PL2]
      if (fa && F.iTD >= 0) {
        const jc = paras[F.iTD].jc;
        if (jc !== 'right' && jc !== 'end') add({ level: 'para', title: 'Tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM"', message: 'Tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM" đặt góc phải trang đầu, canh lề phải (đường kẻ bên dưới dài bằng tiêu đề).', paras: [F.iTD], fix: { type: 'para', nodes: [F.iTD], para: { jc: 'right' } } });
      }
      // 6) Số trang cách mép trên 10 mm [HD05 mục 5.1]
      if (fa && fa.pages.length && (paras.length > 25 || text.length > 3500)) {
        const sp = fa.pages[fa.pages.length - 1].node, mar = sp && [...sp.childNodes].find(c => c.localName === 'pgMar');
        const hd = mar ? (parseFloat(mar.getAttributeNS(WNS, 'header') || mar.getAttribute('w:header')) || 0) / 56.6929 : null;
        if (hd != null && Math.abs(hd - 10) > 1.5) add({ level: 'page', title: 'Số trang', message: 'Số trang cách mép trên ' + (Math.round(hd * 10) / 10) + ' mm; HD 05 mục 5.1: số trang đặt giữa, cách mép trên 10 mm.', fix: { type: 'hdr', mm: 10 } });
      }
    }

    // 7) Kính gửi [NĐ30: 13–14, đứng; nhiều nơi: mỗi dòng "-", kết thúc ";", dòng cuối "." — HD05 PL2: in nghiêng, cỡ 14]
    if (F.iKG >= 0) {
      if (nd) props(F.iKG, '"Kính gửi"', { sz: [13, 14], i: false, src: 'NĐ 30: in thường, cỡ 13–14, đứng' });
      else props(F.iKG, '"Kính gửi"', { sz: [14, 14], i: true, src: 'HD 05: in thường, nghiêng, cỡ 14' });
      if (/^Kính (gửi|trình)\s*:?\s*$/i.test(T(F.iKG))) {
        const list = []; for (let i = F.iKG + 1; i < paras.length && list.length < 20; i++) { const t = T(i); if (!t) break; if (!/^[-–+]/.test(t)) break; list.push(i); }
        list.forEach((i, k) => {
          const pp = paras[i], tt = pp.text.replace(/\s+$/, ''), want = k === list.length - 1 ? '.' : ';', ch = tt.slice(-1);
          if (ch !== want) { const pos = pp.start + tt.length; tIssue(pos - 1, pos, k === list.length - 1 ? 'Kính gửi nhiều nơi: dòng cuối kết thúc bằng dấu chấm.' : 'Kính gửi nhiều nơi: mỗi dòng kết thúc bằng dấu chấm phẩy.', [/[.;,:]/.test(ch) ? want : ch + want]); }
        });
      }
    }

    // 8) Kết thúc nội dung [NĐ30 + mẫu PV01: "./."; HD05 mục 6.2.2: dấu chấm (.)]
    const ends = [F.iSign, F.iNN].filter(x => x > H);
    if (ends.length) {
      const endBody = Math.min(...ends);
      let last = -1;
      for (let i = endBody - 1; i > H; i--) { if (T(i)) { last = i; break; } }
      if (last >= 0 && !(fa && paras[last].inTable && paras[last].table === paras[endBody].table) && !/^Nơi nhận/i.test(T(last))) {
        const p = paras[last], tt = p.text.replace(/\s+$/, '');
        const pos = p.start + tt.length, ch = tt.slice(-1);
        if (nd) {
          if (!/\.\/\.$/.test(tt)) {
            if (ch === '.') tIssue(pos - 1, pos, 'Kết thúc phần nội dung bằng dấu "./.".', ['./.']);
            else if (/[\p{L}\p{N})”"]/u.test(ch)) tIssue(pos - 1, pos, 'Kết thúc phần nội dung bằng dấu "./.".', [ch + './.']);
          }
        } else {
          if (/\.\/\.$/.test(tt)) tIssue(pos - 3, pos, 'HD 05 mục 6.2.2: kết thúc nội dung văn bản có dấu chấm (.), không dùng "./.".', ['.']);
          else if (/[\p{L}\p{N})”"]/u.test(ch)) tIssue(pos - 1, pos, 'HD 05 mục 6.2.2: kết thúc nội dung văn bản có dấu chấm (.).', [ch + '.']);
        }
      }
    }

    // 9) Không ghi quân hàm trước họ tên người ký [HD05 mục 7.1.3] (NĐ 30 cho phép lực lượng vũ trang ghi cấp bậc)
    if (!nd && F.iSign >= 0) {
      const tb = fa && paras[F.iSign].table;
      for (let i = F.iSign + 1; i < Math.min(paras.length, F.iSign + 12); i++) {
        if (tb && paras[i].table !== tb) break;
        const p = paras[i], t0 = p.text, lead = t0.length - t0.replace(/^\s+/, '').length, m = RE_RANK.exec(t0.slice(lead));
        if (m) { tIssue(p.start + lead, p.start + lead + m[0].length, 'HD 05 mục 7.1.3: không ghi quân hàm, học hàm, học vị, danh hiệu trước họ tên người ký.', ['']); break; }
      }
    }

    for (const it of out.items) if (it.fix && it.fix.nodes) it.fix.nodes = it.fix.nodes.map(i => fa && fa.paras[i] ? fa.paras[i].node : null).filter(Boolean);
    return out;
  }

  root.VNFormatExtra = { check, lineKind };
})(typeof window !== 'undefined' ? window : globalThis);
