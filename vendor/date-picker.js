"use strict";
/*
 * 공용 날짜 선택기 — window.DatePicker
 *
 *  날짜는 키보드로 치지 않고 달력을 눌러 고른다(원장 상시 규칙). 시간은 TimeLinePicker(시간선)를 쓴다.
 *  출석부(attendance-pane)의 calHTML 과 같은 모양이지만, 그쪽은 그 팬 안에만 있어 재사용이 안 된다.
 *  이 파일은 어느 화면에서나 쓸 수 있게 CSS(.dpk*)를 자기가 들고 다닌다.
 *
 *  쓰는 법:
 *    var dp = DatePicker.mount(hostEl, { value:"2026-08-01", min:"2026-07-01", allowClear:true,
 *                                        clearLabel:"안 정함", onPick:function(v){} });
 *    dp.get()   → "YYYY-MM-DD" 또는 null
 *    dp.set(v)  → 값 바꾸기(달도 따라 이동)
 */
(function () {
  var W = ["일", "월", "화", "수", "목", "금", "토"];
  var styled = false;

  var STYLE = "<style>" +
    ".dpk{border:1px solid var(--line);border-radius:12px;padding:10px 12px 12px;background:var(--bg);}" +
    ".dpkhead{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;}" +
    ".dpkhead .lb{font-size:13.5px;font-weight:800;}" +
    ".dpknav{width:28px;height:28px;border:1px solid var(--line);background:var(--panel);color:var(--text);" +
      "border-radius:8px;cursor:pointer;font-family:inherit;font-size:14px;line-height:1;padding:0;}" +
    ".dpknav:hover{border-color:var(--accent);color:var(--accent);}" +
    ".dpkgrid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;}" +
    ".dpkw{text-align:center;font-size:11px;font-weight:800;color:var(--muted);padding:2px 0 4px;}" +
    ".dpkw.sun{color:var(--danger);}" +
    ".dpkd{aspect-ratio:1/1;min-height:30px;display:flex;align-items:center;justify-content:center;" +
      "border:1px solid transparent;border-radius:8px;background:transparent;color:var(--text);" +
      "font-size:13px;font-family:inherit;cursor:pointer;padding:0;}" +
    ".dpkd:hover:not(:disabled){border-color:var(--accent);}" +
    ".dpkd.sun{color:var(--danger);}" +
    ".dpkd.today{font-weight:800;text-decoration:underline;}" +
    ".dpkd.sel{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:800;}" +
    ".dpkd:disabled{opacity:.25;cursor:default;}" +
    ".dpkd.empty{visibility:hidden;cursor:default;}" +
    ".dpkfoot{display:flex;align-items:center;gap:8px;margin-top:9px;}" +
    ".dpkpick{font-size:12.5px;font-weight:700;color:var(--accent);}" +
    ".dpkpick.none{color:var(--muted);font-weight:600;}" +
    ".dpkclear{margin-left:auto;border:1px solid var(--line);background:var(--panel);color:var(--muted);" +
      "border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;font-family:inherit;}" +
    ".dpkclear:hover{border-color:var(--danger);color:var(--danger);}" +
    /* 기간 선택(range) — 사이 날짜는 옅게, 양 끝만 진하게. 끌어서 고를 때도 같은 표시를 쓴다. */
    ".dpkgrid.rangemode{user-select:none;}" +
    ".dpkd.rng{background:color-mix(in srgb,var(--accent) 16%,transparent);border-radius:0;}" +
    ".dpkd.rng.edge-s{border-top-left-radius:8px;border-bottom-left-radius:8px;}" +
    ".dpkd.rng.edge-e{border-top-right-radius:8px;border-bottom-right-radius:8px;}" +
    ".dpkd.sel.a,.dpkd.sel.b{background:var(--accent);color:#fff;border-radius:8px;}" +
    "</style>";

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayYMD() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function addMonths(ym, n) {
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7) + n;
    y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1;
    return y + "-" + pad(m);
  }
  /** "2026-08-01" → "8월 1일(토)" */
  function fmt(date) {
    if (!date) return "";
    var d = new Date(date + "T00:00:00Z");
    return (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일(" + W[d.getUTCDay()] + ")";
  }

  function mount(host, opts) {
    opts = opts || {};
    if (!styled) { document.head.insertAdjacentHTML("beforeend", STYLE); styled = true; }

    var sel = /^\d{4}-\d{2}-\d{2}$/.test(opts.value || "") ? opts.value : null;
    var ym = (sel || opts.month || todayYMD()).slice(0, 7);
    var min = opts.min || "", max = opts.max || "";
    var today = todayYMD();

    function draw() {
      var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
      var startDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      var cells = "";
      for (var i = 0; i < startDow; i++) cells += '<button type="button" class="dpkd empty" disabled></button>';
      for (var d = 1; d <= last; d++) {
        var date = ym + "-" + pad(d);
        var dis = (min && date < min) || (max && date > max);
        cells += '<button type="button" class="dpkd' + (date === sel ? " sel" : "") +
          (date === today ? " today" : "") + ((startDow + d - 1) % 7 === 0 ? " sun" : "") +
          '" data-d="' + date + '"' + (dis ? " disabled" : "") + '>' + d + '</button>';
      }
      // 달마다 줄 수가 달라지면 모달 높이가 튄다 → 항상 6줄로 채운다.
      for (var t = startDow + last; t < 42; t++) cells += '<button type="button" class="dpkd empty" disabled></button>';

      host.innerHTML =
        '<div class="dpk"><div class="dpkhead">' +
        '<button type="button" class="dpknav" data-m="-1" title="이전 달">‹</button>' +
        '<span class="lb">' + y + '년 ' + m + '월</span>' +
        '<button type="button" class="dpknav" data-m="1" title="다음 달">›</button></div>' +
        '<div class="dpkgrid">' +
        W.map(function (w, i) { return '<span class="dpkw' + (i === 0 ? " sun" : "") + '">' + w + '</span>'; }).join("") +
        cells + '</div>' +
        '<div class="dpkfoot"><span class="dpkpick' + (sel ? "" : " none") + '">' +
        (sel ? fmt(sel) : (opts.emptyLabel || "날짜를 골라 주세요")) + '</span>' +
        (opts.allowClear ? '<button type="button" class="dpkclear">' + (opts.clearLabel || "지우기") + '</button>' : "") +
        '</div></div>';

      host.querySelectorAll(".dpknav").forEach(function (b) {
        b.addEventListener("click", function () { ym = addMonths(ym, +b.dataset.m); draw(); });
      });
      host.querySelectorAll(".dpkd[data-d]").forEach(function (b) {
        b.addEventListener("click", function () {
          sel = b.dataset.d; draw();
          if (opts.onPick) opts.onPick(sel);
        });
      });
      var cl = host.querySelector(".dpkclear");
      if (cl) cl.addEventListener("click", function () {
        sel = null; draw();
        if (opts.onPick) opts.onPick(null);
      });
    }

    draw();
    return {
      get: function () { return sel; },
      set: function (v) {
        sel = /^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null;
        if (sel) ym = sel.slice(0, 7);
        draw();
      },
    };
  }

  /*
   * 기간 선택 — 달력 하나로 시작일·종료일을 다 고른다. window.DatePicker.range(host, opts)
   *
   *  세 가지가 같이 된다(전부 같은 코드로 처리):
   *   ① 한 번 누르기 : 그날 하루짜리로 바로 잡힌다(학원 일정은 하루짜리가 제일 잦다).
   *   ② 끌기        : 같은 달 안이면 누른 채 끌어 종료일에서 놓는다(마우스만).
   *   ③ 두 번 누르기 : 시작일 → (달을 넘겨도 됨) → 종료일. 방학처럼 달을 넘는 기간은 이 방법만 된다.
   *  즉 ① 로 하루가 잡힌 상태에서 종료일을 한 번 더 누르면 기간으로 늘어난다.
   *
   *  ⚠️ 끌기를 터치에서는 켜지 않는다(모달 스크롤과 싸운다). 터치는 ② 로만 고른다.
   *
   *  opts = { start, end, min, max, month, awaitEnd, onPick(range) }
   *   awaitEnd: 시작일을 이미 정해 놓고 열 때. 다음 클릭이 종료일이 된다.
   *  get() → { start, end }   (아무것도 안 골랐으면 { start:null, end:null })
   */
  function mountRange(host, opts) {
    opts = opts || {};
    if (!styled) { document.head.insertAdjacentHTML("beforeend", STYLE); styled = true; }
    var isYMD = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || ""); };

    var start = isYMD(opts.start) ? opts.start : null;
    var end = isYMD(opts.end) ? opts.end : start;
    if (start && end && end < start) end = start;
    var ym = (start || opts.month || todayYMD()).slice(0, 7);
    var min = opts.min || "", max = opts.max || "";
    var today = todayYMD();

    // picking = "방금 시작일을 눌렀고, 다음 클릭은 종료일로 받는다" 는 상태.
    // 이 상태에서도 값은 이미 '그날 하루' 로 유효하다(한 번만 누르고 저장해도 된다).
    //
    // awaitEnd: 밖에서 이미 시작일을 고른 뒤 열었을 때 켠다(달력 칸을 눌러 일정을 추가하는 경우).
    //   이게 없으면 다음 클릭이 '새 시작일' 로 잡혀서, 기간을 잡으려 해도 계속 하루만 다시 골라진다.
    var picking = !!opts.awaitEnd && !!start;
    var dragging = false;
    var hover = picking ? start : null;   // 끌거나 훑는 동안의 미리보기 끝날짜

    /** 지금 칠해야 할 범위. 고르는 중이면 미리보기, 아니면 확정값. */
    function span() {
      if (!start) return null;
      if (picking) {
        var h = hover || start;
        return h < start ? { s: h, e: start } : { s: start, e: h };
      }
      return { s: start, e: end || start };
    }
    function dayCount(s, e) {
      return Math.round((Date.parse(e + "T00:00:00Z") - Date.parse(s + "T00:00:00Z")) / 86400000) + 1;
    }
    function fire() { if (opts.onPick) opts.onPick({ start: start, end: end }); }

    function commit(d) {
      if (d < start) { end = start; start = d; } else { end = d; }
      picking = false; hover = null;
      paint(); fire();
    }

    /* 칠하기만 다시 한다(칸을 새로 만들지 않는다).
       ⚠️ 훑을 때마다 innerHTML 을 새로 그리면 마우스 밑의 버튼이 매번 교체돼 클릭이 튕기고 화면이 깜빡인다.
          그래서 미리보기·확정은 클래스와 아래 문구만 바꾼다. 칸을 다시 만드는 건 달을 옮길 때뿐. */
    function paint() {
      var sp = span();
      host.querySelectorAll(".dpkd[data-d]").forEach(function (b) {
        var date = b.dataset.d;
        b.classList.remove("rng", "edge-s", "edge-e", "sel", "a", "b");
        if (!sp || date < sp.s || date > sp.e) return;
        b.classList.add("rng");
        if (date === sp.s) b.classList.add("edge-s", "sel", "a");
        if (date === sp.e) b.classList.add("edge-e", "sel", "b");
      });

      var label, none = false;
      if (!start) { label = opts.emptyLabel || "날짜를 고르세요"; none = true; }
      else if (sp.s === sp.e) {
        label = fmt(sp.s) + " 하루";
      } else {
        label = fmt(sp.s) + " ~ " + fmt(sp.e) + " · " + dayCount(sp.s, sp.e) + "일간";
      }
      var foot = host.querySelector(".dpkfoot");
      if (!foot) return;
      foot.innerHTML = '<span class="dpkpick' + (none ? " none" : "") + '">' + label + '</span>' +
        (start ? '<button type="button" class="dpkclear">다시 고르기</button>' : "");
      var cl = foot.querySelector(".dpkclear");
      if (cl) cl.addEventListener("click", function () {
        start = null; end = null; picking = false; hover = null;
        paint(); fire();
      });
    }

    function draw() {
      var y = +ym.slice(0, 4), m = +ym.slice(5, 7);
      var startDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      var cells = "";
      for (var i = 0; i < startDow; i++) cells += '<button type="button" class="dpkd empty" disabled></button>';
      for (var d = 1; d <= last; d++) {
        var date = ym + "-" + pad(d);
        var dis = (min && date < min) || (max && date > max);
        var cls = "dpkd";
        if ((startDow + d - 1) % 7 === 0) cls += " sun";
        if (date === today) cls += " today";
        cells += '<button type="button" class="' + cls + '" data-d="' + date + '"' + (dis ? " disabled" : "") + '>' + d + '</button>';
      }
      for (var t = startDow + last; t < 42; t++) cells += '<button type="button" class="dpkd empty" disabled></button>';

      host.innerHTML =
        '<div class="dpk"><div class="dpkhead">' +
        '<button type="button" class="dpknav" data-m="-1" title="이전 달">‹</button>' +
        '<span class="lb">' + y + '년 ' + m + '월</span>' +
        '<button type="button" class="dpknav" data-m="1" title="다음 달">›</button></div>' +
        '<div class="dpkgrid rangemode">' +
        W.map(function (w, i) { return '<span class="dpkw' + (i === 0 ? " sun" : "") + '">' + w + '</span>'; }).join("") +
        cells + '</div>' +
        '<div class="dpkfoot"></div>' +
        '</div>';

      host.querySelectorAll(".dpknav").forEach(function (b) {
        // 달을 옮겨도 고르던 상태(picking·start)는 유지한다 → 달을 넘는 기간을 고를 수 있다.
        b.addEventListener("click", function () { ym = addMonths(ym, +b.dataset.m); draw(); });
      });
      host.querySelectorAll(".dpkd[data-d]").forEach(function (b) {
        b.addEventListener("pointerdown", function (e) {
          e.preventDefault();
          var d = b.dataset.d;
          if (picking && start) { commit(d); return; }
          // 첫 클릭만으로도 '그날 하루' 로 유효하게 둔다. 종료일을 더 누르면 기간으로 늘어난다.
          start = d; end = d; picking = true; hover = d;
          dragging = e.pointerType === "mouse";   // 터치는 끌기 대신 두 번 누르기
          paint(); fire();
        });
        b.addEventListener("pointerenter", function () {
          if (!picking) return;
          hover = b.dataset.d;
          paint();
        });
      });
      paint();
    }

    // 끌던 손을 놓으면 그 날짜로 확정한다. 제자리에서 놓았으면(움직임 없음) 두 번 누르기 방식으로 넘어간다.
    function onUp() {
      if (!host.isConnected) { window.removeEventListener("pointerup", onUp); return; }
      if (!dragging) return;
      dragging = false;
      if (picking && hover && hover !== start) commit(hover);
    }
    window.addEventListener("pointerup", onUp);

    draw();
    return {
      // 고르는 중이어도 값은 항상 유효하다(한 번만 눌렀으면 그날 하루).
      get: function () { return { start: start, end: start ? (end || start) : null }; },
      set: function (s, e) {
        start = isYMD(s) ? s : null;
        end = isYMD(e) ? e : start;
        if (start && end && end < start) end = start;
        picking = false; hover = null;
        if (start) ym = start.slice(0, 7);
        draw();
      },
    };
  }

  window.DatePicker = { mount: mount, range: mountRange, fmt: fmt, today: todayYMD, addMonths: addMonths };
})();
