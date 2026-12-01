/* Kiểm tra viết hoa theo Phụ lục II Nghị định 30/2020/NĐ-CP (áp dụng cả cho văn bản Đảng)
   và một số lỗi dùng từ cần xét chữ đứng sau. Trả về danh sách lỗi cùng dạng với VNSpell.checkText.
   Cần VNSpell (để so khớp không phụ thuộc kiểu đặt dấu hòa/hoà). */
(function (root) {
  'use strict';
  const SRC = ' (quy tắc viết hoa, Phụ lục II NĐ 30/2020)';
  const L = '\\p{L}\\p{M}\\p{N}';
  const B0 = '(?<![' + L + '])', B1 = '(?![' + L + '])';
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

  // Đổi một đoạn chữ về dạng so khớp: chữ thường + dấu thanh kiểu cũ (độ dài giữ nguyên từng chữ)
  function fold(text) {
    return text.toLowerCase().replace(/[\p{L}\p{M}]+/gu, w => {
      try { const d = VNSpell.decompose(w); if (!d.ok || !d.tone) return w; const r = VNSpell.render(d.base, d.tone, 'old'); return r.length === w.length ? r : w; } catch (e) { return w; }
    });
  }
  const foldPhrase = s => fold(s.normalize('NFC'));

  // 1) Tên riêng, tên cơ quan, tổ chức, tên văn bản luật: viết đúng như sau
  const NAMES = [
    'Đảng Cộng sản Việt Nam', 'Ban Chấp hành Trung ương', 'Bộ Chính trị', 'Ban Bí thư', 'Ủy ban Kiểm tra Trung ương', 'Văn phòng Trung ương Đảng',
    'Ban Tổ chức Trung ương', 'Ban Tuyên giáo và Dân vận Trung ương', 'Đảng ủy Công an Trung ương', 'Quốc hội', 'Chính phủ', 'Thủ tướng Chính phủ',
    'Chủ tịch nước', 'Bộ Công an', 'Bộ Quốc phòng', 'Mặt trận Tổ quốc Việt Nam', 'Đoàn Thanh niên Cộng sản Hồ Chí Minh', 'Hội Liên hiệp Phụ nữ Việt Nam',
    'Tổng Liên đoàn Lao động Việt Nam', 'Công an nhân dân', 'Quân đội nhân dân', 'Công an thành phố Huế', 'Ủy ban nhân dân thành phố Huế',
    'Hội đồng nhân dân thành phố Huế', 'Thành ủy Huế', 'Tòa án nhân dân tối cao', 'Viện kiểm sát nhân dân tối cao',
    'Nhà nước Cộng hòa xã hội chủ nghĩa Việt Nam', 'Cộng hòa xã hội chủ nghĩa Việt Nam', 'Bộ luật Hình sự', 'Bộ luật Tố tụng hình sự',
    'Luật Công an nhân dân', 'Luật Cư trú', 'Luật Căn cước', 'Luật Xử lý vi phạm hành chính', 'Luật Phòng, chống ma túy',
    'Chủ tịch Hồ Chí Minh', 'Bác Hồ', 'Sáu điều Bác Hồ dạy Công an nhân dân', 'Tết Nguyên đán',
    'Việt Nam', 'Hà Nội', 'Huế', 'Thừa Thiên Huế', 'Kim Trà', 'Thuận Hóa', 'Phú Xuân', 'Hương Thủy', 'Hương Trà', 'Phong Điền', 'Quảng Điền', 'Phú Vang', 'Phú Lộc', 'A Lưới'
  ];
  const NAME_F = NAMES.map(n => ({ n, f: foldPhrase(n) })).sort((a, b) => b.f.length - a.f.length);

  // 3) Chức vụ đứng trước tên cơ quan: viết hoa chữ cái đầu của chức vụ
  const TITLES = { 'bộ trưởng': 'Bộ trưởng', 'thứ trưởng': 'Thứ trưởng', 'giám đốc': 'Giám đốc', 'phó giám đốc': 'Phó Giám đốc', 'trưởng phòng': 'Trưởng phòng', 'phó trưởng phòng': 'Phó Trưởng phòng', 'chủ tịch': 'Chủ tịch', 'phó chủ tịch': 'Phó Chủ tịch', 'bí thư': 'Bí thư', 'phó bí thư': 'Phó Bí thư', 'tổng bí thư': 'Tổng Bí thư', 'thủ trưởng': 'Thủ trưởng', 'đội trưởng': 'Đội trưởng', 'phó đội trưởng': 'Phó Đội trưởng', 'chánh văn phòng': 'Chánh Văn phòng', 'phó chánh văn phòng': 'Phó Chánh Văn phòng', 'chánh án': 'Chánh án', 'viện trưởng': 'Viện trưởng', 'trưởng ban': 'Trưởng ban', 'phó trưởng ban': 'Phó Trưởng ban', 'thủ tướng': 'Thủ tướng', 'phó thủ tướng': 'Phó Thủ tướng', 'trưởng công an': 'Trưởng Công an', 'phó trưởng công an': 'Phó Trưởng Công an' };
  const ORG_NEXT = '(?:Bộ|Công an|Phòng|Ủy ban|Uỷ ban|Đảng ủy|Đảng uỷ|Hội đồng|Ban|Sở|Văn phòng|Đội|Tòa án|Toà án|Viện|Thành ủy|Thành uỷ|Tỉnh ủy|Tỉnh uỷ|Chi bộ|Đoàn|Hội|Trung tâm|Mặt trận|Quốc hội|Chính phủ|nước)' + B1;
  // 4) Tên loại văn bản đi kèm số, ký hiệu
  const DOC = 'nghị quyết|nghị định|thông tư|quyết định|chỉ thị|kế hoạch|công văn|hướng dẫn|quy định|kết luận|thông báo|báo cáo|chương trình|đề án|thông tri|quy chế|tờ trình|pháp lệnh|công điện|luật';

  function check(text, opts) {
    opts = opts || {};
    const t = text.normalize('NFC');
    const F = fold(t);
    const out = [];
    const ignore = opts.ignore || new Set();
    const push = (s, e, msg, rep, kind) => {
      const tx = t.slice(s, e);
      if (tx === rep || ignore.has(tx.toLowerCase())) return;
      out.push({ start: s, end: e, text: tx, kind: kind || 'Viết hoa', message: msg, suggestions: [rep] });
    };
    const lineAt = i => { const a = t.lastIndexOf('\n', i - 1) + 1, b = t.indexOf('\n', i); return t.slice(a, b < 0 ? t.length : b); };
    const allCaps = s => s === s.toUpperCase();
    // dòng viết in hoa toàn bộ (tiêu đề, tên cơ quan ở đầu văn bản) thì bỏ qua
    const capsLine = i => { const ln = lineAt(i); return /\p{Lu}/u.test(ln) && allCaps(ln); };

    // 1) tên riêng (so khớp trên bản đã "gập")
    const taken = [];
    for (const { n, f } of NAME_F) {
      const re = new RegExp(B0 + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+') + B1, 'gu');
      let m;
      while ((m = re.exec(F))) {
        const s = m.index, e = s + m[0].length;
        if (taken.some(([a, b]) => s < b && a < e)) continue;
        taken.push([s, e]);
        const orig = t.slice(s, e);
        if (allCaps(orig) || capsLine(s)) continue;
        // giữ nguyên kiểu đặt dấu của người viết, chỉ sửa chữ hoa/thường theo tên chuẩn
        const want = n.split(' '), got = orig.split(/\s+/);
        if (want.length !== got.length) continue;
        const rep = got.map((w, k) => want[k][0] === want[k][0].toUpperCase() && want[k][0] !== want[k][0].toLowerCase() ? cap1(w.toLowerCase()) : w.toLowerCase()).join(' ');
        // chỉ báo khi khác về chữ hoa/thường; cho phép viết hoa chữ đầu câu
        if (orig === rep) continue;
        const atStart = /(^|[.!?…:]\s*|\n\s*[-–•+*]?\s*)$/.test(t.slice(Math.max(0, s - 6), s));
        if (atStart && orig.slice(1) === rep.slice(1)) continue;
        push(s, e, 'Viết đúng tên riêng, tên cơ quan, tổ chức: "' + n + '"' + SRC + '.', rep);
      }
    }
    const free = (s, e) => !taken.some(([a, b]) => s < b && a < e) && !out.some(x => s < x.end && x.start < e);
    let m;

    // 2) Danh từ chung chỉ đơn vị hành chính viết thường giữa câu: "Công an phường Kim Trà", "thành phố Huế"
    const reAdm = new RegExp('(?<=[\\p{Ll}\\p{N},;)%]\\s)(Phường|Xã|Thị trấn|Quận|Huyện|Thị xã|Tỉnh|Thành phố)(?=\\s\\p{Lu})', 'gu');
    while ((m = reAdm.exec(t))) {
      const s = m.index, e = s + m[0].length;
      if (/^\s*Hồ Chí Minh/.test(t.slice(e)) || capsLine(s) || !free(s, e)) continue;
      push(s, e, 'Danh từ chung chỉ đơn vị hành chính đứng trước tên riêng viết thường (ví dụ: Công an phường Kim Trà, thành phố Huế)' + SRC + '.', m[0].toLowerCase());
    }

    // 3) chức vụ + tên cơ quan
    const titles = Object.keys(TITLES).sort((a, b) => b.length - a.length);
    const reTit = new RegExp(B0 + '(' + titles.map(x => x.replace(/ /g, '\\s+')).join('|') + ')\\s+', 'giu');
    const reOrg = new RegExp('^' + ORG_NEXT, 'u');
    while ((m = reTit.exec(t))) {
      const s = m.index, e = s + m[1].length;
      if (!reOrg.test(t.slice(m.index + m[0].length))) continue; // chỉ khi đi kèm tên cơ quan viết hoa
      if (/(các|những|mọi)\s+$/i.test(t.slice(Math.max(0, s - 8), s))) continue; // nói chung chung
      if (capsLine(s) || !free(s, e)) continue;
      const key = m[1].toLowerCase().replace(/\s+/g, ' ');
      const want = TITLES[key]; if (!want) continue;
      const got = m[1].split(/\s+/), wantW = want.split(' ');
      const rep = got.map((w, k) => wantW[k] && wantW[k][0] !== wantW[k][0].toLowerCase() ? cap1(w.toLowerCase()) : w.toLowerCase()).join(' ');
      if (m[1] === rep) continue;
      const atStart = /(^|[.!?…:]\s*|\n\s*[-–•+*]?\s*)$/.test(t.slice(Math.max(0, s - 6), s));
      if (atStart && m[1].slice(1) === rep.slice(1)) continue;
      push(s, e, 'Chức vụ đi kèm tên cơ quan viết hoa chữ cái đầu của chức vụ (ví dụ: Giám đốc Công an thành phố, Phó Trưởng phòng)' + SRC + '.', rep);
    }

    // 4) tên loại văn bản đi kèm số, ký hiệu: "Nghị quyết số 57-NQ/TW", "Kế hoạch số 103-KH/ĐUCA"
    const reDoc = new RegExp(B0 + '(' + DOC + ')(?=\\s+(?:số\\s+[\\d.…]|\\d+\\s*[-\\/]))', 'gu');
    while ((m = reDoc.exec(t))) {
      const s = m.index, e = s + m[1].length;
      if (!free(s, e)) continue;
      push(s, e, 'Tên loại văn bản đi kèm số, ký hiệu viết hoa chữ cái đầu (ví dụ: Nghị quyết số 57-NQ/TW)' + SRC + '.', cap1(m[1]));
    }
    // "luật Cư trú", "bộ luật Hình sự"
    const reLaw = new RegExp(B0 + '(bộ luật|luật)(?=\\s+\\p{Lu})', 'gu');
    while ((m = reLaw.exec(t))) {
      const s = m.index, e = s + m[1].length;
      if (m[1] === 'luật' && /(pháp|điều|dự|bộ|luật)\s+$/i.test(t.slice(Math.max(0, s - 7), s))) continue;
      if (!free(s, e)) continue;
      push(s, e, 'Tên luật, bộ luật viết hoa chữ cái đầu (ví dụ: Luật Cư trú, Bộ luật Hình sự)' + SRC + '.', cap1(m[1]));
    }

    // 5) "Đảng" (Đảng Cộng sản Việt Nam) và "Nhà nước" đi cùng "Đảng"
    const reDang = new RegExp(B0 + 'đảng' + B1 + '(?!\\s+(?:viên|bộ|ủy|uỷ|phí|tịch|vụ|kỳ|kì|phái|đoàn|tính|cương|sâm|trưởng)' + B1 + ')', 'gu');
    while ((m = reDang.exec(t))) {
      const s = m.index, e = s + 4;
      if (/(các|những|mọi|hai|nhiều|đa|công tác|cơ sở)\s+$/i.test(t.slice(Math.max(0, s - 10), s)) || !free(s, e)) continue;
      push(s, e, 'Khi chỉ Đảng Cộng sản Việt Nam, viết hoa "Đảng" (ví dụ: sự lãnh đạo của Đảng, Đảng ta)' + SRC + '.', 'Đảng');
    }
    const reNN = new RegExp('(?<=Đảng(?:\\s+và|,)\\s+)nhà\\s+nước' + B1, 'gu');
    while ((m = reNN.exec(t))) { const s = m.index, e = s + m[0].length; if (free(s, e)) push(s, e, 'Khi chỉ Nhà nước Việt Nam, viết hoa "Nhà nước" (ví dụ: Đảng và Nhà nước)' + SRC + '.', 'Nhà nước'); }
    // "Trung ương" đi sau hội nghị, nghị quyết, ban chấp hành…
    const reTW = new RegExp('(?<=(?:[Hh]ội nghị|[Nn]ghị quyết|[Bb]an [Cc]hấp hành|[Ủủ]y viên|[Uu]ỷ viên|[Kk]ết luận|[Cc]hỉ thị|[Vv]ăn phòng|[Đđ]ảng ủy [Cc]ông an|[Đđ]ảng uỷ [Cc]ông an)\\s+)trung\\s+ương' + B1, 'gu');
    while ((m = reTW.exec(t))) { const s = m.index, e = s + m[0].length; if (free(s, e) && !capsLine(s)) push(s, e, '"Trung ương" chỉ cơ quan Trung ương Đảng viết hoa (ví dụ: Hội nghị Trung ương, Ban Chấp hành Trung ương)' + SRC + '.', 'Trung ương'); }

    // 6) Danh từ chung bị viết hoa giữa câu
    const reOver = new RegExp('(?<=[\\p{Ll}\\p{N}%,]\\s)(Cán bộ|Chiến sĩ|Chiến sỹ|Đảng viên|Công chức|Viên chức|Người lao động)(?=[\\s,;.])', 'gu');
    while ((m = reOver.exec(t))) { const s = m.index, e = s + m[0].length; if (!capsLine(s) && free(s, e)) push(s, e, 'Danh từ chung giữa câu viết thường' + SRC + '.', m[0].toLowerCase()); }

    // 7) "cũng cố" (khi không phải "cũng cố gắng") → "củng cố"
    const reCC = new RegExp(B0 + '([Cc])ũng\\s+cố' + B1 + '(?!\\s+(?:gắng|ý|tình))', 'gu');
    while ((m = reCC.exec(t))) { const s = m.index, e = s + m[0].length; if (free(s, e)) push(s, e, 'Cách viết đúng là "củng cố" (làm cho vững chắc thêm).', m[1] + 'ủng cố', 'Từ dễ nhầm'); }

    return out.sort((a, b) => a.start - b.start);
  }

  root.VNCapital = { check, fold };
})(typeof window !== 'undefined' ? window : globalThis);
