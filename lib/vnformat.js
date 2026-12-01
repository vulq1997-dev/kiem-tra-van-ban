/* Kiểm tra thể thức văn bản theo Nghị định 30/2020/NĐ-CP (văn bản hành chính)
   và Hướng dẫn 05-HD/VPTW ngày 27/5/2026 (văn bản của Đảng). */
(function (root) {
  'use strict';
  const PROFILES = {
    nd30: {
      id: 'nd30', name: 'Nghị định 30/2020/NĐ-CP', short: 'NĐ 30', ref: 'Phụ lục I NĐ 30/2020/NĐ-CP',
      margins: { top: [20, 25], bottom: [20, 25], left: [30, 35], right: [15, 20] }, marginFix: { top: 20, bottom: 20, left: 30, right: 15 },
      body: [13, 14], bodyFix: 14,
      header1: { label: 'Quốc hiệu', sz: [12, 13], b: true, upper: true },
      header2: { label: 'Tiêu ngữ', sz: [13, 14], b: true },
      coQuan: { sz: [12, 13] },
      so: { sz: [13, 13], colon: true },
      date: { sz: [13, 14], i: true },
      tenLoai: { sz: [13, 14], b: true, upper: true },
      trichYeu: { sz: [13, 14], b: true },
      vv: { sz: [12, 13], i: false },
      indent: [[9.5, 10.5], [12.2, 13.2]], indentFix: 567,
      line: { mode: 'auto', min: 1.0, max: 1.5, exactMin: 15, exactMax: 26 }, lineFix: { line: 276, lineRule: 'auto' },
      paraMin: 6,
      sign: { sz: [13, 14], prefixes: ['TM.', 'KT.', 'TL.', 'TUQ.', 'Q.'], map: { 'T/M': 'TM.', 'K/T': 'KT.', 'T/L': 'TL.', 'T/UQ': 'TUQ.', 'TM': 'TM.', 'KT': 'KT.', 'TL': 'TL.', 'TUQ': 'TUQ.' } },
      noiNhan: { sz: [12, 12], b: true, i: true, list: [11, 11] },
      monthZero: m => m === 1 || m === 2
    },
    hd05: {
      id: 'hd05', name: 'Hướng dẫn 05-HD/VPTW (27/5/2026)', short: 'HD 05', ref: 'Hướng dẫn 05-HD/VPTW',
      margins: { top: [20, 20], bottom: [20, 20], left: [30, 30], right: [15, 15] }, marginFix: { top: 20, bottom: 20, left: 30, right: 15 },
      body: [14, 15], bodyFix: 14,
      header1: { label: 'Tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM"', sz: [15, 15], b: true, upper: true },
      header2: null,
      coQuan: { sz: [14, 14] },
      so: { sz: [14, 14], colon: false },
      date: { sz: [14, 14], i: true },
      tenLoai: { sz: [15, 16], b: true, upper: true },
      trichYeu: { sz: [14, 15], b: true },
      vv: { sz: [12, 12], i: true },
      indent: [[9.5, 10.5]], indentFix: 567,
      line: { mode: 'exact', exactMin: 18, exactMax: 22 }, lineFix: { line: 400, lineRule: 'exact' },
      paraMin: 6,
      sign: { sz: [14, 14], prefixes: ['T/M', 'K/T', 'T/L', 'Q.'], map: { 'TM.': 'T/M', 'KT.': 'K/T', 'TL.': 'T/L', 'TM': 'T/M', 'KT': 'K/T', 'TL': 'T/L' } },
      noiNhan: { sz: [14, 14], list: [12, 12] }, // (sửa) HD 05 mục 9.2.1: đường kẻ ngang bên dưới, kiểm tra trong vnformat-extra
      monthZero: m => m < 3
    }
  };
  const TEN_LOAI = ['NGHỊ QUYẾT', 'QUYẾT ĐỊNH', 'CHỈ THỊ', 'QUY CHẾ', 'QUY ĐỊNH', 'THÔNG CÁO', 'THÔNG BÁO', 'HƯỚNG DẪN', 'CHƯƠNG TRÌNH', 'KẾ HOẠCH', 'PHƯƠNG ÁN', 'ĐỀ ÁN', 'DỰ ÁN', 'BÁO CÁO', 'BIÊN BẢN', 'TỜ TRÌNH', 'HỢP ĐỒNG', 'CÔNG ĐIỆN', 'BẢN GHI NHỚ', 'BẢN THỎA THUẬN', 'BẢN THOẢ THUẬN', 'GIẤY ỦY QUYỀN', 'GIẤY UỶ QUYỀN', 'GIẤY MỜI', 'GIẤY GIỚI THIỆU', 'GIẤY NGHỈ PHÉP', 'PHIẾU GỬI', 'PHIẾU CHUYỂN', 'PHIẾU BÁO', 'THƯ CÔNG', 'KẾT LUẬN', 'NGHỊ QUYẾT', 'CHỈ THỊ', 'THÔNG TRI', 'LỜI KÊU GỌI', 'TUYÊN BỐ', 'ĐIỀU LỆ', 'CÔNG VĂN', 'TỜ TRÌNH', 'BÁO CÁO', 'QUY ĐỊNH'];
  const fmtR = r => r[0] === r[1] ? String(r[0]) : r[0] + '–' + r[1];
  const inR = (v, r, tol) => v >= r[0] - (tol || 0) && v <= r[1] + (tol || 0);
  const norm = s => s.normalize('NFC').replace(/\s+/g, ' ').trim();
  const upper = s => s === s.toUpperCase() && /\p{Lu}/u.test(s);
  const isQuocHieu = t => /^CỘNG H(O|Ò|OÀ)À?A? XÃ HỘI CHỦ NGHĨA VIỆT NAM$/i.test(norm(t).replace(/HOÀ/i, 'HÒA')) || /^CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM$/i.test(norm(t).replace(/HOÀ/i, 'HÒA'));

  function detectProfile(text) {
    const head = text.slice(0, 1500).toUpperCase();
    if (/ĐẢNG CỘNG SẢN VIỆT NAM/.test(head)) return 'hd05';
    if (/CỘNG H(Ò|O)A XÃ HỘI CHỦ NGHĨA VIỆT NAM|CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM/.test(head)) return 'nd30';
    return null;
  }

  /* paras: [{idx,start,end,text, (định dạng nếu có)}], fa: kết quả analyzeFormat (hoặc null với văn bản thường) */
  function check(text, paras, fa, mode) {
    const pid = mode === 'auto' || !mode ? detectProfile(text) : mode;
    if (!pid || !PROFILES[pid]) return { profile: null, items: [], textIssues: [] };
    const P = PROFILES[pid];
    const items = [], textIssues = [];
    const hasFmt = !!fa;
    const T = i => paras[i].note ? '' : norm(paras[i].text);
    const nonEmpty = paras.map((p, i) => i).filter(i => T(i));
    const add = (o) => items.push(Object.assign({ ref: P.ref }, o));
    const tIssue = (start, end, message, sugs) => textIssues.push({ start, end, text: text.slice(start, end), kind: 'Thể thức', message: message + ' (' + P.short + ')', suggestions: sugs });
    const inText = (i, re) => { const p = paras[i]; const m = re.exec(p.text); return m ? { s: p.start + m.index, e: p.start + m.index + m[0].length, m } : null; };

    // ---- 1. Trang ----
    if (hasFmt && fa.pages.length) {
      const pg = fa.pages[fa.pages.length - 1];
      const isA4 = pg.w && pg.h && ((Math.abs(pg.w - 210) <= 1 && Math.abs(pg.h - 297) <= 1) || (Math.abs(pg.w - 297) <= 1 && Math.abs(pg.h - 210) <= 1));
      if (pg.w && !isA4) add({ level: 'page', title: 'Khổ giấy', message: 'Khổ giấy ' + pg.w + ' × ' + pg.h + ' mm, quy định khổ A4 (210 × 297 mm).', fix: { type: 'page', props: { a4: true } } });
      const bad = [];
      for (const k of ['top', 'bottom', 'left', 'right']) if (pg[k] != null && !inR(pg[k], P.margins[k], 0.6)) bad.push({ top: 'trên', bottom: 'dưới', left: 'trái', right: 'phải' }[k] + ' ' + pg[k] + ' mm (cần ' + fmtR(P.margins[k]) + ')');
      if (bad.length) add({ level: 'page', title: 'Lề trang', message: 'Lề ' + bad.join('; ') + '.', fix: { type: 'page', props: { margins: P.marginFix } } });
      // số trang
      const hdr = pg.headers.find(h => h.type === 'default'), ftr = pg.footers.find(h => h.type === 'default');
      const hi = hdr && fa.partInfo(hdr.id), fi = ftr && fa.partInfo(ftr.id);
      const multiPage = paras.length > 25 || text.length > 3500;
      if (multiPage) {
        if (!(hi && hi.hasPage) && fi && fi.hasPage) add({ level: 'page', title: 'Số trang', message: 'Số trang đang đặt ở chân trang; quy định đặt ở giữa phần lề trên.', fix: null });
        else if (!(hi && hi.hasPage)) add({ level: 'page', title: 'Số trang', message: 'Chưa thấy đánh số trang. Số trang bằng chữ số Ả Rập, đặt giữa phần lề trên, không hiển thị ở trang đầu.', fix: null });
        else {
          if (hi.jc && hi.jc !== 'center') add({ level: 'page', title: 'Số trang', message: 'Số trang cần căn giữa theo chiều ngang.', fix: null });
          if (!pg.titlePg) add({ level: 'page', title: 'Số trang', message: 'Trang đầu đang hiển thị số trang; quy định không hiển thị số ở trang thứ nhất (bật "Different First Page").', fix: null });
        }
      }
    }

    // ---- 2. Nhận diện thành phần ----
    const find = (pred, from, to) => { for (let i = from || 0; i < Math.min(paras.length, to || paras.length); i++) if (T(i) && pred(T(i), i)) return i; return -1; };
    const HEAD = Math.min(paras.length, 40);
    const iQH = find(t => /^CỘNG\s*H(Ò|O)A|^CỘNG\s*HOÀ/i.test(t) && /CHỦ NGHĨA VIỆT NAM/i.test(t), 0, HEAD);
    const iTD = find(t => /^ĐẢNG CỘNG SẢN VIỆT NAM$/i.test(t), 0, HEAD);
    const iTN = find(t => /^Độc lập\s*[-–—]?\s*Tự do\s*[-–—]?\s*Hạnh phúc\.?$/i.test(t), 0, HEAD);
    const iSo = find(t => /^Số\s*:?\s*[\d\s.…]*[-\/]/i.test(t) || /^Số\s*:?\s*\d/.test(t), 0, HEAD);
    const iDate = find(t => t.length < 90 && /^\p{Lu}[^,]{1,40}?,?\s*ngày\s+[\d\s.…_]*\s*tháng\s+[\d\s.…_]*\s*năm\s+\d{4}/iu.test(t), 0, HEAD);
    const headerEnd = Math.max(iQH, iTD, iTN, iSo, iDate);
    const iVV = find(t => /^V\/v\b/i.test(t), 0, HEAD);
    // (sửa) tên loại phải nằm trước "Kính gửi"/"Nơi nhận"; công văn (có V/v) không có tên loại
    const iKG0 = find(t => /^Kính (gửi|trình)\b/i.test(t), 0, HEAD + 15), iNN0 = find(t => /^Nơi nhận\b/i.test(t), 0);
    const tlEnd = Math.min(...[iKG0, iNN0].filter(x => x > headerEnd), HEAD + 10);
    let iTL = find((t, i) => i > headerEnd && upper(t) && t.length <= 60 && (TEN_LOAI.some(k => t.replace(/\s+/g, ' ') === k) || (iVV < 0 && hasFmt && paras[i].jc === 'center' && paras[i].bold > 0.6)), headerEnd + 1, tlEnd);
    let iTY = iTL >= 0 ? find(t => !/^-{3,}$/.test(t), iTL + 1, iTL + 4) : -1;
    if (iTY >= 0 && (/^(Căn cứ|Kính gửi)/i.test(T(iTY)) || (upper(T(iTY)) && T(iTY).length < 40))) iTY = -1;
    const iKG = find(t => /^Kính (gửi|trình)\b/i.test(t), 0, HEAD + 15);
    const iNN = find(t => /^Nơi nhận\b/i.test(t), 0);
    const signRe = /^(TM\.?|KT\.?|TL\.?|TUQ\.?|Q\.|T\/M|K\/T|T\/L|T\/UQ)\s+\S/;
    const iSign = find((t, i) => i > Math.max(headerEnd, iTL) && signRe.test(t), Math.max(0, headerEnd + 1));

    const pf = i => hasFmt ? paras[i] : null;
    const checkEl = (i, spec, label, fixUpper) => {
      if (i < 0 || !spec) return;
      const p = pf(i), t = T(i);
      if (spec.upper && !upper(t)) { const r = inText(i, /\S.*\S|\S/); if (r) tIssue(r.s, r.e, label + ' phải viết in hoa.', [paras[i].text.trim().toUpperCase()]); }
      if (!p) return;
      const probs = [], fx = {};
      if (spec.sz && !inR(p.sz, spec.sz)) { probs.push('cỡ chữ ' + p.sz + ' (cần ' + fmtR(spec.sz) + ')'); fx.sz = spec.sz[1]; }
      if (spec.b === true && p.bold < 0.8) { probs.push('chưa in đậm'); fx.b = true; }
      if (spec.b === false && p.bold > 0.5) { probs.push('không in đậm'); fx.b = false; }
      if (spec.i === true && p.italic < 0.8) { probs.push('chưa in nghiêng'); fx.i = true; }
      if (spec.i === false && p.italic > 0.5) { probs.push('không in nghiêng'); fx.i = false; }
      if (spec.u === true && p.underline < 0.5) { probs.push('chưa gạch chân'); fx.u = true; }
      if (probs.length) add({ level: 'para', title: label, message: label + ': ' + probs.join(', ') + '.', paras: [i], fix: { type: 'para', nodes: [i], runs: fx } });
    };

    // Quốc hiệu / tiêu đề Đảng
    if (pid === 'nd30') {
      if (iQH < 0) add({ level: 'doc', title: 'Quốc hiệu', message: 'Không tìm thấy Quốc hiệu "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM".', fix: null });
      else {
        const t = T(iQH);
        if (!['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM'].includes(t)) { const r = inText(iQH, /\S.*\S/); if (r) tIssue(r.s, r.e, 'Quốc hiệu phải là "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", in hoa.', ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM']); }
        checkEl(iQH, P.header1, 'Quốc hiệu');
      }
      if (iTN < 0) add({ level: 'doc', title: 'Tiêu ngữ', message: 'Không tìm thấy Tiêu ngữ "Độc lập - Tự do - Hạnh phúc".', fix: null });
      else {
        const t = paras[iTN].text.trim();
        if (t !== 'Độc lập - Tự do - Hạnh phúc') { const r = inText(iTN, /\S.*\S/); if (r) tIssue(r.s, r.e, 'Tiêu ngữ viết "Độc lập - Tự do - Hạnh phúc": viết hoa chữ đầu mỗi cụm, giữa các cụm là gạch nối (-) có cách chữ.', ['Độc lập - Tự do - Hạnh phúc']); }
        checkEl(iTN, P.header2, 'Tiêu ngữ');
        if (pf(iTN) && upper(T(iTN))) add({ level: 'para', title: 'Tiêu ngữ', message: 'Tiêu ngữ viết in thường (chỉ hoa chữ cái đầu mỗi cụm từ).', paras: [iTN], fix: { type: 'para', nodes: [iTN], runs: { caps: false } } });
      }
    } else {
      if (iTD < 0) add({ level: 'doc', title: 'Tiêu đề', message: 'Không tìm thấy tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM".', fix: null });
      else checkEl(iTD, P.header1, 'Tiêu đề "ĐẢNG CỘNG SẢN VIỆT NAM"');
    }

    // Số, ký hiệu
    if (iSo >= 0) {
      const p = paras[iSo];
      const m = /^(\s*)Số(\s*:?\s*)(\d*)(\s*)([-\/])/.exec(p.text);
      if (m) {
        const base = p.start + m[1].length;
        const hasColon = /:/.test(m[2]);
        if (P.so.colon && !hasColon) tIssue(base, base + 2 + m[2].length, 'Sau chữ "Số" phải có dấu hai chấm.', ['Số: ']);
        if (!P.so.colon && hasColon) tIssue(base, base + 2 + m[2].length, 'Văn bản của Đảng ghi "Số" không có dấu hai chấm (ví dụ: Số 06-CT/TU).', ['Số ']);
        if (m[3] && m[3].length === 1) { const s = base + 2 + m[2].length; tIssue(s, s + 1, 'Số văn bản nhỏ hơn 10 phải ghi thêm số 0 phía trước.', ['0' + m[3]]); }
        // (sửa) đổi cả cụm ký hiệu cho đúng kiểu: NĐ 30 "05/BC-PV01", HD 05 "05-BC/ĐU"
        const kStart = base + 2 + m[2].length + m[3].length + m[4].length;
        const kRest = /^([-\/])([^\s\-\/]+)([-\/])(\S+)/.exec(p.text.slice(kStart - p.start));
        if (pid === 'nd30' && m[3] && m[5] === '-') { if (kRest && kRest[3] === '/') tIssue(kStart, kStart + kRest[0].length, 'Văn bản hành chính ghi số, ký hiệu dạng "Số: 05/BC-PV01" (gạch chéo sau số, gạch nối trong ký hiệu).', ['/' + kRest[2] + '-' + kRest[4]]); else tIssue(kStart, kStart + 1, 'Giữa số và ký hiệu văn bản hành chính là dấu gạch chéo (/).', ['/']); }
        if (pid === 'hd05' && m[3] && m[5] === '/') { if (kRest && kRest[3] === '-') tIssue(kStart, kStart + kRest[0].length, 'Văn bản của Đảng ghi số, ký hiệu dạng "Số 05-BC/ĐU" (gạch nối sau số, gạch chéo trong ký hiệu).', ['-' + kRest[2] + '/' + kRest[4]]); else tIssue(kStart, kStart + 1, 'Văn bản của Đảng: giữa số và ký hiệu là dấu gạch nối (-), ví dụ "Số 06-CT/TU".', ['-']); }
      }
      checkEl(iSo, { sz: P.so.sz }, 'Số, ký hiệu');
    } else if (headerEnd >= 0) add({ level: 'doc', title: 'Số, ký hiệu', message: 'Không tìm thấy dòng số, ký hiệu văn bản.', fix: null });

    // Địa danh, ngày tháng năm
    if (iDate >= 0) {
      const p = paras[iDate];
      const re = /(ngày)(\s+)(\d{1,2})(\s+)(tháng)(\s+)(\d{1,2})(\s+năm\s+)(\d{4})/i;
      const m = re.exec(p.text);
      if (m) {
        let off = p.start + m.index;
        const dPos = off + m[1].length + m[2].length;
        const d = +m[3];
        if (m[3].length === 1 && d < 10) tIssue(dPos, dPos + 1, 'Ngày nhỏ hơn 10 phải ghi thêm số 0 phía trước.', ['0' + m[3]]);
        const mPos = dPos + m[3].length + m[4].length + m[5].length + m[6].length;
        const mo = +m[7];
        if (m[7].length === 1 && P.monthZero(mo)) tIssue(mPos, mPos + 1, pid === 'nd30' ? 'Tháng 1, 2 phải ghi thêm số 0 phía trước (01, 02).' : 'Tháng dưới 3 phải ghi thêm số 0 phía trước.', ['0' + m[7]]);
        if (m[7].length === 2 && m[7][0] === '0' && !P.monthZero(mo)) tIssue(mPos, mPos + 2, 'Chỉ tháng ' + (pid === 'nd30' ? '1, 2' : 'dưới 3') + ' mới thêm số 0; tháng ' + mo + ' viết "' + mo + '".', [String(mo)]);
      }
      const mm = /^(\s*)([^,]+?)(\s*)(,?)(\s*)ngày/i.exec(p.text);
      if (mm && !mm[4]) { const s = p.start + mm[1].length + mm[2].length; tIssue(s, s + mm[3].length + mm[5].length, 'Sau địa danh phải có dấu phẩy.', [', ']); }
      checkEl(iDate, P.date, 'Địa danh, ngày tháng năm');
    }

    // Tên loại, trích yếu
    if (iTL >= 0) {
      checkEl(iTL, P.tenLoai, 'Tên loại văn bản');
      if (pf(iTL) && pf(iTL).jc !== 'center') add({ level: 'para', title: 'Tên loại văn bản', message: 'Tên loại văn bản phải căn giữa.', paras: [iTL], fix: { type: 'para', nodes: [iTL], para: { jc: 'center' } } });
      if (iTY >= 0) {
        checkEl(iTY, P.trichYeu, 'Trích yếu nội dung');
        if (pf(iTY) && pf(iTY).jc !== 'center') add({ level: 'para', title: 'Trích yếu nội dung', message: 'Trích yếu phải căn giữa, ngay dưới tên loại.', paras: [iTY], fix: { type: 'para', nodes: [iTY], para: { jc: 'center' } } });
        if (pid === 'hd05') { const nx = find(t => true, iTY + 1, iTY + 3); if (nx < 0 || !/^-{5}$/.test(T(nx))) add({ level: 'doc', title: 'Trích yếu', message: 'Văn bản của Đảng: dưới trích yếu có 05 dấu gạch nối "-----".', fix: null }); }
      }
    } else if (iVV >= 0) {
      checkEl(iVV, P.vv, 'Trích yếu công văn (V/v)');
    }

    // Kính gửi
    if (iKG >= 0) { const p = paras[iKG]; const m = /^(\s*)(Kính (gửi|trình))(\s*)(:?)/i.exec(p.text); if (m && !m[5]) { const s = p.start + m[1].length; tIssue(s, s + m[2].length + m[4].length, 'Sau "' + m[2] + '" phải có dấu hai chấm.', [m[2] + ': ']); } }

    // ---- 3. Nội dung ----
    const startBody = Math.max(iTY, iTL, iKG >= 0 ? find(t => !/^[-–•+]/.test(t), iKG + 1) - 1 : -1, iVV, headerEnd) + 1;
    let endBody = [iSign, iNN].filter(x => x > startBody);
    endBody = endBody.length ? Math.min(...endBody) : paras.length;
    // các dòng căn cứ
    const canCu = [];
    for (let i = startBody; i < endBody; i++) { const t = T(i); if (/^[-–]?\s*(Căn cứ|Xét|Theo đề nghị)(\s|$)/.test(t)) canCu.push(i); else if (canCu.length && t) break; }
    canCu.forEach((i, k) => {
      const p = paras[i]; const tt = p.text.replace(/\s+$/, ''); const last = k === canCu.length - 1;
      const endCh = tt.slice(-1); const want = last ? '.' : ';';
      if (endCh !== want) { const pos = p.start + tt.length; if (/[.;,]/.test(endCh)) tIssue(pos - 1, pos, (last ? 'Căn cứ cuối cùng kết thúc bằng dấu chấm.' : 'Mỗi căn cứ kết thúc bằng dấu chấm phẩy.'), [want]); else tIssue(pos - 1, pos, last ? 'Căn cứ cuối cùng kết thúc bằng dấu chấm.' : 'Mỗi căn cứ kết thúc bằng dấu chấm phẩy.', [tt.slice(-1) + want]); }
    });
    if (hasFmt && pid === 'nd30' && canCu.length) { const bad = canCu.filter(i => paras[i].italic < 0.8); if (bad.length) add({ level: 'para', title: 'Căn cứ ban hành', message: bad.length + ' dòng căn cứ chưa in nghiêng (NĐ 30: căn cứ in thường, kiểu chữ nghiêng).', paras: bad, fix: { type: 'para', nodes: bad, runs: { i: true } } }); }

    if (hasFmt) {
      const body = [];
      for (let i = startBody; i < endBody; i++) { const p = paras[i]; if (!T(i) || p.inTable || /^-{3,}$/.test(T(i))) continue; body.push(i); }
      const normal = body.filter(i => { const p = paras[i]; return p.text.trim().length > 90 && p.jc !== 'center' && p.bold < 0.6 && !p.numbered && !canCu.includes(i); });
      const group = (list, title, msg, fix) => { if (list.length) add({ level: 'para', title, message: msg(list.length), paras: list, fix: fix ? Object.assign({ type: 'para', nodes: list }, fix) : null }); };
      // cỡ chữ
      const szBad = body.filter(i => paras[i].sizes.some(s => !inR(s, P.body)));
      const szList = [...new Set(szBad.flatMap(i => paras[i].sizes.filter(s => !inR(s, P.body))))];
      group(szBad, 'Cỡ chữ nội dung', n => n + ' đoạn nội dung có cỡ chữ ' + szList.join(', ') + ' (quy định ' + fmtR(P.body) + ').', { runs: { sz: P.bodyFix } });
      // phông
      const allP = paras.map((p, i) => i).filter(i => T(i));
      const fontBad = allP.filter(i => paras[i].fonts.some(f => !/times new roman/i.test(f)));
      const fl = [...new Set(fontBad.flatMap(i => paras[i].fonts.filter(f => !/times new roman/i.test(f))))];
      group(fontBad, 'Phông chữ', n => n + ' đoạn dùng phông ' + fl.join(', ') + '; quy định phông Times New Roman.', { runs: { font: 'Times New Roman' } });
      const colorBad = allP.filter(i => paras[i].colors.length);
      group(colorBad, 'Màu chữ', n => n + ' đoạn có chữ màu (' + [...new Set(colorBad.flatMap(i => paras[i].colors))].slice(0, 3).join(', ') + '); quy định chữ màu đen.', { runs: { color: '000000' } });
      // căn đều hai lề
      group(normal.filter(i => paras[i].jc !== 'both' && paras[i].jc !== 'distribute'), 'Căn lề', n => n + ' đoạn nội dung chưa căn đều hai lề (Justify).', { para: { jc: 'both' } });
      // thụt đầu dòng
      const indBad = normal.filter(i => { const mm = paras[i].first * 0.3528; return !P.indent.some(r => inR(mm, r)); });
      group(indBad, 'Thụt đầu dòng', n => n + ' đoạn có thụt đầu dòng không đúng (quy định ' + (pid === 'nd30' ? '1 cm hoặc 1,27 cm' : 'khoảng 10 mm') + ').', { para: { firstLine: P.indentFix } });
      // khoảng cách đoạn
      group(normal.filter(i => Math.max(paras[i].after, paras[i].before) < P.paraMin - 0.1), 'Khoảng cách đoạn', n => n + ' đoạn có khoảng cách giữa các đoạn dưới 6 pt.', { para: { after: 120 } });
      // giãn dòng
      const lineBad = normal.filter(i => {
        const p = paras[i];
        if (P.line.mode === 'exact') return !(p.lineRule === 'exact' && inR(p.line / 20, [P.line.exactMin, P.line.exactMax]));
        if (p.lineRule === 'auto') return !inR(p.line / 240, [P.line.min, P.line.max], 0.01);
        return !inR(p.line / 20, [P.line.exactMin, P.line.exactMax]);
      });
      group(lineBad, 'Giãn dòng', n => n + ' đoạn có khoảng cách dòng không đúng (' + (P.line.mode === 'exact' ? 'quy định 18–22 pt, kiểu Exactly' : 'quy định tối thiểu dòng đơn, tối đa 1,5 dòng') + ').', { para: P.lineFix });
    }

    // ---- 4. Người ký ----
    if (iSign >= 0) {
      const p = paras[iSign]; const m = signRe.exec(T(iSign));
      const pre = m[1];
      const okPre = P.sign.prefixes.includes(pre);
      if (!okPre) {
        const want = P.sign.map[pre] || P.sign.map[pre.replace('.', '')];
        const r = inText(iSign, new RegExp('^\\s*' + pre.replace(/[.\/]/g, '\\$&')));
        if (r && want) tIssue(r.s + (r.m[0].length - pre.length), r.e, pid === 'nd30' ? 'Văn bản hành chính viết tắt quyền hạn ký là "' + want + '" (TM., KT., TL., TUQ., Q.).' : 'Văn bản của Đảng ghi quyền hạn ký là "' + want + '".', [want]);
      }
      if (hasFmt) {
        checkEl(iSign, { sz: P.sign.sz, b: true }, 'Quyền hạn ký');
        // họ tên người ký: dòng chữ thường cuối khối ký
        const sameBlock = paras[iSign].table ? paras.map((x, i) => i).filter(i => paras[i].table === paras[iSign].table && i > iSign) : paras.map((x, i) => i).filter(i => i > iSign && i < iSign + 12);
        const nameI = sameBlock.filter(i => T(i) && !upper(T(i)) && /^\p{Lu}/u.test(T(i)) && T(i).split(' ').length <= 6 && !/^(Nơi nhận|-)/.test(T(i))).pop();
        if (nameI != null) {
          const nm = T(nameI);
          const hv = /^(GS\.?\s*TS|PGS\.?\s*TS|GS|PGS|TS|ThS|KS|BS|CN|Thạc sĩ|Tiến sĩ|Giáo sư|Phó giáo sư)\.?\s+/i.exec(nm);
          if (hv) { const p2 = paras[nameI]; const i0 = p2.text.search(/\S/); const mm2 = /^(GS\.?\s*TS|PGS\.?\s*TS|GS|PGS|TS|ThS|KS|BS|CN|Thạc sĩ|Tiến sĩ|Giáo sư|Phó giáo sư)\.?\s+/i.exec(p2.text.slice(i0)); if (mm2) tIssue(p2.start + i0, p2.start + i0 + mm2[0].length, 'Không ghi học hàm, học vị trước họ tên người ký.', ['']); }
          checkEl(nameI, { sz: P.sign.sz, b: true }, 'Họ tên người ký');
        }
      }
    }

    // ---- 5. Nơi nhận ----
    if (iNN >= 0) {
      const p = paras[iNN]; const m = /^(\s*Nơi nhận)(\s*)(:?)/i.exec(p.text);
      if (m && !m[3]) { const s = p.start + m[1].length - m[1].trim().length; tIssue(s, s + m[1].trim().length + m[2].length, 'Sau "Nơi nhận" phải có dấu hai chấm.', ['Nơi nhận:']); }
      checkEl(iNN, P.noiNhan, '"Nơi nhận"');
      // danh sách
      const tbl = hasFmt ? paras[iNN].table : null;
      const list = [];
      for (let i = iNN + 1; i < paras.length && list.length < 30; i++) {
        if (tbl && paras[i].table !== tbl) break;
        const t = T(i); if (!t) { if (!tbl && list.length) break; continue; }
        if (!/^[-–+•]/.test(t) && !/^Lưu\b/i.test(t)) { if (!tbl) break; continue; }
        list.push(i);
      }
      list.forEach((i, k) => {
        const pp = paras[i]; const tt = pp.text.replace(/\s+$/, ''); const last = k === list.length - 1;
        const want = last ? '.' : ';'; const endCh = tt.slice(-1);
        if (endCh !== want && !(last && /Lưu/i.test(tt) && endCh === '.')) {
          const pos = pp.start + tt.length;
          tIssue(pos - 1, pos, last ? 'Dòng cuối phần nơi nhận (Lưu...) kết thúc bằng dấu chấm.' : 'Mỗi nơi nhận kết thúc bằng dấu chấm phẩy.', [/[.;,:]/.test(endCh) ? want : endCh + want]);
        }
        if (/^Lưu\b/i.test(T(i).replace(/^[-–+•]\s*/, '')) && pid === 'nd30') {
          const r = inText(i, /Lưu(\s*)(:?)(\s*)/i);
          if (r && !r.m[2]) tIssue(r.s, r.e, 'Dòng lưu ghi "Lưu: VT, ..." (có dấu hai chấm sau "Lưu").', ['Lưu: ']);
          else if (r && !/VT/.test(T(i))) tIssue(r.s, r.e, 'Dòng lưu ghi "Lưu: VT, ..." (văn thư cơ quan và đơn vị soạn thảo).', ['Lưu: VT, ']);
        }
      });
      if (hasFmt && list.length) {
        const bad = list.filter(i => !inR(paras[i].sz, P.noiNhan.list));
        if (bad.length) add({ level: 'para', title: 'Danh sách nơi nhận', message: 'Tên nơi nhận cỡ ' + [...new Set(bad.map(i => paras[i].sz))].join(', ') + ' (quy định cỡ ' + fmtR(P.noiNhan.list) + ').', paras: bad, fix: { type: 'para', nodes: bad, runs: { sz: P.noiNhan.list[0] } } });
      }
    } else if (iSign >= 0 || paras.length > 10) add({ level: 'doc', title: 'Nơi nhận', message: 'Không tìm thấy phần "Nơi nhận:".', fix: null });

    // gắn ref đoạn
    for (const it of items) if (it.fix && it.fix.nodes) it.fix.nodes = it.fix.nodes.map(i => (fa && fa.paras[i] ? fa.paras[i].node : null)).filter(Boolean);
    return { profile: P, items, textIssues, found: { iQH, iTD, iTN, iSo, iDate, iTL, iTY, iKG, iNN, iSign } };
  }

  function plainParas(text) {
    const out = []; let pos = 0;
    text.split('\n').forEach((line, idx) => { out.push({ idx, start: pos, end: pos + line.length, text: line }); pos += line.length + 1; });
    return out;
  }
  root.VNFormat = { check, plainParas, detectProfile, PROFILES };
})(typeof window !== 'undefined' ? window : globalThis);

