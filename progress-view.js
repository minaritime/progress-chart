"use strict";
/*
 * 진도표 그리기: window.ProgressView (직원 화면·학부모 화면 공용)
 *
 *   ProgressView.render(el, data, opts)
 *     data = { title, totalWeeks, sections:[{lang,label,from,to}], weeks:[…], currentWeek,
 *              records:[{id?, date, week, note, noteAi?, status?, attitude?}] }
 *     opts = { readOnly:true|false,               false 면 기록 추가·수정 단추를 그린다(직원)
 *              listMode:"all"|"done"|"doneNext",  주차 카드를 어디까지 보일지
 *              order:"recent"|"asc"|"desc",       카드 순서. recent(기본) = 현재 주차 펼침 → 지난 주차 최근부터(접힘) → 앞으로 할 주차(흐리게)
 *                                                 asc = 주차 오름차순, desc = 최근 주차부터(앞으로 할 주차가 맨 위)
 *              showPractice:true|false,           연습 문제(예시) 목록을 보일지
 *              onAdd(week), onEdit(record) }      직원 화면에서만
 *
 *  막대: 주차 하나 = 칸 하나. 지난 주차는 채움, 현재 주차는 강조, 앞으로 할 주차는 연하게. 칸을 누르면 그 주차 카드로 간다.
 *  CSS 는 .pgv* 로 이름을 묶어 이 파일이 들고 다닌다(어느 화면에 붙여도 같은 모양). 색 토큰은 플랫폼 것(--panel 등)을 쓴다.
 */
(function () {
  var DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  var styled = false;

  var CSS = [
    ".pgv{--pgv-python:#2f74d8;--pgv-c:#7356e8;--pgv-java:#d9692a;color:var(--text);}",
    "@media (prefers-color-scheme:dark){.pgv{--pgv-python:#6ea2f5;--pgv-c:#a48ff7;--pgv-java:#f09a62;}}",
    ".pgv-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;}",
    ".pgv-now{font-size:13px;color:var(--muted);font-weight:700;}",
    ".pgv-now b{display:block;font-size:30px;line-height:1.1;color:var(--text);letter-spacing:-.02em;}",
    ".pgv-now b small{font-size:15px;color:var(--muted);font-weight:700;margin-left:2px;}",
    ".pgv-pct{font-size:13px;color:var(--muted);font-weight:700;text-align:right;}",
    ".pgv-pct b{font-size:20px;color:var(--text);}",
    ".pgv-bar{display:flex;gap:6px;align-items:flex-end;padding:4px 0 2px;}",
    ".pgv-sec{display:flex;flex-direction:column;min-width:0;}",
    ".pgv-sec-lb{font-size:12px;font-weight:800;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
    ".pgv-sec-lb span{color:var(--muted);font-weight:700;margin-left:4px;}",
    ".pgv-cells{display:flex;gap:2px;height:34px;align-items:flex-end;}",
    ".pgv-cell{flex:1 1 0;min-width:0;height:26px;border:0;padding:0;border-radius:3px;cursor:pointer;",
    "  background:color-mix(in srgb,var(--sc) 16%,var(--panel));transition:transform .15s ease,height .15s ease;}",
    ".pgv-cell.done{background:var(--sc);}",
    ".pgv-cell.cur{background:var(--sc);height:34px;box-shadow:0 0 0 2px var(--panel),0 0 0 4px var(--sc);}",
    ".pgv-cell:hover{transform:translateY(-2px);}",
    ".pgv-cell:focus-visible{outline:2px solid var(--text);outline-offset:2px;}",
    ".pgv-ticks{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:5px;font-variant-numeric:tabular-nums;}",
    ".pgv-sum{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 22px;}",
    ".pgv-chip{font-size:12.5px;font-weight:700;padding:5px 10px;border-radius:999px;",
    "  background:color-mix(in srgb,var(--sc) 12%,var(--panel));color:var(--text);border:1px solid color-mix(in srgb,var(--sc) 35%,transparent);}",
    ".pgv-chip i{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--sc);margin-right:6px;font-style:normal;}",
    ".pgv-list{display:flex;flex-direction:column;gap:10px;}",
    ".pgv-grp{font-size:13px;font-weight:800;color:var(--sc);margin:14px 2px 0;display:flex;align-items:center;gap:8px;}",
    ".pgv-grp:after{content:'';flex:1;height:1px;background:color-mix(in srgb,var(--sc) 30%,transparent);}",
    ".pgv-card{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--sc);border-radius:12px;",
    "  padding:14px 16px;scroll-margin-top:80px;}",
    ".pgv-card.cur{box-shadow:var(--shadow);border-color:color-mix(in srgb,var(--sc) 45%,var(--line));border-left-color:var(--sc);}",
    ".pgv-card.future{opacity:.55;padding:10px 16px;background:transparent;position:relative;}",
    ".pgv-card.future:hover,.pgv-card.future:focus-within{opacity:1;}",
    ".pgv-add-f{position:absolute;right:12px;top:10px;}",
    ".pgv-fold{cursor:pointer;border-radius:8px;margin:-4px -6px;padding:4px 6px;}",
    ".pgv-fold:hover{background:color-mix(in srgb,var(--sc) 7%,transparent);}",
    ".pgv-fold:focus-visible{outline:2px solid var(--sc);outline-offset:2px;}",
    ".pgv-fold .pgv-topic{margin-bottom:0;}",
    ".pgv-chev{margin-left:auto;font-size:12px;color:var(--muted);transition:transform .2s;}",
    ".pgv-card.open .pgv-chev{transform:rotate(180deg);}",
    ".pgv-card.fold:not(.open) .pgv-more{display:none;}",
    ".pgv-card.fold.open .pgv-more{margin-top:6px;}",
    ".pgv-grp.next{color:var(--muted);--sc:var(--muted);}",
    ".pgv-card.flash{animation:pgvflash 1.2s ease;}",
    "@keyframes pgvflash{0%{box-shadow:0 0 0 4px color-mix(in srgb,var(--sc) 45%,transparent);}100%{box-shadow:none;}}",
    ".pgv-ch{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}",
    ".pgv-wk{font-size:15px;font-weight:800;}",
    ".pgv-unit{font-size:12.5px;color:var(--muted);font-weight:700;}",
    ".pgv-badge{font-size:11.5px;font-weight:800;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--sc) 14%,transparent);color:var(--sc);}",
    ".pgv-badge.now{background:var(--sc);color:#fff;}",
    ".pgv-topic{font-size:15px;font-weight:700;margin:8px 0 6px;line-height:1.45;}",
    ".pgv-card.future .pgv-topic{font-size:13.5px;margin:4px 0 0;font-weight:600;}",
    ".pgv-p{font-size:13.5px;line-height:1.6;margin:4px 0;color:var(--text);}",
    ".pgv-p em{font-style:normal;font-weight:800;color:var(--muted);margin-right:6px;font-size:12.5px;}",
    ".pgv-ul{margin:4px 0 4px 2px;padding-left:18px;font-size:13.5px;line-height:1.6;}",
    ".pgv-fb{margin-top:12px;border-top:1px dashed var(--line);padding-top:10px;display:flex;flex-direction:column;gap:8px;}",
    ".pgv-fbt{font-size:12.5px;font-weight:800;color:var(--muted);display:flex;align-items:center;justify-content:space-between;}",
    ".pgv-rec{background:var(--bg);border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.6;}",
    ".pgv-rec.edit{cursor:pointer;border:1px solid transparent;}",
    ".pgv-rec.edit:hover{border-color:var(--accent);}",
    ".pgv-rec .d{font-size:12px;font-weight:800;color:var(--muted);margin-bottom:2px;display:flex;gap:6px;align-items:center;}",
    ".pgv-tag{font-size:11px;font-weight:800;padding:1px 7px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--muted);}",
    ".pgv-tag.wait{color:#b7791f;border-color:color-mix(in srgb,#d98a12 45%,transparent);}",
    ".pgv-empty{font-size:13px;color:var(--muted);}",
    ".pgv-add{font:inherit;font-size:12.5px;font-weight:800;color:var(--accent);background:transparent;border:1px solid var(--line);",
    "  border-radius:8px;padding:4px 10px;cursor:pointer;}",
    ".pgv-add:hover{border-color:var(--accent);}",
    ".pgv-add:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}",
    "@media (max-width:600px){.pgv-sec-lb span{display:none;}.pgv-cells{height:30px;}.pgv-cell{height:22px;}.pgv-cell.cur{height:30px;}",
    "  .pgv-card{padding:12px 13px;}.pgv-now b{font-size:26px;}}",
  ].join("");

  function injectStyle() {
    if (styled) return;
    var s = document.createElement("style");
    s.textContent = CSS;
    document.head.appendChild(s);
    styled = true;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[<>&"']/g, function (c) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(ymd) {
    var d = new Date(ymd + "T00:00:00Z");
    if (isNaN(d)) return esc(ymd);
    return (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일 (" + DAYS[d.getUTCDay()] + ")";
  }
  function stateOf(week, current) {
    if (week < current) return "done";
    if (week === current) return "cur";
    return "future";
  }
  function langVar(lang) { return "--sc:var(--pgv-" + lang + ")"; }

  /* ── 막대 ── */
  function barHTML(data) {
    var cur = data.currentWeek || 0;
    return '<div class="pgv-bar" role="list">' + data.sections.map(function (s) {
      var count = s.to - s.from + 1;
      var cells = "";
      for (var w = s.from; w <= s.to; w++) {
        var wk = data.weeks[w - 1];
        cells += '<button type="button" class="pgv-cell ' + stateOf(w, cur) + '" data-week="' + w + '" role="listitem"' +
          ' title="' + w + "주차 · " + esc(wk.topic) + '" aria-label="' + w + "주차 " + esc(wk.langLabel) + " " + esc(wk.topic) + '"></button>';
      }
      return '<div class="pgv-sec" style="flex:' + count + " 1 0;" + langVar(s.lang) + '">' +
        '<div class="pgv-sec-lb" style="color:var(--sc)">' + esc(s.label) + "<span>" + s.from + "~" + s.to + "주</span></div>" +
        '<div class="pgv-cells">' + cells + "</div>" +
        '<div class="pgv-ticks"><span>' + s.from + "</span><span>" + s.to + "</span></div></div>";
    }).join("") + "</div>";
  }

  function summaryHTML(data) {
    var cur = data.currentWeek || 0;
    return '<div class="pgv-sum">' + data.sections.map(function (s) {
      var done = Math.max(0, Math.min(cur, s.to) - s.from + 1);
      return '<span class="pgv-chip" style="' + langVar(s.lang) + '"><i></i>' + esc(s.label) + " " + done + "/" + (s.to - s.from + 1) + "</span>";
    }).join("") + "</div>";
  }

  /* ── 주차 카드 ── */
  function recordHTML(r, readOnly) {
    var text = readOnly ? r.note : (r.noteAi || r.note);
    var tags = "";
    if (!readOnly) {
      if (r.attitude) tags += '<span class="pgv-tag">태도 ' + esc(r.attitude) + "</span>";
      if (r.status !== "done" && r.note) tags += '<span class="pgv-tag wait">정리 대기</span>';
    }
    return '<div class="pgv-rec' + (readOnly ? "" : " edit") + '"' + (readOnly ? "" : ' data-rec="' + esc(r.date) + '" tabindex="0" role="button"') + ">" +
      '<div class="d">' + fmtDate(r.date) + tags + "</div>" +
      (text ? esc(text) : '<span class="pgv-empty">작성된 피드백이 없습니다.</span>') + "</div>";
  }

  function cardHTML(wk, data, recs, opts) {
    var st = stateOf(wk.week, data.currentWeek || 0);
    var isFold = st === "done" && opts.order === "recent";   // 지난 주차는 접어 두고 눌러서 편다
    var head = '<div class="pgv-ch"><span class="pgv-wk">' + wk.week + "주차</span>" +
      '<span class="pgv-unit">' + esc(wk.langLabel) + " " + String(wk.langNo).padStart(2, "0") + "회 · " + esc(wk.unit) + "</span>" +
      '<span class="pgv-badge' + (st === "cur" ? " now" : "") + '">' + (st === "cur" ? "현재 주차" : esc(wk.kind)) + "</span>" +
      (isFold ? '<span class="pgv-chev" aria-hidden="true">▼</span>' : "") + "</div>";
    var cls = "pgv-card " + st + (isFold ? " fold" : "");
    var attrs = ' id="pgv-w' + wk.week + '" data-week="' + wk.week + '" style="' + langVar(wk.lang) + '"';
    if (st === "future") {
      var addBtn = opts.readOnly ? "" : '<button type="button" class="pgv-add pgv-add-f" data-add="' + wk.week + '">+ 기록</button>';
      return '<article class="' + cls + '"' + attrs + ">" + head + '<div class="pgv-topic">' + esc(wk.topic) + "</div>" + addBtn + "</article>";
    }
    var topic = '<div class="pgv-topic">' + esc(wk.topic) + "</div>";
    var body = '<p class="pgv-p"><em>주요 활동</em>' + esc(wk.activity) + "</p>";
    if (wk.output) body += '<p class="pgv-p"><em>제작 결과물</em>' + esc(wk.output) + "</p>";
    if (wk.practice && opts.showPractice) {
      body += '<p class="pgv-p"><em>연습 문제(예시)</em></p><ul class="pgv-ul">' +
        wk.practice.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    }
    body += '<p class="pgv-p"><em>학습 목표</em>' + esc(wk.goal) + "</p>";
    var fb = '<div class="pgv-fb"><div class="pgv-fbt"><span>수업 피드백' + (recs.length ? " " + recs.length : "") + "</span>" +
      (opts.readOnly ? "" : '<button type="button" class="pgv-add" data-add="' + wk.week + '">+ 기록</button>') + "</div>" +
      (recs.length ? recs.map(function (r) { return recordHTML(r, opts.readOnly); }).join("")
        : '<div class="pgv-empty">' + (opts.readOnly ? "아직 올라온 피드백이 없습니다." : "이 주차에 적힌 기록이 없습니다.") + "</div>") + "</div>";
    if (isFold) {
      return '<article class="' + cls + '"' + attrs + ">" +
        '<div class="pgv-fold" data-fold role="button" tabindex="0" aria-expanded="false">' + head + topic + "</div>" +
        '<div class="pgv-more">' + body + fb + "</div></article>";
    }
    return '<article class="' + cls + '"' + attrs + ">" + head + topic + body + fb + "</article>";
  }

  function visibleWeeks(data, mode) {
    var cur = data.currentWeek || 0;
    return data.weeks.filter(function (w) {
      if (mode === "done") return w.week <= cur;
      if (mode === "doneNext") return w.week <= cur + 1;
      return true;
    });
  }

  // recent: 현재 주차 → 지난 주차(최근부터) → 앞으로 할 주차(1주차 쪽부터)
  function orderWeeks(weeks, order, cur) {
    if (order === "asc") return weeks;
    if (order === "desc") return weeks.slice().reverse();
    var now = weeks.filter(function (w) { return w.week === cur; });
    var past = weeks.filter(function (w) { return w.week < cur; }).reverse();
    var future = weeks.filter(function (w) { return w.week > cur; });
    return now.concat(past, future);
  }

  function setOpen(card, isOpen) {
    if (!card.classList.contains("fold")) return;
    card.classList.toggle("open", isOpen);
    card.querySelector("[data-fold]").setAttribute("aria-expanded", String(isOpen));
  }

  function listHTML(data, opts) {
    var byWeek = {};
    (data.records || []).forEach(function (r) { (byWeek[r.week] = byWeek[r.week] || []).push(r); });
    // 직원 화면은 '진행한 주차만' 이어도 다음 주차 하나는 보인다(그래야 다음 수업 기록을 단다)
    var mode = !opts.readOnly && opts.listMode === "done" ? "doneNext" : opts.listMode;
    var weeks = visibleWeeks(data, mode);
    var cur = data.currentWeek || 0;
    weeks = orderWeeks(weeks, opts.order, cur);
    if (!weeks.length) return '<div class="pgv-empty">아직 시작한 주차가 없습니다.</div>';
    var out = "", lastLang = null, futureShown = false;
    weeks.forEach(function (w) {
      if (opts.order === "recent" && w.week > cur && !futureShown) {
        if (cur) out += '<div class="pgv-grp next">앞으로 할 주차</div>';
        futureShown = true;
        lastLang = null;
      }
      if (w.lang !== lastLang) {
        out += '<div class="pgv-grp" style="' + langVar(w.lang) + '">' + esc(w.langLabel) + "</div>";
        lastLang = w.lang;
      }
      out += cardHTML(w, data, byWeek[w.week] || [], opts);
    });
    return '<div class="pgv-list">' + out + "</div>";
  }

  function headHTML(data) {
    var cur = data.currentWeek || 0;
    var total = data.totalWeeks;
    var wk = cur ? data.weeks[cur - 1] : null;
    return '<div class="pgv-head"><div class="pgv-now">' + (wk ? esc(wk.langLabel) + " · " + esc(wk.unit) : "시작 전") +
      "<b>" + cur + "<small>/ " + total + "주차</small></b></div>" +
      '<div class="pgv-pct">진행률<br><b>' + Math.round((cur / total) * 100) + "%</b></div></div>";
  }

  function goTo(el, week) {
    var card = el.querySelector("#pgv-w" + week);
    if (!card) return;
    setOpen(card, true);
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    card.classList.remove("flash");
    void card.offsetWidth;   // 같은 칸을 다시 눌러도 깜박이게
    card.classList.add("flash");
  }

  function render(el, data, options) {
    injectStyle();
    var opts = {
      readOnly: true, listMode: "all", order: "recent", showPractice: true,
      onAdd: null, onEdit: null,
    };
    Object.keys(options || {}).forEach(function (k) { opts[k] = options[k]; });

    el.innerHTML = '<div class="pgv">' + headHTML(data) + barHTML(data) + summaryHTML(data) + listHTML(data, opts) + "</div>";

    var recByDate = {};
    (data.records || []).forEach(function (r) { recByDate[r.date] = r; });
    el.querySelector(".pgv").addEventListener("click", function (e) {
      var cell = e.target.closest(".pgv-cell");
      if (cell) return goTo(el, Number(cell.getAttribute("data-week")));
      var fold = e.target.closest("[data-fold]");
      if (fold) { var c = fold.closest(".pgv-card"); return setOpen(c, !c.classList.contains("open")); }
      var add = e.target.closest("[data-add]");
      if (add && opts.onAdd) return opts.onAdd(Number(add.getAttribute("data-add")));
      var rec = e.target.closest("[data-rec]");
      if (rec && opts.onEdit) return opts.onEdit(recByDate[rec.getAttribute("data-rec")]);
    });
    el.querySelector(".pgv").addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      var fold = e.target.closest("[data-fold]");
      if (fold) { e.preventDefault(); var c = fold.closest(".pgv-card"); return setOpen(c, !c.classList.contains("open")); }
      var rec = e.target.closest("[data-rec]");
      if (rec && opts.onEdit) { e.preventDefault(); opts.onEdit(recByDate[rec.getAttribute("data-rec")]); }
    });
    return { goTo: function (w) { goTo(el, w); } };
  }

  window.ProgressView = { render: render };
})();
