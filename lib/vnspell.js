/* Bộ máy kiểm tra chính tả tiếng Việt – chạy ngoại tuyến, không cần từ điển lớn.
   Dựa trên luật cấu tạo âm tiết: phụ âm đầu + vần + thanh điệu. */
(function (root) {
  'use strict';
  const VMAP = {
    a: 'aáàảãạ', 'ă': 'ăắằẳẵặ', 'â': 'âấầẩẫậ', e: 'eéèẻẽẹ', 'ê': 'êếềểễệ',
    i: 'iíìỉĩị', o: 'oóòỏõọ', 'ô': 'ôốồổỗộ', 'ơ': 'ơớờởỡợ', u: 'uúùủũụ',
    'ư': 'ưứừửữự', y: 'yýỳỷỹỵ'
  };
  const TONE_NAMES = ['ngang', 'sắc', 'huyền', 'hỏi', 'ngã', 'nặng'];
  const CH = {};
  for (const b in VMAP) for (let t = 0; t < 6; t++) CH[VMAP[b][t]] = { b, t };
  const VOWELS = new Set(Object.keys(VMAP));
  const CONS = new Set('bcdđghklmnpqrstvx'.split(''));
  const ONSETS = ['ngh', 'ng', 'nh', 'ch', 'gh', 'gi', 'kh', 'ph', 'qu', 'th', 'tr',
    'b', 'c', 'd', 'đ', 'g', 'h', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'x'];

  const RHYMES = new Set((
    'a e ê i o ô ơ u ư y ' +
    'ai ao au ay âu ây eo êu ia iu oa oe oi ôi ơi ua uê ui uy ưa ưi ưu uơ ' +
    'oai oao oay oeo uây uôi ươi ươu uya uyu iêu yêu ' +
    'ac ach am an ang anh ap at ăc ăm ăn ăng ăp ăt âc âm ân âng âp ât ' +
    'ec em en eng ep et êch êm ên ênh êp êt ich im in inh ip it ' +
    'oc om on ong op ot ooc oong ôc ôm ôn ông ôp ôt ơm ơn ơp ơt ' +
    'uc um un ung up ut ưc ưm ưng ưt ' +
    'iêc iêm iên iêng iêp iêt yêm yên yêng yêt ' +
    'uôc uôm uôn uông uôt ươc ươm ươn ương ươp ươt ' +
    'oac oach oam oan oang oanh oap oat oăc oăm oăn oăng oăt oen oet ' +
    'uân uâng uât uêch uênh uych uynh uyp uyt uyên uyêt ' +
    'yt ynh ych yp yu'
  ).split(/\s+/));
  const QU_ONLY = new Set('yt ynh ych yp yu'.split(' '));
  const YE_GROUP = new Set('yêm yên yêng yêt yêu'.split(' '));
  const STOP = /(c|ch|p|t)$/;
  const FRONT = /^[ieêy]/;           // nguyên âm hàng trước (dùng cho k/gh/ngh)
  const FRONT_NO_Y = /^[ieê]/;

  /* Tách từ thành chuỗi không dấu thanh + thanh điệu */
  function decompose(word) {
    const w = word.normalize('NFC').toLowerCase().replace(/ð/g, 'đ');
    let base = '', tone = 0, tonePos = -1, toneCount = 0, ok = true;
    for (let i = 0; i < w.length; i++) {
      const c = w[i];
      if (CH[c]) {
        base += CH[c].b;
        if (CH[c].t) { toneCount++; tone = CH[c].t; tonePos = i; }
      } else if (CONS.has(c)) base += c;
      else ok = false;
    }
    return { base, tone, tonePos, toneCount, ok };
  }

  function clusterOf(base, start) {
    const idx = [];
    let i = start;
    while (i < base.length && VOWELS.has(base[i])) idx.push(i++);
    return { idx, hasCoda: i < base.length };
  }

  /* Vị trí đặt dấu thanh hợp lệ: trả về [kiểu cũ, kiểu mới] (có thể trùng) */
  function tonePositions(base, idx, hasCoda) {
    const v = idx.map(i => base[i]);
    const s = v.join('');
    const k = s.indexOf('ươ');
    if (k >= 0) return [idx[k + 1]];
    const d = v.findIndex(c => 'ăâêôơư'.includes(c));
    if (d >= 0) {
      // nếu có 2 nguyên âm có mũ/móc (ví dụ ưu) – lấy cái đầu
      return [idx[d]];
    }
    if (hasCoda) return [idx[idx.length - 1]];
    if (v.length === 1) return [idx[0]];
    if (v.length === 2) return ['oa', 'oe', 'uy'].includes(s) ? [idx[0], idx[1]] : [idx[0]];
    return [idx[1]];
  }

  /* Phân tích một âm tiết (không dấu thanh) với thanh điệu cho trước */
  function analyze(base, tone) {
    if (!base || ![...base].some(c => VOWELS.has(c))) return { valid: false, errors: [{ code: 'novowel' }] };
    const options = [];
    let onset = '';
    if (!VOWELS.has(base[0])) {
      onset = ONSETS.find(o => base.startsWith(o));
      if (!onset) return { valid: false, errors: [{ code: 'onset' }] };
    }
    const rem = base.slice(onset.length);
    if (onset === 'gi') {
      if (rem && VOWELS.has(rem[0])) options.push({ onset: 'gi', rhyme: rem, vstart: 2 });
      options.push({ onset: 'gi', rhyme: 'i' + rem, vstart: 1 });
    } else if (base[0] === 'q' && onset !== 'qu') {
      return { valid: false, errors: [{ code: 'q' }] };
    } else options.push({ onset, rhyme: rem, vstart: onset.length });

    let best = null;
    for (const op of options) {
      const errors = [];
      const r = op.rhyme, o = op.onset;
      if (!RHYMES.has(r)) errors.push({ code: 'rhyme' });
      else {
        if (QU_ONLY.has(r) && o !== 'qu') errors.push({ code: 'rhyme' });
        if (YE_GROUP.has(r) && o !== '' && o !== 'qu') errors.push({ code: 'ye' });
        if (r.startsWith('iê') && (o === '' || o === 'qu')) errors.push({ code: 'ie' });
        if (o === 'qu' && /^[ou]/.test(r)) errors.push({ code: 'qu' });
        if (o === 'c' && FRONT.test(r)) errors.push({ code: 'c-k' });
        if (o === 'k' && !FRONT.test(r)) errors.push({ code: 'k-c' });
        if (o === 'g' && FRONT_NO_Y.test(r)) errors.push({ code: 'g-gh' });
        if (o === 'gh' && !FRONT_NO_Y.test(r)) errors.push({ code: 'gh-g' });
        if (o === 'ng' && FRONT_NO_Y.test(r)) errors.push({ code: 'ng-ngh' });
        if (o === 'ngh' && !FRONT_NO_Y.test(r)) errors.push({ code: 'ngh-ng' });
        if (STOP.test(r) && tone !== 0 && tone !== 1 && tone !== 5) errors.push({ code: 'stoptone' });
        if (STOP.test(r) && tone === 0) errors.push({ code: 'stoptone' });
      }
      const cl = clusterOf(base, op.vstart);
      const res = { valid: errors.length === 0, errors, onset: o, rhyme: r, idx: cl.idx, hasCoda: cl.hasCoda };
      if (cl.idx.length) res.positions = tonePositions(base, cl.idx, cl.hasCoda);
      if (res.valid) return res;
      if (!best || errors.length < best.errors.length) best = res;
    }
    return best;
  }

  /* Ghép lại chữ có dấu */
  function render(base, tone, style) {
    if (!tone) return base;
    const a = analyze(base, tone);
    let pos;
    if (a && a.positions) pos = style === 'new' ? a.positions[a.positions.length - 1] : a.positions[0];
    else {
      const vi = [...base].map((c, i) => VOWELS.has(c) ? i : -1).filter(i => i >= 0);
      if (!vi.length) return base;
      pos = vi[0];
    }
    return base.slice(0, pos) + VMAP[base[pos]][tone] + base.slice(pos + 1);
  }

  /* ---------- Giải mã Telex / VNI chưa được bộ gõ chuyển ---------- */
  function applyMods(s, hat, horn, breve, dd) {
    if (dd) s = s.replace(/^d/, 'đ');
    if (horn) {
      if (/uo/.test(s)) s = s.replace('uo', 'ươ');
      else if (/[ou]/.test(s)) s = s.replace(/[ou](?=[^ou]*$)/, c => c === 'o' ? 'ơ' : 'ư');
      else if (/a/.test(s)) s = s.replace('a', 'ă');
    }
    if (breve) s = s.replace('a', 'ă');
    if (hat) {
      const m = s.match(/[aeo](?=[^aeo]*$)/);
      if (m) s = s.slice(0, m.index) + { a: 'â', e: 'ê', o: 'ô' }[m[0]] + s.slice(m.index + 1);
    }
    return s;
  }
  function decodeTelex(word) {
    let w = '', pre = 0;
    for (const c of word.normalize('NFC').toLowerCase()) {
      if (CH[c]) { w += CH[c].b; if (CH[c].t) pre = CH[c].t; } else w += c;
    }
    if (!/^[a-zăâêôơưđ]+$/.test(w)) return null;
    const fv = w.search(/[aeiouyăâêôơư]/);
    if (fv < 0) return null;
    let tone = pre;
    let head = w.slice(0, fv + 1), tail = '';
    for (const c of w.slice(fv + 1)) {
      const t = { s: 1, f: 2, r: 3, x: 4, j: 5, z: 0 }[c];
      if (t !== undefined) tone = t; else tail += c;
    }
    w = head + tail;
    let horn = false;
    if (w.includes('w')) { horn = true; w = w.replace(/w/g, ''); }
    let dd = false;
    if (w.startsWith('dd')) { dd = true; w = w.slice(1); }
    let s = w.replace(/aa/, 'â').replace(/ee/, 'ê').replace(/oo(?!ng|c)/, 'ô');
    s = applyMods(s, false, horn, false, dd);
    if (s === word.toLowerCase()) return null;
    return { base: s, tone };
  }
  function decodeVNI(word) {
    let w = word.toLowerCase();
    if (!/^[a-z0-9]+$/.test(w) || !/[a-z]/.test(w) || !/[1-9]/.test(w)) return null;
    let tone = 0, hat = false, horn = false, breve = false, dd = false;
    let s = '';
    for (const c of w) {
      if (c >= '1' && c <= '5') tone = +c === 1 ? 1 : +c === 2 ? 2 : +c === 3 ? 3 : +c === 4 ? 4 : 5;
      else if (c === '6') hat = true;
      else if (c === '7') horn = true;
      else if (c === '8') breve = true;
      else if (c === '9') dd = true;
      else if (c === '0') continue;
      else s += c;
    }
    s = applyMods(s, hat, horn, breve, dd);
    return { base: s, tone };
  }

  /* ---------- Sinh gợi ý sửa ---------- */
  const COMMON = new Set((
    'của và là có không người một những được trong cho đã với các này để đến khi thì ra năm làm về nhiều như cũng vào nhà sẽ đi lại theo phải nhưng việc từ ở nên còn rất thể bị nước mình đó họ sau tôi bạn anh em chị ông bà con cái gì nào ai sao đâu thế vì nếu mà hay hoặc rồi đang vẫn chỉ mới cùng trên dưới giữa ngoài trước bên tại bằng qua lên xuống thêm hơn nhất lớn nhỏ cao thấp dài ngắn cũ tốt xấu đẹp vui buồn yêu thương ghét muốn biết nghĩ nói nghe nhìn thấy đọc viết học hỏi trả lời hiểu nhớ quên chơi ăn uống ngủ dậy chạy đứng ngồi nằm mở đóng mua bán nhận gửi lấy đưa mang đem giữ dùng sử dụng cần giúp tìm kiếm chờ đợi gặp gỡ sống chết sinh già trẻ ngày đêm sáng trưa chiều tối giờ phút giây tuần tháng hôm nay mai lúc thời gian khoảng đầu cuối lần cách đường phố thành quê hương đất giới việt nam hà nội công ty trường lớp viên giáo thầy cô bác sĩ kỹ sư nhân dân chính phủ xã hội kinh tế văn hóa hoá dục y khoa kỹ thuật nghệ thông tin máy tính điện thoại mạng dữ liệu phần mềm hệ thống chương trình dự án kế hoạch mục tiêu kết quả vấn đề quan trọng thiết đặc biệt bình thường thực sự hoàn toàn phát triển xây dựng tổ chức quản lý điều hành lãnh đạo động tham gia hiện đảm bảo nâng tăng giảm thay đổi cải nghiên cứu phân tích đánh giá kiểm tra tả tiếng chữ câu ngữ bản tài thư sách báo tức bài ý kiến dung hình ảnh màu sắc xanh đỏ vàng trắng đen tím hồng nâu xám mẹ cha bố gia đình vợ chồng cháu bè hàng xóm đồng nghiệp sức khỏe khoẻ bệnh viện thuốc chữa mạnh yếu đau mệt tiền giá rẻ đắt chợ siêu thị cửa quán cà phê trà cơm phở bánh mì thịt cá rau trái cây gạo muối xe ô tô đạp tàu thuyền bay sân ga bến trời mưa nắng gió mây lạnh nóng ấm mát mùa xuân hạ thu đông núi sông biển hồ rừng hoa lá cỏ đá cát chó mèo gà vịt lợn heo bò trâu ngựa chim hai ba bốn sáu bảy tám chín mười trăm nghìn ngàn triệu tỷ thứ nhì chủ nhật đúng sai rõ ràng dễ khó nhanh chậm sớm muộn gần xa luôn đôi bao giờ chưa từng sắp vừa lắm quá khá hơi thật cả tất mọi mỗi chúng ta tao mày nó hắn cảm ơn xin lỗi chào tạm vâng dạ ừ ạ nhé nhỉ chứ đấy à ơi đây kia ấy vậy tại bao nhiêu mấy lý do nguyên hậu hưởng tác mối liên trao chia sẻ thảo luận ý phản ủng hộ quyết định lựa chọn chuẩn bị bắt tiếp tục dừng công thất bại cố gắng nỗ lực khả năng kinh nghiệm thức độ chất lượng số trị lợi ích sản phẩm dịch vụ khách doanh đầu tư ngân lương thưởng hợp luật pháp quyền nghĩa trách nhiệm an toàn vệ môi tự nhiên cuộc hạnh phúc tình hữu niềm hy vọng ước mơ tương lai khứ lịch truyền phong lễ tết nghỉ ngơi du khám trải giải trí âm nhạc phim thể thao bóng chạy bơi đẽ sạch sẽ vẻ mẽ nhẹ nhàng dịu chăm chỉ siêng lười biếng minh giỏi kém ngoan hiền dữ bụng hãy đừng chớ bởi nhờ tuy dù mặc song rằng ví dụ chẳng hạn cụ chung riêng tổng tiên hết ngoài hơn nữa tuy nhiên những nhưng điều thế giới ngành nghề nhanh'
  ).split(/\s+/));

  // (bổ sung) âm tiết thông dụng trong văn bản hành chính, Đảng, công an — giúp xếp gợi ý
  if (root.VN_COMMON_EXTRA) for (const w of root.VN_COMMON_EXTRA.split(/\s+/)) if (w) COMMON.add(w);
  const DIA = [['a', 'ă', 'â'], ['e', 'ê'], ['o', 'ô', 'ơ'], ['u', 'ư'], ['d', 'đ']];
  const DIA_MAP = {};
  for (const g of DIA) for (const c of g) DIA_MAP[c] = g.filter(x => x !== c);
  const KB = 'qwertyuiop asdfghjkl zxcvbnm'.split(' ');
  const ADJ = {};
  KB.forEach((row, r) => [...row].forEach((c, i) => {
    const n = [row[i - 1], row[i + 1], (KB[r - 1] || '')[i], (KB[r - 1] || '')[i + 1], (KB[r + 1] || '')[i], (KB[r + 1] || '')[i - 1]].filter(Boolean);
    ADJ[c] = new Set(n);
  }));
  const ALPHA = 'aăâbcdđeêghiklmnoôơpqrstuưvxy'.split('');
  const RULES = [['ngh', 'ng'], ['ng', 'ngh'], ['gh', 'g'], ['g', 'gh'], ['c', 'k'], ['k', 'c'], ['q', 'qu'], ['c', 'qu'],
    ['s', 'x'], ['x', 's'], ['ch', 'tr'], ['tr', 'ch'], ['d', 'gi'], ['gi', 'd'], ['r', 'd'], ['d', 'r'], ['gi', 'r'], ['r', 'gi'],
    ['l', 'n'], ['n', 'l'], ['i', 'y'], ['y', 'i'], ['iê', 'yê'], ['yê', 'iê'], ['n', 'ng'], ['ng', 'n'], ['c', 't'], ['t', 'c'],
    ['ch', 'c'], ['c', 'ch'], ['nh', 'ng'], ['ng', 'nh'], ['nh', 'n'], ['n', 'nh'], ['uy', 'uyê'], ['uyê', 'uê'], ['v', 'd'], ['d', 'v'],
    ['ươ', 'ư'], ['ư', 'ươ'], ['uô', 'u'], ['iê', 'i'], ['i', 'iê'], ['ă', 'â'], ['â', 'ă'], ['ây', 'ai'], ['ai', 'ây'], ['ao', 'au'], ['au', 'ao'],
    ['ưu', 'iu'], ['ươu', 'iêu'], ['ênh', 'inh'], ['êch', 'ich']];

  function edits(s, out, baseCost, full) {
    const add = (x, c) => { if (x && x.length <= 8) { const v = baseCost + c; if (!(out.has(x)) || out.get(x) > v) out.set(x, v); } };
    for (const [a, b] of RULES) {
      let i = s.indexOf(a);
      while (i >= 0) { add(s.slice(0, i) + b + s.slice(i + a.length), 0.5); i = s.indexOf(a, i + 1); }
    }
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      add(s.slice(0, i) + s.slice(i + 1), i > 0 && s[i - 1] === c ? 0.4 : 1);
      for (const d of (DIA_MAP[c] || [])) add(s.slice(0, i) + d + s.slice(i + 1), 0.4);
      if (full) {
        if (i < s.length - 1) add(s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2), 0.7);
        for (const d of ALPHA) if (d !== c) add(s.slice(0, i) + d + s.slice(i + 1), ADJ[c] && ADJ[c].has(d) ? 0.8 : 1);
      }
    }
    if (full) for (let i = 0; i <= s.length; i++) for (const d of ALPHA) add(s.slice(0, i) + d + s.slice(i), 1);
  }

  const sugCache = new Map();
  function suggest(base, tone, style, limit) {
    const key = base + '|' + tone + '|' + style;
    if (sugCache.has(key)) return sugCache.get(key);
    const cands = new Map([[base, 0]]);
    edits(base, cands, 0, true);
    let res = score(cands, tone, style);
    if (res.length < 2) {
      const lvl2 = new Map();
      for (const [c, v] of cands) if (v <= 0.5) edits(c, lvl2, v, false);
      for (const [c, v] of lvl2) if (!cands.has(c)) cands.set(c, v);
      res = score(cands, tone, style);
    }
    res = res.slice(0, limit || 6);
    sugCache.set(key, res);
    return res;
  }
  function bestCost(base, tone, style) {
    const cands = new Map([[base, 0]]);
    edits(base, cands, 0, true);
    const r = scoreFull(cands, tone, style);
    return r.length ? r[0] : null;
  }
  function score(cands, tone, style) { return scoreFull(cands, tone, style).map(x => x[0]); }
  function scoreFull(cands, tone, style) {
    const best = new Map();
    for (const [b, c] of cands) {
      for (let t = 0; t < 6; t++) {
        const a = analyze(b, t);
        if (!a || !a.valid) continue;
        const w = render(b, t, style);
        let cost = c + (t !== tone ? 0.45 : 0);
        if (COMMON.has(w) || COMMON.has(render(b, t, style === 'new' ? 'old' : 'new'))) cost -= 0.55;
        if (!best.has(w) || best.get(w) > cost) best.set(w, cost);
      }
    }
    return [...best.entries()].sort((x, y) => x[1] - y[1]).filter(x => x[1] < 1.9);
  }

  /* ---------- Cụm từ hay viết sai (lỗi mà luật âm tiết không bắt được) ---------- */
  const PHRASES = [
    ['sử lý', 'xử lý'], ['sử lí', 'xử lí'], ['xử dụng', 'sử dụng'], ['trân thành', 'chân thành'], ['chân trọng', 'trân trọng'],
    ['sáng lạn', 'xán lạn'], ['tranh dành', 'tranh giành'], ['giành dụm', 'dành dụm'], ['giành cho', 'dành cho'], ['giành riêng', 'dành riêng'],
    ['suất sắc', 'xuất sắc'], ['suất xứ', 'xuất xứ'], ['suất hiện', 'xuất hiện'], ['suất bản', 'xuất bản'], ['suất khẩu', 'xuất khẩu'], ['sản suất', 'sản xuất'],
    ['đề suất', 'đề xuất'], ['sơ xuất', 'sơ suất'], ['năng xuất', 'năng suất'], ['công xuất', 'công suất'], ['lãi xuất', 'lãi suất'], ['xuất học bổng', 'suất học bổng'],
    ['lãng mạng', 'lãng mạn'], ['chuẩn đoán', 'chẩn đoán'], ['chính chắn', 'chín chắn'], ['dò rỉ', 'rò rỉ'], ['sát nhập', 'sáp nhập'],
    ['kiêm tốn', 'khiêm tốn'], ['khuyếch trương', 'khuếch trương'], ['khuyếch đại', 'khuếch đại'], ['dữ gìn', 'giữ gìn'], ['chia sẽ', 'chia sẻ'], ['sẽ chia', 'sẻ chia'],
    ['bổ xung', 'bổ sung'], ['xinh sắn', 'xinh xắn'], ['xắp xếp', 'sắp xếp'], ['sắp sếp', 'sắp xếp'], ['xắp sếp', 'sắp xếp'], ['xáng tạo', 'sáng tạo'],
    ['câu truyện', 'câu chuyện'], ['kể truyện', 'kể chuyện'], ['chuyện tranh', 'truyện tranh'], ['chuyện ngắn', 'truyện ngắn'], ['chao đổi', 'trao đổi'],
    ['chải nghiệm', 'trải nghiệm'], ['dải thích', 'giải thích'], ['dản dị', 'giản dị'], ['giang dở', 'dang dở'], ['lỗ lực', 'nỗ lực'], ['lăng lực', 'năng lực'],
    ['lội dung', 'nội dung'], ['nựa chọn', 'lựa chọn'], ['hoàng cảnh', 'hoàn cảnh'], ['phát triễn', 'phát triển'], ['triễn lãm', 'triển lãm'], ['triễn vọng', 'triển vọng'],
    ['sữa chữa', 'sửa chữa'], ['sửa chửa', 'sửa chữa'], ['sữa chửa', 'sửa chữa'], ['suy nghỉ', 'suy nghĩ'], ['cảm nghỉ', 'cảm nghĩ'], ['nghĩ ngơi', 'nghỉ ngơi'],
    ['nghĩ học', 'nghỉ học'], ['nghĩ việc', 'nghỉ việc'], ['nghĩ phép', 'nghỉ phép'], ['ngày nghĩ', 'ngày nghỉ'],
    ['dể dàng', 'dễ dàng'], ['rỏ ràng', 'rõ ràng'], ['mải mải', 'mãi mãi'], ['mãi mê', 'mải mê'], ['bổng nhiên', 'bỗng nhiên'], ['củ kỹ', 'cũ kỹ'], ['củ kĩ', 'cũ kĩ'],
    ['đẹp đẻ', 'đẹp đẽ'], ['sạch sẻ', 'sạch sẽ'], ['vui vẽ', 'vui vẻ'], ['mạnh mẻ', 'mạnh mẽ'], ['nhẹ nhỏm', 'nhẹ nhõm'], ['chửa bệnh', 'chữa bệnh'],
    ['dổ dành', 'dỗ dành'], ['đỗ vỡ', 'đổ vỡ'], ['lảnh đạo', 'lãnh đạo'], ['bải biển', 'bãi biển'], ['vỉ đại', 'vĩ đại'], ['ý nghỉa', 'ý nghĩa'], ['nghỉa vụ', 'nghĩa vụ'],
    ['kỉ năng', 'kĩ năng'], ['kỷ năng', 'kỹ năng'], ['kỉ thuật', 'kĩ thuật'], ['kỷ thuật', 'kỹ thuật'], ['kỹ niệm', 'kỷ niệm'], ['kĩ niệm', 'kỉ niệm'], ['kỹ luật', 'kỷ luật'], ['kĩ luật', 'kỉ luật'],
    ['hửng hờ', 'hững hờ'], ['lẩn lộn', 'lẫn lộn'], ['chẵng lẻ', 'chẳng lẽ'], ['chẳng lẻ', 'chẳng lẽ'], ['lẻ ra', 'lẽ ra'], ['lẻ phải', 'lẽ phải'], ['vổ tay', 'vỗ tay'],
    ['cỗ vũ', 'cổ vũ'], ['cổ vủ', 'cổ vũ'], ['giửa', 'giữa'], ['nhửng', 'những'], ['củng cấp', 'cung cấp'], ['tuy nhiêng', 'tuy nhiên'], ['xuất sắt', 'xuất sắc'],
    ['bình tỉnh', 'bình tĩnh'], ['tỉnh lặng', 'tĩnh lặng'], ['yên tỉnh', 'yên tĩnh'], ['sỉ nhục', 'sỉ nhục'], ['giả dối', 'giả dối'], ['giã từ', 'giã từ'],
    ['dàng buộc', 'ràng buộc'], ['rang dở', 'dang dở'], ['giao động', 'dao động'], ['dao lưu', 'giao lưu'], ['ra đình', 'gia đình'], ['da đình', 'gia đình'],
    ['dữ liệu', 'dữ liệu'], ['giữ liệu', 'dữ liệu'], ['chở thành', 'trở thành'], ['chở lại', 'trở lại'], ['trở hàng', 'chở hàng'], ['chung thành', 'trung thành'],
    ['chung tâm', 'trung tâm'], ['chung bình', 'trung bình'], ['trú ý', 'chú ý'], ['chách nhiệm', 'trách nhiệm'], ['tranh thủ', 'tranh thủ'], ['chanh luận', 'tranh luận'],
    ['xâu sắc', 'sâu sắc'], ['sắc xảo', 'sắc sảo'], ['xơ suất', 'sơ suất'], ['sinh xắn', 'xinh xắn'], ['xung xướng', 'sung sướng'], ['sung quanh', 'xung quanh'],
    ['lẩn tránh', 'lẩn tránh'], ['nàm việc', 'làm việc'], ['lăm học', 'năm học'], ['lóng lòng', 'nóng lòng'], ['nạc hậu', 'lạc hậu'], ['lạc quan', 'lạc quan'],
    ['bàng quang trước', 'bàng quan trước'], ['tham quang', 'tham quan'], ['quan sác', 'quan sát'], ['chúc mừn', 'chúc mừng']
  ].filter(p => p[0] !== p[1]);
  // (bổ sung) danh sách từ hay nhầm mở rộng: vn-phrases-extra.js
  if (root.VN_PHRASES_EXTRA) for (const p of root.VN_PHRASES_EXTRA) if (p[0] !== p[1] && !PHRASES.some(q => q[0] === p[0])) PHRASES.push(p);
  const PHRASE_MAP = new Map();
  for (const [w, r] of PHRASES) PHRASE_MAP.set(w, r);
  const MAX_PHRASE = Math.max(...PHRASES.map(p => p[0].split(' ').length));

  const ERR_MSG = {
    'c-k': 'Trước i, e, ê, y phải viết "k" thay cho "c".',
    'k-c': '"k" chỉ đứng trước i, e, ê, y; trường hợp này viết "c" (hoặc "q").',
    'g-gh': 'Trước i, e, ê phải viết "gh".',
    'gh-g': '"gh" chỉ đứng trước i, e, ê; trường hợp này viết "g".',
    'ng-ngh': 'Trước i, e, ê phải viết "ngh".',
    'ngh-ng': '"ngh" chỉ đứng trước i, e, ê; trường hợp này viết "ng".',
    stoptone: 'Âm tiết tận cùng bằng c, ch, p, t chỉ mang dấu sắc hoặc nặng.',
    rhyme: 'Vần không tồn tại trong tiếng Việt.',
    ye: 'Sau phụ âm đầu phải viết "iê", không viết "yê".',
    ie: 'Khi không có phụ âm đầu phải viết "yê" (ví dụ: yên, yêu).',
    qu: 'Sau "qu" không viết thêm o/u.',
    q: '"q" luôn đi với "u" (qu).',
    onset: 'Phụ âm đầu không hợp lệ.',
    novowel: 'Không có nguyên âm.',
    multitone: 'Có nhiều hơn một dấu thanh.',
    badchar: 'Chứa ký tự không có trong chữ Quốc ngữ.'
  };

  /* Kiểm tra một từ (một âm tiết) */
  const wordCache = new Map();
  function checkWord(word, opts) {
    opts = opts || {};
    const style = opts.style || 'both';
    const key = word + '|' + style;
    if (wordCache.has(key)) return wordCache.get(key);
    const r = checkWordRaw(word, style);
    wordCache.set(key, r);
    return r;
  }
  function checkWordRaw(word, style) {
    const gen = style === 'new' ? 'new' : 'old';
    if (/^\d+$/.test(word)) return { status: 'ok' };
    const hasDigit = /\d/.test(word);
    const isAscii = /^[A-Za-z0-9]+$/.test(word);
    const allCaps = word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase();
    const mixed = /[a-zà-ỹ][A-ZÀ-Ỹ]/.test(word);

    if (hasDigit) {
      const v = decodeVNI(word);
      if (v) { const a = analyze(v.base, v.tone); if (a && a.valid) return { status: 'error', kind: 'Gõ VNI', message: 'Có vẻ chữ gõ kiểu VNI chưa được chuyển thành dấu.', suggestions: [render(v.base, v.tone, gen)] }; }
      return { status: 'ok' };
    }
    const d = decompose(word);
    if (!d.ok && /[fjwz]/i.test(word)) {
      const t = decodeTelex(word);
      const okT = t && (!isAscii || /aa|ee|oo(?!ng|c)|^dd|uow/i.test(word) || COMMON.has(render(t.base, t.tone, 'old')) || COMMON.has(render(t.base, t.tone, 'new')));
      if (okT) { const at = analyze(t.base, t.tone); if (at && at.valid) return { status: 'error', kind: 'Gõ Telex', message: 'Có vẻ chữ gõ kiểu Telex chưa được chuyển thành dấu.', suggestions: [render(t.base, t.tone, gen)] }; }
    }
    if (!d.ok) return isAscii ? { status: 'ok' } : { status: 'error', kind: 'Ký tự lạ', message: ERR_MSG.badchar, suggestions: [] };
    if (d.toneCount > 1) {
      const sug = suggest(d.base, d.tone, gen);
      return { status: 'error', kind: 'Dấu thanh', message: ERR_MSG.multitone, suggestions: sug };
    }
    const a = analyze(d.base, d.tone);
    if (a && a.valid) {
      // kiểm tra vị trí dấu thanh
      if (d.tone && a.positions) {
        let allowed = a.positions;
        if (style === 'old') allowed = [a.positions[0]];
        if (style === 'new') allowed = [a.positions[a.positions.length - 1]];
        if (!allowed.includes(d.tonePos)) {
          return { status: 'error', kind: 'Vị trí dấu', message: style === 'both' ? 'Dấu thanh đặt sai vị trí.' : 'Dấu thanh không đúng kiểu đặt dấu đã chọn (' + (style === 'old' ? 'kiểu cũ: hòa, thúy' : 'kiểu mới: hoà, thuý') + ').', suggestions: [render(d.base, d.tone, gen)] };
        }
      }
      return { status: 'ok' };
    }
    // không hợp lệ
    if (isAscii) {
      const t = decodeTelex(word);
      const strong = /aa|ee|oo(?!ng|c)|^dd|uow/i.test(word);
      const isCommon = t && (COMMON.has(render(t.base, t.tone, 'old')) || COMMON.has(render(t.base, t.tone, 'new')));
      if (t && (strong || isCommon)) { const at = analyze(t.base, t.tone); if (at && at.valid) return { status: 'error', kind: 'Gõ Telex', message: 'Có vẻ chữ gõ kiểu Telex chưa được chuyển thành dấu.', suggestions: [render(t.base, t.tone, gen)] }; }
      if (allCaps || mixed || /[fjwz]/i.test(word) || word.length > 7) return { status: 'ok', foreign: true };
      // chữ không dấu nhưng không phải âm tiết tiếng Việt: có thể là tiếng nước ngoài
      if (!/[aeiouy]/i.test(word)) return { status: 'ok', foreign: true };
    }
    if (allCaps && isAscii) return { status: 'ok', foreign: true };
    // chữ viết tắt (UBND, QĐ, HĐND, TTr, QyĐ, ĐU…)
    if (word.length <= 6 && (allCaps || mixed) && /[A-ZĐ]/.test(word)) return { status: 'ok', abbr: true };
    const code = a && a.errors && a.errors[0] ? a.errors[0].code : 'rhyme';
    const sug = suggest(d.base, d.tone, gen);
    if (isAscii) {
      // chữ không dấu: chỉ báo lỗi khi rất gần một từ tiếng Việt thông dụng (ví dụ "hoc" → "học")
      const b = bestCost(d.base, d.tone, gen);
      if (!b || b[1] > 0.2) return { status: 'ok', foreign: true };
    }
    return { status: 'error', kind: 'Chính tả', message: ERR_MSG[code] || 'Âm tiết không hợp lệ.', suggestions: sug, foreignMaybe: isAscii };
  }


  /* ---------- Dấu câu & dấu cách ---------- */
  const FUNC_WORDS = new Set('của và là các những được đã trong với cho để này một thì mà ở về từ khi sẽ đang bị rằng'.split(' '));
  function checkPunct(t, tokens, wordIssueAt) {
    const out = [];
    const push = (start, end, kind, message, rep) => out.push({ start, end, text: t.slice(start, end), kind, message, suggestions: [rep] });
    let m;
    // nhiều dấu cách liền nhau giữa chữ
    const reMulti = /([^\s])([ \t ]{2,})(?=[^\s])/g;
    while ((m = reMulti.exec(t))) { const st = m.index + m[1].length; push(st, st + m[2].length, 'Dấu cách', 'Thừa dấu cách (' + m[2].length + ' dấu cách liền nhau).', ' '); reMulti.lastIndex = st + m[2].length; }
    // cách ở đầu / cuối dòng
    const reLead = /(^|\n)([ \t ]+)(?=\S)/g;
    while ((m = reLead.exec(t))) { const st = m.index + m[1].length; push(st, st + m[2].length, 'Dấu cách', 'Dấu cách thừa ở đầu dòng.', ''); }
    const reTrail = /(\S)([ \t ]+)(?=\n|$)/g;
    while ((m = reTrail.exec(t))) { const st = m.index + 1; push(st, st + m[2].length, 'Dấu cách', 'Dấu cách thừa ở cuối dòng.', ''); }
    // cách trước dấu câu
    const reBefore = /(\S)([ \t ]+)([,.;:!?…)\]}”»%])/g;
    while ((m = reBefore.exec(t))) {
      const st = m.index + 1;
      if (m[3] === '.' && /\d/.test(t[st + m[2].length + 1] || '')) continue; // " .5"
      push(st, st + m[2].length, 'Dấu cách', 'Không đặt dấu cách trước dấu "' + m[3] + '".', '');
      reBefore.lastIndex = st + m[2].length;
    }
    // cách sau ngoặc mở
    const reOpen = /([(\[{“«])([ \t ]+)/g;
    while ((m = reOpen.exec(t))) { const st = m.index + 1; push(st, st + m[2].length, 'Dấu cách', 'Không đặt dấu cách sau "' + m[1] + '".', ''); }
    // thiếu cách sau dấu câu
    const reAfter = /([\p{L}\d)\]”"])([,;:!?]|\.(?!\.)|…)(?=[\p{L}(“])/gu;
    while ((m = reAfter.exec(t))) {
      const pi = m.index + m[1].length;
      const prev = t.slice(Math.max(0, pi - 12), pi), next = t.slice(pi + m[2].length, pi + m[2].length + 12);
      if (m[2] === '.' || m[2] === ':') {
        // bỏ qua tên miền, email, viết tắt (TP.HCM, v.v., www.abc.com, 10:30)
        if (/[\w.-]+$/.test(prev) && /^[a-z]{2,6}\b/.test(next) && /[a-z0-9]$/.test(prev) && (/@|www|http/.test(t.slice(Math.max(0, pi - 40), pi)) || /^(com|vn|net|org|edu|gov|info|io)\b/.test(next))) continue;
        if (/[A-ZĐ]$/.test(prev) && /^[A-ZĐ]/.test(next)) continue;
        if (/(^|\s)\p{L}$/u.test(prev) && /^\p{L}\./u.test(next)) continue;
      }
      if (m[2] === ',' && /\d$/.test(prev) && /^\d/.test(next)) continue;
      push(pi, pi + m[2].length, 'Dấu câu', 'Thiếu dấu cách sau dấu "' + m[2] + '".', m[2] + ' ');
    }
    // dấu câu lặp / chồng nhau
    const reRep = /,{2,}|;{2,}|:{2,}|(?<!\.)\.{2}(?!\.)|\.{4,}|[,;:][.,;:]|\.[,;:]|!{2,}|\?{2,}/g;
    while ((m = reRep.exec(t))) {
      if (m[0] === '.' ) continue;
      if (/^[!?]+$/.test(m[0])) { push(m.index, m.index + m[0].length, 'Dấu câu', 'Lặp dấu "' + m[0][0] + '".', m[0][0]); continue; }
      if (/^\.+$/.test(m[0])) { push(m.index, m.index + m[0].length, 'Dấu câu', m[0].length === 2 ? 'Hai dấu chấm liền nhau: dùng một dấu chấm hoặc dấu ba chấm.' : 'Quá nhiều dấu chấm.', m[0].length === 2 ? '.' : '...'); continue; }
      push(m.index, m.index + m[0].length, 'Dấu câu', 'Dấu câu bị lặp hoặc chồng nhau.', m[0][m[0].length - 1] === ',' ? ',' : m[0][0] === ',' ? m[0].slice(1) : m[0][0]);
    }
    // chữ đầu câu viết thường
    const reCap = /(?:^|[.!?…]["”»)]?[ \t ]+|\n[ \t \-–•*\d.)]*)(\p{Ll})/gu;
    while ((m = reCap.exec(t))) {
      const pos = m.index + m[0].length - m[1].length;
      const before = t.slice(Math.max(0, pos - 8), pos);
      if (/\b(v\.v|TP|tp|Tp|ThS|TS|PGS|GS|St|Mr|Dr|vd|VD|Tr|tr|đ|Q|P|ng)\.\s*$/.test(before)) continue;
      if (/\.\.\.\s*$/.test(before) || /…\s*$/.test(before)) continue; // sau dấu ba chấm có thể viết thường
      if (/^(?:|\n[ \t\u00a0\-–•*\d.)]*)$/.test(m[0].slice(0, m[0].length - m[1].length))) {
        // đầu đoạn: chỉ xét khi đoạn là câu văn thật (đủ dài), tránh ô bảng, mục liệt kê ngắn
        const lineEnd = t.indexOf('\n', pos);
        const line = t.slice(pos, lineEnd < 0 ? t.length : lineEnd);
        if (line.split(/\s+/).length < 6 || !/[.!?…]\s*$/.test(line)) continue;
      }
      const tok = tokens.find(k => k.start === pos);
      if (!tok || wordIssueAt.has(pos)) continue;
      if (/^(https?|www|e\.g|i\.e)/.test(t.slice(pos, pos + 5))) continue;
      push(tok.start, tok.end, 'Viết hoa', 'Chữ đầu câu cần viết hoa.', tok.text[0].toUpperCase() + tok.text.slice(1));
    }
    // ngoặc không khớp
    const pairs = [['(', ')'], ['[', ']'], ['“', '”']];
    for (const [o, c] of pairs) {
      const stack = [];
      for (let i = 0; i < t.length; i++) {
        if (t[i] === o) stack.push(i);
        else if (t[i] === c) { if (stack.length) stack.pop(); else out.push({ start: i, end: i + 1, text: c, kind: 'Dấu câu', message: 'Dấu "' + c + '" không có dấu "' + o + '" tương ứng.', suggestions: [''] }); }
        else if (t[i] === '\n' && o === '“') { while (stack.length) { const j = stack.pop(); out.push({ start: j, end: j + 1, text: o, kind: 'Dấu câu', message: 'Dấu "' + o + '" chưa được đóng.', suggestions: [] }); } }
      }
      for (const j of stack) out.push({ start: j, end: j + 1, text: o, kind: 'Dấu câu', message: 'Dấu "' + o + '" chưa được đóng.', suggestions: [] });
    }
    const q = [...t.matchAll(/"/g)];
    q.forEach((x, k) => {
      const j = x.index;
      if (k % 2 === 0) { const mm = /^[ \t\u00a0]+/.exec(t.slice(j + 1)); if (mm && /\S/.test(t[j + 1 + mm[0].length] || '')) out.push({ start: j + 1, end: j + 1 + mm[0].length, text: mm[0], kind: 'Dấu cách', message: 'Không đặt dấu cách ngay sau dấu mở ngoặc kép.', suggestions: [''] }); }
      else { const mm = /[ \t\u00a0]+$/.exec(t.slice(0, j)); if (mm && j - mm[0].length > 0 && t[j - mm[0].length - 1] !== '\n') out.push({ start: j - mm[0].length, end: j, text: mm[0], kind: 'Dấu cách', message: 'Không đặt dấu cách ngay trước dấu đóng ngoặc kép.', suggestions: [''] }); }
    });
    if (q.length % 2 === 1) { const j = q[q.length - 1].index; out.push({ start: j, end: j + 1, text: '"', kind: 'Dấu câu', message: 'Số dấu ngoặc kép (") bị lẻ, có thể thiếu dấu đóng/mở.', suggestions: [] }); }
    // từ chức năng bị lặp
    for (let i = 1; i < tokens.length; i++) {
      const a = tokens[i - 1], b = tokens[i];
      if (a.text.toLowerCase() === b.text.toLowerCase() && FUNC_WORDS.has(b.text.toLowerCase()) && /^[ \t ]+$/.test(t.slice(a.end, b.start)))
        out.push({ start: a.start, end: b.end, text: t.slice(a.start, b.end), kind: 'Lặp từ', message: 'Từ "' + b.text + '" bị lặp.', suggestions: [a.text] });
    }
    return out;
  }


  /* ---------- Kiểm tra nghĩa theo ngữ cảnh (dựa trên từ điển từ ghép) ---------- */
  let DICT = null;
  function canon(w) {
    const d = decompose(w);
    if (!d.ok || d.toneCount > 1) return null;
    const a = analyze(d.base, d.tone);
    if (!a || !a.valid) return null;
    return render(d.base, d.tone, 'old');
  }
  let WORDS = null, PREFIX = null, CUE1 = null;
  function loadDict(text) {
    DICT = new Set(); WORDS = new Map(); PREFIX = new Set(); CUE1 = new Map();
    const bad = [];
    let dom = null;
    const addWord = (c, d) => {
      const key = c.join(' ');
      let w = WORDS.get(key);
      if (!w) { w = { n: c.length, dom: new Set() }; WORDS.set(key, w); }
      if (d) w.dom.add(d);
      for (let i = 1; i <= c.length; i++) PREFIX.add(c.slice(0, i).join(' '));
      for (let i = 0; i + 1 < c.length; i++) DICT.add(c[i] + ' ' + c[i + 1]);
    };
    for (const line of text.split('\n')) {
      const t = line.trim();
      if (t.startsWith('#')) { dom = t.slice(1).trim(); continue; }
      for (const entry of t.split(';')) {
        const sy = entry.trim().toLowerCase().split(/\s+/).filter(Boolean);
        if (!sy.length) continue;
        const c = sy.map(canon);
        if (c.some(x => !x)) { bad.push(entry); continue; }
        if (c.length === 1) { if (dom) { if (!CUE1.has(c[0])) CUE1.set(c[0], new Set()); CUE1.get(c[0]).add(dom); } continue; }
        if (c.length > 6) continue;
        addWord(c, dom);
      }
    }
    for (const [, r] of PHRASES) { const c = r.split(' ').map(canon); if (c.length > 1 && c.every(Boolean)) addWord(c, null); }
    return { size: WORDS.size, bad };
  }
  const CTX_STOP = new Set(('và là của có không các những một được bị cho với thì mà ở tôi bạn anh chị em ông bà nó họ đã sẽ đang rất cũng vẫn còn này đó kia ấy nhé ạ nhỉ à ơi rồi lại ra vào lên xuống đi đến về trong ngoài trên dưới nhưng nếu vì nên để khi như hay hoặc thế vậy nào gì ai đâu sao mới chỉ đều cả từ theo bằng tại người nhà năm ngày giờ mình ta chúng con cái chiếc việc điều sự cuộc nhiều ít hơn nhất lắm quá thật đây kìa hãy đừng phải cần muốn biết làm có thể').split(' '));
  const ctxVarCache = new Map();
  function ctxVariants(c) {
    if (ctxVarCache.has(c)) return ctxVarCache.get(c);
    const d = decompose(c);
    const forms = new Map([[d.base, 0]]);
    const add = (x, v) => { if (x && (!forms.has(x) || forms.get(x) > v)) forms.set(x, v); };
    const b = d.base;
    for (let i = 0; i < b.length; i++) for (const x of (DIA_MAP[b[i]] || [])) add(b.slice(0, i) + x + b.slice(i + 1), 0.4);
    for (const [x, y] of RULES) { let i = b.indexOf(x); while (i >= 0) { add(b.slice(0, i) + y + b.slice(i + x.length), 0.5); i = b.indexOf(x, i + 1); } }
    for (const e of ['y', 'i', 'u', 'o', 'n', 'ng', 'nh', 'c', 'ch', 't', 'm', 'p']) add(b + e, 0.6);
    const coda = b.match(/(ng|nh|ch|[cmnpt])$/);
    if (coda && b.length > coda[0].length + 1) add(b.slice(0, -coda[0].length), 0.6);
    if (/[nm]$/.test(b)) add(b.slice(0, -1) + (b.endsWith('n') ? 'm' : 'n'), 0.5);
    const out = new Map();
    for (const [f, v] of forms) for (let t = 0; t < 6; t++) {
      const cost = v + (t !== d.tone ? 0.3 : 0);
      if (cost === 0 || cost > 0.9) continue;
      const a = analyze(f, t);
      if (!a || !a.valid) continue;
      const w = render(f, t, 'old');
      if (w !== c && (!out.has(w) || out.get(w) > cost)) out.set(w, cost);
    }
    ctxVarCache.set(c, out);
    return out;
  }
  const CTX_KEEP = new Set('thích giàu nghèo đẹp xấu sạch bẩn vui buồn khỏe khoẻ yếu mạnh tốt hay dở giỏi kém ngon nhanh chậm sớm muộn gần xa cao thấp to nhỏ dài ngắn mới cũ trẻ già nóng lạnh ấm mát khô ướt sáng tối đen trắng xanh đỏ vàng tím hồng nâu xám lớn bé nặng nhẹ dày mỏng rộng hẹp đông tây nam bắc mua bán ăn uống ngủ nói nghe nhìn thấy đọc viết học chơi chạy đứng ngồi nằm mở đóng gửi nhận lấy đưa mang giữ dùng tìm chờ gặp sống chết yêu ghét nhớ quên hiểu hỏi trả cười khóc khoe kể hát múa vẽ nấu giặt lau quét rửa tắm trồng cấy gặt'.split(' '));
  /* Đọc cả câu: tách từ, xác định chủ đề của câu/đoạn, chọn cách hiểu hợp lý nhất */
  const BASE = [0, 0, 2, 4.5, 7, 9.5, 12];
  function checkContext(norm, tokens, flagged, style) {
    if (!WORDS || !WORDS.size) return [];
    const out = [];
    const N = tokens.length;
    const C = tokens.map((t, i) => flagged.has(i) || /\d/.test(t.text) ? null : canon(t.text));
    const gap = i => norm.slice(tokens[i].end, tokens[i + 1].start);
    const isName = i => {
      const t = tokens[i];
      if (t.text[0] === t.text[0].toLowerCase() || i === 0) return false;
      return !/(^|[.!?…:\n])\s*["“(\-–•]?\s*$/.test(norm.slice(Math.max(0, t.start - 6), t.start));
    };
    const changeable = i => C[i] && !CTX_STOP.has(C[i]) && !isName(i) && !(tokens[i].text.length > 1 && tokens[i].text === tokens[i].text.toUpperCase());
    const maxCost = i => CTX_KEEP.has(C[i]) ? 0.3 : COMMON.has(C[i]) ? 0.5 : 0.9;
    // câu và đoạn
    const sentOf = new Int32Array(N), paraOf = new Int32Array(N);
    let sId = 0, pId = 0;
    for (let i = 0; i < N; i++) {
      if (i > 0) { const g = gap(i - 1); if (/[.!?…;\n]/.test(g)) sId++; if (/\n/.test(g)) pId++; }
      sentOf[i] = sId; paraOf[i] = pId;
    }
    // các đoạn liền (chỉ cách nhau bằng dấu cách) để ghép từ
    const chunks = []; let cur = [];
    for (let i = 0; i < N; i++) {
      if (!C[i]) { if (cur.length) chunks.push(cur); cur = []; continue; }
      if (cur.length && !/^[ \t ]+$/.test(gap(i - 1))) { chunks.push(cur); cur = []; }
      cur.push(i);
    }
    if (cur.length) chunks.push(cur);
    // 1) đọc nguyên văn: tách từ tốt nhất (không sửa) để biết chủ đề
    const cues = []; // {s,e,sent,para,dom:Set}
    const segOrig = (ch) => {
      const n = ch.length, best = new Float64Array(n + 1).fill(-1e9), bp = new Int32Array(n + 1);
      best[0] = 0;
      for (let i = 0; i < n; i++) {
        if (best[i] < -1e8) continue;
        if (best[i] > best[i + 1]) { best[i + 1] = best[i]; bp[i + 1] = 1; }
        let key = C[ch[i]];
        for (let L = 2; L <= 6 && i + L <= n; L++) {
          key += ' ' + C[ch[i + L - 1]];
          if (!PREFIX.has(key)) break;
          if (WORDS.has(key) && best[i] + BASE[L] > best[i + L]) { best[i + L] = best[i] + BASE[L]; bp[i + L] = L; }
        }
      }
      const words = []; let k = n;
      while (k > 0) { const L = bp[k]; words.unshift([k - L, L]); k -= L; }
      return words;
    };
    for (const ch of chunks) for (const [i, L] of segOrig(ch)) {
      const ti = ch[i];
      if (L === 1) { const d = CUE1.get(C[ti]); if (d) cues.push({ s: ti, e: ti + 1, sent: sentOf[ti], para: paraOf[ti], dom: d }); }
      else { const w = WORDS.get(ch.slice(i, i + L).map(x => C[x]).join(' ')); if (w && w.dom.size) cues.push({ s: ti, e: ti + L, sent: sentOf[ti], para: paraOf[ti], dom: w.dom }); }
    }
    const cueBySent = new Map();
    for (const c of cues) { if (!cueBySent.has(c.para)) cueBySent.set(c.para, []); cueBySent.get(c.para).push(c); }
    const domBonus = (dset, s, e) => {
      if (!dset || !dset.size) return { b: 0, d: null };
      const sent = sentOf[s], para = paraOf[s];
      let best = { b: 0, d: null };
      for (const d of dset) {
        let cnt = 0;
        for (const c of (cueBySent.get(para) || [])) {
          if (c.e > s && c.s < e) continue; // không tự tính chính mình
          if (!c.dom.has(d)) continue;
          cnt += c.sent === sent ? 1 : 0.4;
        }
        const b = Math.min(cnt, 3) * 0.7;
        if (b > best.b) best = { b, d };
      }
      return best;
    };
    // 2) đọc lại cả câu với các khả năng sửa, chọn cách hiểu tốt nhất
    for (const ch of chunks) {
      const n = ch.length;
      if (n < 2) continue;
      const opts = ch.map(ti => {
        const o = [{ s: C[ti], cost: 0 }];
        if (changeable(ti)) { const mc = maxCost(ti); for (const [v, c] of ctxVariants(C[ti])) if (c <= mc) o.push({ s: v, cost: c }); }
        return o;
      });
      const best = new Float64Array(n + 1).fill(-1e9); best[0] = 0;
      const bp = new Array(n + 1).fill(null);
      const spanCands = new Map();
      for (let i = 0; i < n; i++) {
        if (best[i] < -1e8) continue;
        if (best[i] > best[i + 1]) { best[i + 1] = best[i]; bp[i + 1] = { L: 1, ch: [] }; }
        const dfs = (p, key, syl, changed, cost) => {
          if (p >= n || p - i >= 6) return;
          for (const o of opts[p]) {
            if (o.cost && changed.length >= 2) continue;
            if (o.cost && changed.length === 1 && o.cost > 0.5) continue;
            const nk = key ? key + ' ' + o.s : o.s;
            if (!PREFIX.has(nk)) continue;
            const ch2 = o.cost ? changed.concat([[p, o.s]]) : changed;
            const c2 = cost + o.cost;
            const L = p - i + 1;
            if (L >= 2 && WORDS.has(nk)) {
              const w = WORDS.get(nk);
              const db = domBonus(w.dom, ch[i], ch[i + L - 1] + 1);
              let sc = BASE[L] + db.b;
              let ok = true;
              if (ch2.length) {
                sc -= 0.3 * ch2.length + 2.0 * c2;
                if (ch2.length === 2 && db.b < 0.7) ok = false; // sửa 2 chữ chỉ khi cả câu ủng hộ
                if (L === 2 && db.b === 0) { const other = ch2[0][0] === i ? i + 1 : i; if (CTX_STOP.has(C[ch[other]])) ok = false; }
              }
              if (ok) {
                if (ch2.length) {
                  const k = i + ':' + L; if (!spanCands.has(k)) spanCands.set(k, []);
                  spanCands.get(k).push({ key: nk, sc, changed: ch2, dom: db.d });
                }
                if (best[i] + sc > best[i + L]) { best[i + L] = best[i] + sc; bp[i + L] = { L, ch: ch2, key: nk, dom: db.d, sc }; }
              }
            }
            dfs(p + 1, nk, null, ch2, c2);
          }
        };
        dfs(i, '', null, [], 0);
      }
      // điểm của cách đọc nguyên văn cho một đoạn [a,b)
      const origScore = (a, b) => {
        const bb = new Float64Array(b - a + 1).fill(-1e9); bb[0] = 0;
        for (let i = a; i < b; i++) {
          const x = i - a; if (bb[x] < -1e8) continue;
          bb[x + 1] = Math.max(bb[x + 1], bb[x]);
          let key = C[ch[i]];
          for (let L = 2; i + L <= b; L++) {
            key += ' ' + C[ch[i + L - 1]];
            if (!PREFIX.has(key)) break;
            const w = WORDS.get(key);
            if (w) bb[x + L] = Math.max(bb[x + L], bb[x] + BASE[L] + domBonus(w.dom, ch[i], ch[i + L - 1] + 1).b);
          }
        }
        return bb[b - a];
      };
      let k = n; const picks = [];
      while (k > 0) { const b = bp[k]; if (!b) break; if (b.ch.length) picks.push({ i: k - b.L, L: b.L, changed: b.ch, key: b.key, dom: b.dom, sc: b.sc }); k -= b.L; }
      for (const pk of picks) {
        const before = origScore(pk.i, pk.i + pk.L);
        if (pk.sc - before < 0.4) continue;
        const pos = pk.changed.map(c => c[0]);
        const a = Math.min(...pos), b = Math.max(...pos);
        const st = style === 'new' ? 'new' : 'old';
        const fmtSyl = (w, src) => { const d = decompose(w); return matchCase(src, render(d.base, d.tone, st)); };
        const repOf = cand => { const m = new Map(cand.changed); const parts = []; for (let q = a; q <= b; q++) { const src = tokens[ch[q]].text; parts.push(m.has(q) ? fmtSyl(m.get(q), src) : src); } return parts.join(' '); };
        const same = (spanCands.get(pk.i + ':' + pk.L) || []).concat(...[...spanCands.entries()].filter(([kk]) => kk !== pk.i + ':' + pk.L).map(([, v]) => v))
          .filter(c => { const ps = c.changed.map(x => x[0]); return Math.min(...ps) === a && Math.max(...ps) === b; })
          .sort((x, y) => y.sc - x.sc);
        const sugs = [repOf(pk)];
        for (const c of same) { const r = repOf(c); if (!sugs.includes(r) && sugs.length < 4) sugs.push(r); }
        const start = tokens[ch[a]].start, end = tokens[ch[b]].end;
        const origPhrase = ch.slice(pk.i, pk.i + pk.L).map(q => tokens[q].text).join(' ');
        const newPhrase = pk.key;
        const msg = pk.dom
          ? 'Đọc cả câu: câu đang nói về ' + pk.dom + ', nên "' + origPhrase + '" nhiều khả năng phải là "' + newPhrase + '".'
          : 'Đọc cả câu: "' + origPhrase + '" không tạo thành nghĩa trong câu này; cách hiểu hợp lý là "' + newPhrase + '".';
        out.push({ start, end, text: norm.slice(start, end), kind: 'Ngữ cảnh', message: msg, suggestions: sugs });
      }
    }
    return out;
  }

  function matchCase(src, rep) {
    if (src === src.toUpperCase() && src !== src.toLowerCase() && src.length > 1) return rep.toUpperCase();
    if (src[0] && src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase()) return rep[0].toUpperCase() + rep.slice(1);
    return rep;
  }

  /* Kiểm tra cả văn bản: trả về danh sách lỗi {start,end,text,kind,message,suggestions} */
  function checkText(text, opts) {
    opts = opts || {};
    const ignore = opts.ignore || new Set();
    const issues = [];
    const tokens = [];
    const re = /[\p{L}\p{M}\d]+/gu;
    let m;
    const norm = text.normalize('NFC');
    const skips = [...norm.matchAll(/(?:https?:\/\/|www\.)[^\s]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b[\w-]+\.(?:com|vn|net|org|edu|gov|io|info)(?:\.vn)?\b[^\s]*/giu)].map(x => [x.index, x.index + x[0].length]);
    const inSkip = (a, b) => skips.some(([s0, e0]) => a < e0 && s0 < b);
    while ((m = re.exec(norm))) { if (!inSkip(m.index, m.index + m[0].length)) tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length }); }
    const flagged = new Set();

    // 1) cụm từ dễ nhầm
    for (let i = 0; i < tokens.length; i++) {
      for (let n = MAX_PHRASE; n >= 1; n--) {
        if (i + n > tokens.length) continue;
        let ok = true;
        for (let k = i; k < i + n - 1; k++) if (!/^[ \t ]+$/.test(norm.slice(tokens[k].end, tokens[k + 1].start))) { ok = false; break; }
        if (!ok) continue;
        const seg = tokens.slice(i, i + n);
        const phrase = seg.map(t => t.text.toLowerCase()).join(' ');
        const rep = PHRASE_MAP.get(phrase);
        if (rep && !ignore.has(phrase)) {
          const start = seg[0].start, end = seg[n - 1].end;
          issues.push({ start, end, text: norm.slice(start, end), kind: 'Từ dễ nhầm', message: 'Cách viết đúng thường gặp là "' + rep + '".', suggestions: [matchCase(norm.slice(start, end), rep)] });
          for (let k = i; k < i + n; k++) flagged.add(k);
          i += n - 1;
          break;
        }
      }
    }
    // 2) từng âm tiết
    tokens.forEach((t, i) => {
      if (flagged.has(i)) return;
      if (ignore.has(t.text.toLowerCase())) return;
      const r = checkWord(t.text, opts);
      if (r.status === 'error') {
        if (r.foreignMaybe && opts.skipForeign) return;
        issues.push({ start: t.start, end: t.end, text: t.text, kind: r.kind, message: r.message + (r.foreignMaybe ? ' (Nếu đây là từ nước ngoài, bấm "Bỏ qua".)' : ''), suggestions: (r.suggestions || []).map(s => matchCase(t.text, s)) });
      }
    });
    if (opts.context !== false && DICT) {
      // chữ không dấu bị coi là "nước ngoài": nếu sửa nhẹ thành từ ghép có nghĩa với chữ bên cạnh thì báo lỗi
      tokens.forEach((t, i) => {
        if (flagged.has(i) || !/^[a-z]+$/i.test(t.text) || t.text.length > 7 || issues.some(x => x.start < t.end && t.start < x.end)) return;
        const r = checkWord(t.text, opts);
        if (!r.foreign || ignore.has(t.text.toLowerCase())) return;
        const d = decompose(t.text);
        const sp = re2 => re2 && /^[ \t\u00a0]+$/.test(re2);
        const L = i > 0 && sp(norm.slice(tokens[i - 1].end, t.start)) ? canon(tokens[i - 1].text) : null;
        const R = i + 1 < tokens.length && sp(norm.slice(t.end, tokens[i + 1].start)) ? canon(tokens[i + 1].text) : null;
        if (!L && !R) return;
        const hit = suggest(d.base, d.tone, opts.style === 'new' ? 'new' : 'old', 12).filter(w => { const c = canon(w); return c && ((L && DICT.has(L + ' ' + c)) || (R && DICT.has(c + ' ' + R))); });
        if (hit.length) issues.push({ start: t.start, end: t.end, text: t.text, kind: 'Chính tả', message: 'Không phải âm tiết tiếng Việt; theo các chữ xung quanh có thể là "' + hit[0] + '".', suggestions: hit.slice(0, 4).map(w => matchCase(t.text, w)) });
      });
      const fl = new Set(flagged);
      tokens.forEach((t, k) => { if (issues.some(x => x.start < t.end && t.start < x.end)) fl.add(k); });
      for (const c of checkContext(norm, tokens, fl, opts.style)) if (!ignore.has(c.text.toLowerCase())) issues.push(c);
    }
    if (opts.punct !== false) {
      const at = new Set(issues.map(i => i.start));
      const ps = checkPunct(norm, tokens, at).filter(p => !ignore.has('#' + p.kind + '|' + p.text.toLowerCase()));
      // tránh chồng lấn
      for (const p of ps) if (!inSkip(p.start, p.end) && !issues.some(i => p.start < i.end && i.start < p.end)) issues.push(p);
    }
    for (const i of issues) i.suggestions = [...new Set((i.suggestions || []).map(x => x.normalize('NFC')))].filter(x => x !== i.text || x === '');
    issues.sort((a, b) => a.start - b.start || a.end - b.end);
    const res = [];
    for (const i of issues) if (!res.length || i.start >= res[res.length - 1].end) res.push(i);
    return res;
  }

  const api = { loadDict, checkText, checkWord, analyze, decompose, render, suggest, decodeTelex, decodeVNI, matchCase };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VNSpell = api;
  if (root.VN_DICT_TEXT) loadDict(root.VN_DICT_TEXT);
})(typeof window !== 'undefined' ? window : globalThis);

