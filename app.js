/* ===== 먼작귀 스타일 가계부 + 무지출 도장판 =====
   저장: 이 브라우저 localStorage (moneybook.v1) 뿐. 서버 없음. */
(function () {
  'use strict';

  var LS_KEY = 'moneybook.v1';
  var CATEGORIES = ['식비', '카페', '교통', '생활/마트', '쇼핑', '의료/건강', '교육/아이', '기타'];
  var CARD_IMAGES = ['assets/card1.jpg', 'assets/card2.jpg', 'assets/card3.jpg', 'assets/card4.jpg'];
  var PALETTE = ['#f2b53c', '#9b7bd4', '#3ec9a7', '#7ab8e8', '#ef7fa8', '#8bc34a', '#e9774e', '#5fb4b0'];
  var STAMPS = {
    0: { img: 'assets/stamp-0.jpg', label: '0원' },
    1: { img: 'assets/stamp-1.jpg', label: '1만원 이하' },
    3: { img: 'assets/stamp-3.jpg', label: '3만원 이하' },
    4: { img: 'assets/stamp-4.jpg', label: '3만원 이상' }
  };
  var DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

  var $ = function (id) { return document.getElementById(id); };
  var modalLayer = $('modalLayer');

  /* ---------- 상태 ---------- */
  var state, view;

  function uid() {
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dateStr(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function todayParts() {
    var d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
  }
  function todayStr() { var t = todayParts(); return dateStr(t.y, t.m, t.d); }
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
  function weekdayOf(y, m, d) { return new Date(y, m - 1, d).getDay(); }
  function isDateStr(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function compact(n) {
    n = Number(n || 0);
    if (!n) return '0원';
    if (n >= 10000) {
      var v = n / 10000;
      var s = v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
      return s + '만';
    }
    return fmt(n) + '원';
  }

  function defaultState() {
    return {
      version: 1,
      meta: { startDate: todayStr() },   // 이 브라우저에서 가계부를 처음 연 날
      methods: [
        { id: 'm1', name: 'BC카드', color: '#f2b53c', image: CARD_IMAGES[0] },
        { id: 'm2', name: '현대카드', color: '#9b7bd4', image: CARD_IMAGES[1] },
        { id: 'm3', name: 'KB카드', color: '#ef7fa8', image: CARD_IMAGES[2] },
        { id: 'm4', name: '현금·페이', color: '#7bc47f', image: CARD_IMAGES[3] }
      ],
      entries: []
    };
  }

  function normalize(raw) {
    var out = defaultState();
    if (!raw || typeof raw !== 'object') return out;

    /* meta.startDate(처음 연 날)는 없던 예전 데이터에도 자동으로 채워요.
       없으면 defaultState() 값(오늘)이 들어가고, 아래에서 가장 이른 기록 날짜를 따로 봐요. */
    if (raw.meta && isDateStr(raw.meta.startDate)) out.meta.startDate = raw.meta.startDate;

    if (Array.isArray(raw.methods) && raw.methods.length) {
      out.methods = raw.methods.filter(function (m) { return m && m.id; }).map(function (m, i) {
        return {
          id: String(m.id),
          name: String(m.name || '결제수단').slice(0, 12),
          color: /^#[0-9a-f]{6}$/i.test(String(m.color || '')) ? m.color : PALETTE[i % PALETTE.length],
          image: CARD_IMAGES.indexOf(m.image) >= 0 ? m.image : CARD_IMAGES[i % CARD_IMAGES.length]
        };
      });
      if (!out.methods.length) out.methods = defaultState().methods;
    }

    if (Array.isArray(raw.entries)) {
      out.entries = raw.entries.filter(function (e) {
        return e && typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date);
      }).map(function (e) {
        return {
          id: e.id ? String(e.id) : uid(),
          date: e.date,
          amount: Math.max(0, Math.round(Number(e.amount) || 0)),
          methodId: e.methodId ? String(e.methodId) : out.methods[0].id,
          category: CATEGORIES.indexOf(e.category) >= 0 ? e.category : '기타',
          memo: String(e.memo || '').slice(0, 60),
          createdAt: Number(e.createdAt) > 0 ? Number(e.createdAt) : new Date(e.date + 'T12:00:00').getTime(),
          updatedAt: Number(e.updatedAt) > 0 ? Number(e.updatedAt) : 0
        };
      });
    }

    var ids = out.methods.map(function (m) { return m.id; });
    out.entries.forEach(function (e) { if (ids.indexOf(e.methodId) < 0) e.methodId = ids[0]; });
    return out;
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(LS_KEY); } catch (e) { raw = null; }
    var parsed = null;
    if (raw) { try { parsed = JSON.parse(raw); } catch (e) { parsed = null; } }
    state = normalize(parsed);
    /* 처음 연 날짜가 비어 있던 기존 데이터는 지금 값을 만들어 저장해 둬요. */
    if (!parsed || !parsed.meta || !isDateStr(parsed.meta.startDate)) save();
  }

  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      toast('저장하지 못했어요 (브라우저 저장 공간 확인)');
      return false;
    }
  }

  /* ---------- 계산 ---------- */
  function entriesOfMonth(y, m) {
    var pre = y + '-' + pad(m) + '-';
    return state.entries.filter(function (e) { return e.date.indexOf(pre) === 0; });
  }
  function sumOf(list) {
    return list.reduce(function (a, e) { return a + e.amount; }, 0);
  }
  function totalsByMethod(list) {
    var t = {};
    state.methods.forEach(function (m) { t[m.id] = { amount: 0, count: 0 }; });
    list.forEach(function (e) {
      if (!t[e.methodId]) t[e.methodId] = { amount: 0, count: 0 };
      t[e.methodId].amount += e.amount;
      t[e.methodId].count += 1;
    });
    return t;
  }
  function totalsByCategory(list) {
    var t = {};
    CATEGORIES.forEach(function (c) { t[c] = { amount: 0, count: 0 }; });
    list.forEach(function (e) {
      if (!t[e.category]) t[e.category] = { amount: 0, count: 0 };
      t[e.category].amount += e.amount;
      t[e.category].count += 1;
    });
    return t;
  }
  function totalsByDay(list) {
    var t = {};
    list.forEach(function (e) { t[e.date] = (t[e.date] || 0) + e.amount; });
    return t;
  }
  function tierOf(amount) {
    if (amount <= 0) return 0;
    if (amount <= 10000) return 1;
    if (amount <= 30000) return 3;
    return 4;
  }

  /* 무지출 집계 규칙 — 요약과 도장판이 이 함수 하나를 같이 써요.
     ① 그날이 '집계 시작일'부터 오늘까지 안에 있고
     ② 그날 기록 합계가 0원(기록 없음 포함)이면 무지출 데이.
     오늘도 '지금까지 쓴 게 없으면' 무지출 데이로 세고, 도장판 오늘 칸에도 0원 도장이 찍혀요.
     집계 시작일 = min(앱을 처음 연 날 state.meta.startDate, 가장 이른 기록 날짜, 오늘)
     → 가계부를 쓰기 전 날짜는 무지출로도, 도장으로도 세지 않아요. */
  function earliestEntryDate() {
    var first = null;
    state.entries.forEach(function (e) { if (!first || e.date < first) first = e.date; });
    return first;
  }
  function countStartStr() {
    var t = todayStr();
    var start = (state.meta && isDateStr(state.meta.startDate)) ? state.meta.startDate : t;
    if (start > t) start = t;                 // 기기 날짜가 뒤로 갔을 때도 오늘까지만
    var first = earliestEntryDate();
    if (first && first < start) start = first; // 첫 기록이 시작일보다 이르면 그 날부터
    return start;
  }

  /* 그 달에서 집계 시작일~오늘 안에 '무지출(0원)로 지나간 날' 수 — 도장판과 같은 기준 */
  function zeroDays(countedList, y, m) {
    var totals = totalsByDay(countedList);
    var t = todayParts();
    var dim = daysInMonth(y, m);
    var start = countStartStr();
    var last = 0;
    if (y < t.y || (y === t.y && m < t.m)) last = dim;
    else if (y === t.y && m === t.m) last = Math.min(t.d, dim);
    var n = 0;
    for (var d = 1; d <= last; d++) {
      var ds = dateStr(y, m, d);
      if (ds < start) continue;
      if (!totals[ds]) n++;
    }
    return n;
  }
  function todayAddedCount(y, m) {
    var t = todayStr(), n = 0;
    var pre = y + '-' + pad(m) + '-';
    state.entries.forEach(function (e) {
      if (e.date.indexOf(pre) !== 0) return;
      var d = new Date(e.createdAt);
      if (dateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()) === t) n++;
    });
    return n;
  }
  function methodById(id) {
    for (var i = 0; i < state.methods.length; i++) if (state.methods[i].id === id) return state.methods[i];
    return state.methods[0];
  }
  function filteredEntries() {
    var list = entriesOfMonth(view.y, view.m);
    if (view.filter !== 'all') list = list.filter(function (e) { return e.methodId === view.filter; });
    return list;
  }
  function isPastMonth() {
    var t = todayParts();
    return view.y < t.y || (view.y === t.y && view.m < t.m);
  }
  function isCurrentMonth() {
    var t = todayParts();
    return view.y === t.y && view.m === t.m;
  }

  /* ---------- 헤더 ---------- */
  function shiftMonth(y, m, delta) {
    var d = new Date(y, m - 1 + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  }

  function renderHeader() {
    $('ymLabel').textContent = view.y + '.' + pad(view.m);
    var opts = [shiftMonth(view.y, view.m, -1), { y: view.y, m: view.m }, shiftMonth(view.y, view.m, 1)];
    $('monthChips').innerHTML = opts.map(function (o) {
      var sel = (o.y === view.y && o.m === view.m) ? ' sel' : '';
      return '<button type="button" class="mchip' + sel + '" data-y="' + o.y + '" data-m="' + o.m + '">' + o.m + '월</button>';
    }).join('');
    $('btnToday').hidden = isCurrentMonth();
  }

  /* ---------- 요약 ---------- */
  function renderSummary() {
    var filtered = filteredEntries();
    var total = sumOf(filtered);
    var monthAll = entriesOfMonth(view.y, view.m);
    var totalAll = sumOf(monthAll);
    var z = zeroDays(monthAll, view.y, view.m);
    var added = todayAddedCount(view.y, view.m);

    var label = (view.filter === 'all')
      ? view.m + '월 순지출'
      : esc(methodById(view.filter).name) + ' 순지출';

    var mt = totalsByMethod(monthAll);
    var parts = state.methods.slice().sort(function (a, b) {
      return mt[b.id].amount - mt[a.id].amount;
    }).map(function (m) {
      var v = mt[m.id].amount;
      return '<span class="' + (v ? '' : 'zero') + '">' + esc(m.name) + ' ' + compact(v) + '</span>';
    });

    $('summary').innerHTML =
      '<div class="sum-top">' +
        '<img class="sum-ill" src="assets/summary.jpg" alt="가계부 요약 일러스트">' +
        '<div class="sum-stats">' +
          '<div class="stat amount"><span class="k">' + label + '</span><span class="v">' + fmt(total) + '원</span></div>' +
          '<div class="stat"><span class="k">무지출 데이</span><span class="v heart"><span class="h">♥</span> ' + z + '일</span></div>' +
          '<div class="stat"><span class="k" title="오늘 새로 추가한 기록">추가 기록</span><span class="v">' + added + '건</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="sum-methods" title="' + esc(state.methods.map(function (m) { return m.name + ' ' + fmt(mt[m.id].amount) + '원'; }).join(' · ')) + '">' +
        (state.methods.length ? parts.join(' · ') : '결제수단을 추가해 주세요') +
      '</div>';

    $('summary').setAttribute('data-total', String(totalAll));
  }

  /* ---------- 필터 칩 ---------- */
  function renderFilters() {
    var html = '<button type="button" class="fchip' + (view.filter === 'all' ? ' sel' : '') + '" data-filter="all">한눈에</button>';
    state.methods.forEach(function (m) {
      html += '<button type="button" class="fchip' + (view.filter === m.id ? ' sel' : '') + '" data-filter="' + esc(m.id) + '">' +
        '<span class="fdot" style="background:' + esc(m.color) + '"></span>' + esc(m.name) + '</button>';
    });
    $('filters').innerHTML = html;
  }

  /* ---------- 마감 배너 ---------- */
  function renderBanner() {
    var total = sumOf(filteredEntries());
    var who = (view.filter === 'all') ? '' : ' · ' + methodById(view.filter).name;
    var txt = isPastMonth()
      ? view.m + '월 총 실지출 ' + fmt(total) + '원 마감! 8대 카테고리별 내역 확인해요'
      : view.m + '월 총 실지출 ' + fmt(total) + '원! 8대 카테고리별 내역 확인해요';
    $('banner').innerHTML =
      '<img src="assets/banner.jpg" alt="">' +
      '<span class="txt">' + esc(txt + who) + '</span>';
  }

  /* ---------- 결제수단 카드 ---------- */
  function renderGrid() {
    var monthAll = entriesOfMonth(view.y, view.m);
    var mt = totalsByMethod(monthAll);
    var max = 0;
    state.methods.forEach(function (m) { if (mt[m.id].amount > max) max = mt[m.id].amount; });

    var html = state.methods.map(function (m) {
      var info = mt[m.id];
      var ct = totalsByCategory(monthAll.filter(function (e) { return e.methodId === m.id; }));
      var tops = CATEGORIES.filter(function (c) { return ct[c].amount > 0; })
        .sort(function (a, b) { return ct[b].amount - ct[a].amount; }).slice(0, 3);
      var sub = tops.length ? tops.join('·') : (info.count ? '기타' : '아직 기록 없음');
      var pct = max > 0 ? (info.amount / max) * 100 : 0;
      if (info.amount > 0 && pct < 5) pct = 5;
      var dim = (view.filter !== 'all' && view.filter !== m.id) ? ' dim' : '';
      return '<article class="card pcard' + dim + '" data-method="' + esc(m.id) + '" role="button" tabindex="0" aria-label="' + esc(m.name) + ' 내역 보기">' +
          '<img class="thumb" src="' + esc(m.image) + '" alt="" loading="lazy">' +
          '<div class="body">' +
            '<div class="name"><span class="fdot" style="background:' + esc(m.color) + '"></span>' +
              '<span class="nm">' + esc(m.name) + '</span><span class="cnt">' + info.count + '건</span></div>' +
            '<div class="amt">' + fmt(info.amount) + '원</div>' +
            '<div class="bar"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
            '<div class="sub">' + esc(sub) + '</div>' +
          '</div>' +
        '</article>';
    }).join('');

    if (!entriesOfMonth(view.y, view.m).length) {
      html = '<div class="card empty-hint" style="grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:10px 12px">' +
          '<img src="assets/empty.jpg" alt="" style="width:56px;height:56px;border-radius:14px;border:2px solid #3d2828;object-fit:cover;flex:0 0 auto">' +
          '<div style="font-size:12px;font-weight:700;color:#6d5353;line-height:1.5">' + view.m + '월 기록이 아직 없어요.<br>' +
          '<b>+ 기록</b>을 눌러 첫 지출을 남겨보세요!</div>' +
        '</div>' + html;
    }
    $('grid').innerHTML = html;
  }

  /* ---------- 선택한 결제수단 내역 ---------- */
  function renderEntryList() {
    var box = $('entryList');
    if (view.filter === 'all') { box.hidden = true; box.innerHTML = ''; return; }
    var m = methodById(view.filter);
    var list = filteredEntries().slice().sort(function (a, b) {
      return a.date === b.date ? a.createdAt - b.createdAt : (a.date < b.date ? -1 : 1);
    });
    var rows = list.map(function (e) {
      var d = e.date.slice(5).replace('-', '/');
      return '<button type="button" class="lrow" data-edit="' + esc(e.id) + '">' +
          '<span class="d">' + d + '</span>' +
          '<span class="cat">' + esc(e.category) + '</span>' +
          '<span class="memo">' + esc(e.memo || e.category) + '</span>' +
          '<span class="amt">' + fmt(e.amount) + '원</span>' +
        '</button>';
    }).join('');
    box.hidden = false;
    box.innerHTML =
      '<div class="list-head"><span class="fdot" style="background:' + esc(m.color) + '"></span>' + esc(m.name) +
        ' · ' + view.m + '월 내역<span class="c">' + list.length + '건 · ' + fmt(sumOf(list)) + '원</span></div>' +
      (list.length ? rows : '<div class="list-empty">이 결제수단의 ' + view.m + '월 기록이 없어요</div>');
  }

  /* ---------- 무지출 도장판 ---------- */
  function renderBoard() {
    var y = view.y, m = view.m;
    var list = entriesOfMonth(y, m);
    var totals = totalsByDay(list);
    var dim = daysInMonth(y, m);
    var firstDow = weekdayOf(y, m, 1);
    var t = todayParts();
    var tStr = dateStr(t.y, t.m, t.d);
    var start = countStartStr();   // 이 날 전에는 도장을 찍지 않아요 (요약의 무지출 데이와 같은 기준)

    var cells = '';
    for (var b = 0; b < firstDow; b++) cells += '<div></div>';

    for (var d = 1; d <= dim; d++) {
      var ds = dateStr(y, m, d);
      var dow = (firstDow + d - 1) % 7;
      var cls = 'day' + (dow === 0 ? ' sun' : '') + (dow === 6 ? ' sat' : '') +
        (ds === tStr ? ' today' : '') + (ds < start ? ' pre' : '');
      var stamp;
      if (ds <= tStr && ds >= start) {
        var tier = tierOf(totals[ds] || 0);
        stamp = '<span class="stampbox"><img src="' + STAMPS[tier].img + '" alt="' + STAMPS[tier].label + '" loading="lazy"></span>';
      } else {
        stamp = '<span class="stampbox none"></span>';
      }
      cells += '<button type="button" class="' + cls + '" data-date="' + ds + '" aria-label="' + (m) + '월 ' + d + '일 내역">' +
          '<span class="dnum">' + d + '</span>' + stamp + '</button>';
    }

    var legend = [0, 1, 3, 4].map(function (k) {
      return '<span><img src="' + STAMPS[k].img + '" alt="">' + STAMPS[k].label + '</span>';
    }).join('');

    $('board').innerHTML =
      '<div class="board-head"><span class="board-title">📅 ' + m + '월 무지출 도장판</span>' +
        '<span class="board-hint">날짜 콕 눌러보기</span></div>' +
      '<div class="week"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="sat">토</span></div>' +
      '<div class="days">' + cells + '</div>' +
      '<div class="legend">' + legend + '</div>';
  }

  function render() {
    renderHeader();
    renderSummary();
    renderFilters();
    renderBanner();
    renderGrid();
    renderEntryList();
    renderBoard();
  }

  /* ---------- 모달 공통 ---------- */
  function openSheet(inner) {
    closeSheet();
    var wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + inner + '</div>';
    modalLayer.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    wrap.addEventListener('click', function (ev) {
      if (ev.target === wrap || (ev.target.closest && ev.target.closest('[data-close]'))) closeSheet();
    });
    return wrap;
  }
  function closeSheet() {
    modalLayer.innerHTML = '';
    document.body.style.overflow = '';
  }
  function headHtml(title) {
    return '<div class="m-head"><div class="m-title">' + esc(title) + '</div>' +
      '<button type="button" class="m-close" data-close aria-label="닫기">✕</button></div>';
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------- 기록 추가/수정 ---------- */
  function defaultDate() {
    if (isCurrentMonth()) return todayStr();
    return dateStr(view.y, view.m, 1);
  }

  function openRecordModal(entryId, presetDate) {
    var entry = entryId ? state.entries.filter(function (e) { return e.id === entryId; })[0] : null;
    var isEdit = !!entry;
    var date = entry ? entry.date : (presetDate || defaultDate());
    var amount = entry ? entry.amount : '';
    var methodId = entry ? entry.methodId : (view.filter !== 'all' ? view.filter : state.methods[0].id);
    var category = entry ? entry.category : '식비';
    var memo = entry ? entry.memo : '';

    var mOpts = state.methods.map(function (m) {
      return '<option value="' + esc(m.id) + '"' + (m.id === methodId ? ' selected' : '') + '>' + esc(m.name) + '</option>';
    }).join('');
    var cOpts = CATEGORIES.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === category ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');

    var wrap = openSheet(
      headHtml(isEdit ? '기록 수정' : '기록 추가') +
      '<div class="field"><label for="fAmount">금액</label>' +
        '<input class="ip money" id="fAmount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (amount ? fmt(amount) : '') + '"></div>' +
      '<div class="row2">' +
        '<div class="field"><label for="fDate">날짜</label><input class="ip" id="fDate" type="date" value="' + esc(date) + '"></div>' +
        '<div class="field"><label for="fMethod">결제수단</label><select class="ip" id="fMethod">' + mOpts + '</select></div>' +
      '</div>' +
      '<div class="field"><label for="fCat">카테고리</label><select class="ip" id="fCat">' + cOpts + '</select></div>' +
      '<div class="field"><label for="fMemo">내용</label>' +
        '<input class="ip" id="fMemo" type="text" maxlength="60" autocomplete="off" placeholder="예) 점심 김치찌개" value="' + esc(memo) + '"></div>' +
      '<div class="m-actions">' +
        (isEdit ? '<button type="button" class="btn danger" data-del>삭제</button>' : '') +
        '<button type="button" class="btn ghost" data-close>취소</button>' +
        '<button type="button" class="btn primary grow" data-save>' + (isEdit ? '수정 저장' : '저장') + '</button>' +
      '</div>'
    );

    var amountEl = wrap.querySelector('#fAmount');
    amountEl.addEventListener('input', function () {
      var digits = this.value.replace(/[^\d]/g, '');
      this.value = digits ? fmt(Number(digits)) : '';
    });
    setTimeout(function () { amountEl.focus(); }, 60);

    wrap.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest('[data-close]')) { closeSheet(); return; }
      if (t.closest('[data-save]')) {
        var digits = (wrap.querySelector('#fAmount').value || '').replace(/[^\d]/g, '');
        var amt = Number(digits);
        var d = wrap.querySelector('#fDate').value;
        if (!d) { toast('날짜를 골라 주세요'); return; }
        if (!amt) { toast('금액을 입력해 주세요'); return; }
        var mid = wrap.querySelector('#fMethod').value;
        var cat = wrap.querySelector('#fCat').value;
        var memoV = wrap.querySelector('#fMemo').value.trim().slice(0, 60);
        if (isEdit) {
          entry.amount = amt; entry.date = d; entry.methodId = mid; entry.category = cat;
          entry.memo = memoV; entry.updatedAt = Date.now();
        } else {
          state.entries.push({
            id: uid(), date: d, amount: amt, methodId: mid, category: cat, memo: memoV,
            createdAt: Date.now(), updatedAt: 0
          });
        }
        save();
        var parts = d.split('-');
        view.y = Number(parts[0]); view.m = Number(parts[1]);
        closeSheet();
        render();
        toast(isEdit ? '수정했어요' : '기록을 추가했어요');
        return;
      }
      if (t.closest('[data-del]')) {
        if (window.confirm('이 기록을 삭제할까요?')) {
          state.entries = state.entries.filter(function (e) { return e.id !== entry.id; });
          save(); closeSheet(); render(); toast('삭제했어요');
        }
      }
    });
  }

  /* ---------- 날짜 상세 ---------- */
  function openDayModal(ds) {
    var parts = ds.split('-');
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    var dow = DAY_NAMES[weekdayOf(y, m, d)];
    var list = state.entries.filter(function (e) { return e.date === ds; })
      .sort(function (a, b) { return a.createdAt - b.createdAt; });
    var total = sumOf(list);

    var rows = list.length ? list.map(function (e) {
      var mm = methodById(e.methodId);
      return '<button type="button" class="lrow" data-edit="' + esc(e.id) + '">' +
          '<span class="cat">' + esc(e.category) + '</span>' +
          '<span class="memo">' + esc(e.memo || e.category) + '<br><span style="font-size:10.5px;color:#8a6b6b">' +
            '<span class="fdot" style="background:' + esc(mm.color) + ';vertical-align:0"></span> ' + esc(mm.name) + '</span></span>' +
          '<span class="amt">' + fmt(e.amount) + '원</span>' +
        '</button>';
    }).join('') : '<div class="list-empty">' +
      (ds < countStartStr() ? '가계부를 쓰기 전 날이에요'
        : ds > todayStr() ? '아직 오지 않은 날이에요'
        : '이 날은 기록이 없어요<br>0원, 무지출 데이 🌱') + '</div>';

    var wrap = openSheet(
      headHtml(m + '월 ' + d + '일 (' + dow + ')') +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin:-4px 0 8px;font-size:12.5px;font-weight:800;color:#6d5353">' +
        '<span>' + list.length + '건</span><span>합계 ' + fmt(total) + '원</span></div>' +
      '<div>' + rows + '</div>' +
      '<div class="m-actions"><button type="button" class="btn ghost" data-close>닫기</button>' +
        '<button type="button" class="btn primary grow" data-add>+ 이 날 기록 추가</button></div>'
    );

    wrap.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest('[data-close]')) { closeSheet(); return; }
      if (t.closest('[data-add]')) { openRecordModal(null, ds); return; }
      var row = t.closest('[data-edit]');
      if (row) openRecordModal(row.getAttribute('data-edit'), ds);
    });
  }

  /* ---------- 8대 카테고리 ---------- */
  function openCategoryModal() {
    var list = filteredEntries();
    var ct = totalsByCategory(list);
    var total = sumOf(list);
    var max = 0;
    CATEGORIES.forEach(function (c) { if (ct[c].amount > max) max = ct[c].amount; });

    var rows = CATEGORIES.map(function (c) {
      var info = ct[c];
      var pct = max > 0 ? (info.amount / max) * 100 : 0;
      return '<div class="catrow"><span class="cname">' + esc(c) + '</span>' +
        '<span class="cbar"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
        '<span class="camt">' + fmt(info.amount) + '원</span>' +
        '<span class="ccnt">' + (info.count ? info.count + '건' : '-') + '</span></div>';
    }).join('');

    openSheet(
      headHtml(view.m + '월 8대 카테고리별 내역') +
      '<div style="font-size:11.5px;font-weight:700;color:#8a6b6b;margin:-4px 0 8px">' +
        (view.filter === 'all' ? '한눈에 · 전체 결제수단' : esc(methodById(view.filter).name) + ' 기준') + '</div>' +
      rows +
      '<div class="cat-total"><span>총 실지출</span><span>' + fmt(total) + '원</span></div>' +
      '<div class="m-actions"><button type="button" class="btn ghost" data-close>닫기</button></div>'
    );
  }

  /* ---------- 설정 ---------- */
  function settingsHtml() {
    var mrows = state.methods.map(function (m, i) {
      return '<div class="mrow" data-mid="' + esc(m.id) + '">' +
          '<input type="color" value="' + esc(m.color) + '" data-color aria-label="색상">' +
          '<input class="ip" type="text" maxlength="12" value="' + esc(m.name) + '" data-name aria-label="결제수단 이름">' +
          '<button type="button" class="mdel" data-remove aria-label="삭제">✕</button>' +
        '</div>';
    }).join('');

    return headHtml('⚙️ 설정') +
      '<div class="sec-title">결제수단 (' + state.methods.length + '개)</div>' +
      mrows +
      '<button type="button" class="mini-btn" data-addmethod>+ 결제수단 추가</button>' +
      '<p class="note">이름은 12자까지. 색은 요약·필터 칩과 카드 점에 쓰여요. 이미지는 순서대로 붙어요.</p>' +

      '<div class="sec-title">데이터 (이 브라우저에만 저장)</div>' +
      '<div style="display:flex;gap:7px;flex-wrap:wrap">' +
        '<button type="button" class="mini-btn" data-export>⤓ JSON 내보내기</button>' +
        '<button type="button" class="mini-btn" data-import>⤒ JSON 가져오기</button>' +
        '<input type="file" accept="application/json,.json" id="importFile" hidden>' +
      '</div>' +
      '<p class="note">내보낸 파일은 백업용이에요. 다른 기기나 브라우저에서 가져오면 그대로 복원돼요.</p>' +
      (state.entries.length ? '<div style="margin-top:10px"><button type="button" class="mini-btn" data-clear style="border-color:#d94a72;color:#d94a72">모든 기록 삭제 (' + state.entries.length + '건)</button></div>' : '') +
      '<div class="m-actions"><button type="button" class="btn ghost" data-close>닫기</button></div>';
  }

  function openSettings() {
    var wrap = openSheet(settingsHtml());

    wrap.addEventListener('input', function (ev) {
      var row = ev.target.closest('[data-mid]');
      if (!row) return;
      var m = methodById(row.getAttribute('data-mid'));
      if (ev.target.hasAttribute('data-name')) {
        m.name = ev.target.value.slice(0, 12) || '결제수단';
        save(); render();
      } else if (ev.target.hasAttribute('data-color')) {
        m.color = ev.target.value;
        save(); render(); renderFilters();
      }
    });

    wrap.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest('[data-close]')) { closeSheet(); return; }

      if (t.closest('[data-addmethod]')) {
        if (state.methods.length >= 8) { toast('결제수단은 8개까지예요'); return; }
        var i = state.methods.length;
        state.methods.push({
          id: 'm' + Date.now().toString(36),
          name: '새 결제수단',
          color: PALETTE[i % PALETTE.length],
          image: CARD_IMAGES[i % CARD_IMAGES.length]
        });
        save(); render(); openSettings(); toast('결제수단을 추가했어요');
        return;
      }

      var row = t.closest('[data-mid]');
      if (row && t.closest('[data-remove]')) {
        var mid = row.getAttribute('data-mid');
        if (state.methods.length <= 1) { toast('결제수단은 1개 이상 필요해요'); return; }
        var mine = state.entries.filter(function (e) { return e.methodId === mid; });
        var fallback = state.methods.filter(function (m) { return m.id !== mid; })[0];
        var msg = mine.length
          ? '이 결제수단의 기록 ' + mine.length + '건은 「' + fallback.name + '」로 옮겨져요. 삭제할까요?'
          : '이 결제수단을 삭제할까요?';
        if (!window.confirm(msg)) return;
        mine.forEach(function (e) { e.methodId = fallback.id; });
        state.methods = state.methods.filter(function (m) { return m.id !== mid; });
        if (view.filter === mid) view.filter = 'all';
        save(); render(); openSettings(); toast('결제수단을 삭제했어요');
        return;
      }

      if (t.closest('[data-export]')) { exportJson(); return; }
      if (t.closest('[data-import]')) { var f = wrap.querySelector('#importFile'); if (f) f.click(); return; }
      if (t.closest('[data-clear]')) {
        if (!window.confirm('모든 기록(' + state.entries.length + '건)을 지울까요? 되돌릴 수 없어요.')) return;
        state.entries = [];
        state.meta.startDate = todayStr();   // 기록을 모두 지웠으니 무지출 집계도 오늘부터 다시
        save(); render(); openSettings(); toast('모든 기록을 지웠어요');
      }
    });

    var fileEl = wrap.querySelector('#importFile');
    if (fileEl) {
      fileEl.addEventListener('change', function () {
        var f = fileEl.files && fileEl.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          var data = null;
          try { data = JSON.parse(String(reader.result)); } catch (e) { data = null; }
          if (!data || typeof data !== 'object') { toast('JSON 파일을 읽지 못했어요'); return; }
          var incoming = normalize(data);
          var cnt = incoming.entries.length;
          if (!window.confirm('기록 ' + cnt + '건, 결제수단 ' + incoming.methods.length + '개를 가져올까요?\n지금 이 브라우저의 데이터는 교체돼요.')) return;
          state = incoming;
          if (view.filter !== 'all' && !state.methods.some(function (m) { return m.id === view.filter; })) view.filter = 'all';
          save(); closeSheet(); render(); toast(cnt + '건을 가져왔어요');
        };
        reader.readAsText(f);
      });
    }
  }

  function exportJson() {
    var payload = {
      app: 'money-book',
      version: 1,
      exportedAt: new Date().toISOString(),
      meta: state.meta,
      methods: state.methods,
      entries: state.entries
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'money-book-' + todayStr() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('JSON 파일로 내보냈어요');
  }

  /* ---------- 이벤트 ---------- */
  function bind() {
    $('btnAdd').addEventListener('click', function () { openRecordModal(null, null); });
    $('btnSettings').addEventListener('click', openSettings);
    $('btnPrev').addEventListener('click', function () {
      var o = shiftMonth(view.y, view.m, -1); view.y = o.y; view.m = o.m; render();
    });
    $('btnNext').addEventListener('click', function () {
      var o = shiftMonth(view.y, view.m, 1); view.y = o.y; view.m = o.m; render();
    });
    $('btnToday').addEventListener('click', function () {
      var t = todayParts(); view.y = t.y; view.m = t.m; render();
    });

    $('monthChips').addEventListener('click', function (ev) {
      var b = ev.target.closest('.mchip');
      if (!b) return;
      view.y = Number(b.getAttribute('data-y'));
      view.m = Number(b.getAttribute('data-m'));
      render();
    });

    $('filters').addEventListener('click', function (ev) {
      var b = ev.target.closest('.fchip');
      if (!b) return;
      view.filter = b.getAttribute('data-filter');
      render();
    });

    $('banner').addEventListener('click', openCategoryModal);

    $('grid').addEventListener('click', function (ev) {
      var card = ev.target.closest('.pcard');
      if (!card) return;
      var mid = card.getAttribute('data-method');
      view.filter = (view.filter === mid) ? 'all' : mid;
      render();
    });
    $('grid').addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var card = ev.target.closest('.pcard');
      if (!card) return;
      ev.preventDefault();
      card.click();
    });

    $('entryList').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-edit]');
      if (b) openRecordModal(b.getAttribute('data-edit'), null);
    });

    $('board').addEventListener('click', function (ev) {
      var b = ev.target.closest('.day');
      if (b) openDayModal(b.getAttribute('data-date'));
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeSheet();
    });
  }

  /* ---------- 시작 ---------- */
  function start() {
    load();
    var t = todayParts();
    view = { y: t.y, m: t.m, filter: 'all' };
    bind();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
