"use strict";
/*
 * 진도표 팬 (window.ProgressPane), 메뉴 id "progress": 선생님·원장용
 *
 *   ProgressPane.render(container, me)   플랫폼 app.html 의 다른 팬과 같은 모양
 *
 *  왼쪽: 진도표가 있는 과정의 학생 목록(이름 검색, 현재 주차). 오른쪽: 고른 학생의 진도표(ProgressView).
 *  기록 쓰기·고치기는 플랫폼 공용 수업기록 모달(window.RecordModal)을 그대로 연다. 그래서 피드백 화면과 같은 행을 쓴다.
 *   · 주차 카드의 [+ 기록] → 수업일을 달력으로 고른 뒤 RecordModal.open({…, curriculumWeek: 그 주차})
 *   · 기록 칸을 누름 → RecordModal.open({…, date: 그 기록 날짜})
 *  원장에게만 [과정 연결] 단추: 과정마다 어떤 진도표를 쓸지 고른다(PUT /api/progress/course).
 *
 *  필요한 전역: ProgressView(progress-view.js), RecordModal, DatePicker(date-picker.js), ModalGuard(modal-guard.js)
 */
(function () {
  /* 시안에서 고른 표시 방식. 확정되면 여기만 바꾼다(학부모 화면도 같은 값을 쓴다 → HANDOFF.md). */
  var VIEW_DEFAULTS = { listMode: "all", order: "recent", showPractice: true };
  var POLL_MS = 3000;        // '정리 대기' 기록이 있으면 이 간격으로 다시 읽는다
  var POLL_MAX = 20;         // 최대 1분

  var C, ME;
  var S = { students: [], q: "", selId: null, data: null, pollTimer: null, pollCount: 0 };
  var styled = false;

  var CSS = [
    ".pgp{display:grid;grid-template-columns:250px minmax(0,1fr);gap:18px;align-items:start;}",
    "@media (max-width:860px){.pgp{grid-template-columns:1fr;}}",
    ".pgp-side{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px;position:sticky;top:12px;",
    "  max-height:calc(100vh - 110px);display:flex;flex-direction:column;}",
    ".pgp-search{width:100%;min-width:0;font:inherit;font-size:13.5px;padding:8px 10px;border-radius:9px;",
    "  border:1px solid var(--line);background:var(--bg);color:var(--text);margin-bottom:8px;}",
    ".pgp-search:focus{outline:none;border-color:var(--accent);}",
    ".pgp-stus{overflow:auto;display:flex;flex-direction:column;gap:2px;}",
    ".pgp-stu{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-radius:9px;",
    "  cursor:pointer;border:0;background:transparent;color:var(--text);font:inherit;text-align:left;width:100%;}",
    ".pgp-stu:hover{background:var(--bg);}",
    ".pgp-stu.on{background:color-mix(in srgb,var(--accent) 12%,transparent);}",
    ".pgp-stu:focus-visible{outline:2px solid var(--accent);outline-offset:-2px;}",
    ".pgp-stu b{font-size:14px;}",
    ".pgp-stu small{display:block;font-size:11.5px;color:var(--muted);font-weight:600;}",
    ".pgp-stu .w{font-size:12.5px;font-weight:800;color:var(--accent);white-space:nowrap;}",
    ".pgp-main{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px 22px;min-height:300px;}",
    ".pgp-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px;}",
    ".pgp-top h2{margin:0;font-size:22px;font-weight:800;}",
    ".pgp-top .sub{font-size:13px;color:var(--muted);font-weight:700;}",
    ".pgp-btn{font:inherit;font-size:13px;font-weight:700;padding:7px 12px;border-radius:9px;border:1px solid var(--line);",
    "  background:var(--panel);color:var(--text);cursor:pointer;}",
    ".pgp-btn:hover{border-color:var(--accent);color:var(--accent);}",
    ".pgp-btn.pri{background:var(--accent);border-color:var(--accent);color:#fff;}",
    ".pgp-btn:disabled{opacity:.5;cursor:default;}",
    ".pgp-empty{color:var(--muted);font-size:13.5px;padding:24px 4px;}",
    ".pgp-mask{position:fixed;inset:0;background:rgba(10,15,25,.45);display:flex;align-items:center;justify-content:center;z-index:200;}",
    ".pgp-dlg{background:var(--panel);color:var(--text);border-radius:14px;box-shadow:var(--shadow);width:min(420px,94vw);",
    "  max-height:92vh;display:flex;flex-direction:column;padding:clamp(14px,2.4vh,22px);}",
    ".pgp-dlg h3{margin:0 0 4px;font-size:17px;}",
    ".pgp-dlg .sub{font-size:13px;color:var(--muted);margin-bottom:12px;}",
    ".pgp-dlg .body{overflow:auto;}",
    ".pgp-dlg .act{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;}",
    ".pgp-crow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);}",
    ".pgp-crow select{font:inherit;font-size:13px;padding:6px 8px;border-radius:8px;border:1px solid var(--line);background:var(--bg);color:var(--text);}",
    ".pgp-err{color:var(--danger);font-size:13px;margin-top:8px;min-height:1em;}",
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
  function api(method, path, body) {
    var opt = { method: method, headers: {} };
    if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then(function (r) {
      if (r.status === 401) { location.href = "/login"; return Promise.reject(new Error("401")); }
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; });
    });
  }
  function alive() { return C && C.isConnected && C.querySelector(".pgp"); }
  function stopPoll() { if (S.pollTimer) { clearTimeout(S.pollTimer); S.pollTimer = null; } }

  /* ── 학생 목록 ── */
  function drawStudents() {
    var box = C.querySelector(".pgp-stus");
    var q = S.q.trim();
    var list = S.students.filter(function (s) { return !q || s.name.indexOf(q) >= 0; });
    box.innerHTML = list.length ? list.map(function (s) {
      return '<button type="button" class="pgp-stu' + (s.id === S.selId ? " on" : "") + '" data-sid="' + s.id + '">' +
        "<span><b>" + esc(s.name) + "</b><small>" + esc(s.grade) + (s.grade ? " · " : "") + esc(s.courseName) + "</small></span>" +
        '<span class="w">' + (s.currentWeek ? s.currentWeek + "주차" : "시작 전") + "</span></button>";
    }).join("") : '<div class="pgp-empty">' + (S.students.length ? "찾는 학생이 없습니다." : "진도표가 연결된 과정의 학생이 없습니다.") + "</div>";
  }

  function loadStudents() {
    return api("GET", "/api/progress/students").then(function (r) {
      if (!alive()) return;
      if (!r.ok) { C.querySelector(".pgp-stus").innerHTML = '<div class="pgp-empty">' + esc(r.j.error || "학생 목록을 불러오지 못했습니다.") + "</div>"; return; }
      S.students = r.j.students || [];
      if (S.selId && !S.students.some(function (s) { return s.id === S.selId; })) S.selId = null;
      if (!S.selId && S.students.length) S.selId = S.students[0].id;
      drawStudents();
      loadStudent();
    });
  }

  /* ── 한 학생 진도표 ── */
  function loadStudent() {
    stopPoll();
    var main = C.querySelector(".pgp-main");
    if (!S.selId) { main.innerHTML = '<div class="pgp-empty">학생을 고르면 진도표가 보입니다.</div>'; return; }
    var sid = S.selId;
    api("GET", "/api/progress/student?id=" + sid).then(function (r) {
      if (!alive() || S.selId !== sid) return;
      if (!r.ok) { main.innerHTML = '<div class="pgp-empty">' + esc(r.j.error || "진도표를 불러오지 못했습니다.") + "</div>"; return; }
      S.data = r.j;
      drawStudent();
      schedulePoll(sid);
    });
  }

  function drawStudent() {
    var d = S.data;
    var main = C.querySelector(".pgp-main");
    var y = window.scrollY;   // 다시 그려도 보던 자리 유지(정리 대기 폴링 때)
    main.innerHTML = '<div class="pgp-top"><div><h2>' + esc(d.student.name) + '</h2><div class="sub">' +
      esc(d.student.grade) + (d.student.grade ? " · " : "") + esc(d.student.courseName) + " · " + esc(d.curriculum.title) + "</div></div>" +
      (ME && ME.role === "master" ? '<button type="button" class="pgp-btn" id="pgpCourses">과정 연결</button>' : "") +
      '</div><div id="pgpView"></div>';
    var viewData = Object.assign({}, d.curriculum, { currentWeek: d.currentWeek, records: d.records });
    ProgressView.render(main.querySelector("#pgpView"), viewData, {
      readOnly: false,
      listMode: VIEW_DEFAULTS.listMode, order: VIEW_DEFAULTS.order, showPractice: VIEW_DEFAULTS.showPractice,
      onAdd: function (week) { pickDate(week); },
      onEdit: function (rec) { openRecord(rec.date, null); },
    });
    window.scrollTo(0, y);
  }

  /* 정리 워커가 학부모용 문장을 채우면 다시 그린다 */
  function schedulePoll(sid) {
    var waiting = (S.data.records || []).some(function (r) { return r.note && r.status !== "done"; });
    if (!waiting) { S.pollCount = 0; return; }
    if (S.pollCount >= POLL_MAX) return;
    S.pollCount++;
    S.pollTimer = setTimeout(function () {
      if (alive() && S.selId === sid) loadStudent();
    }, POLL_MS);
  }

  function afterSave() {
    S.pollCount = 0;
    loadStudents();
  }

  function openRecord(date, week) {
    if (!window.RecordModal) return;
    var opts = { name: S.data.student.name, studentId: S.data.student.id, date: date, onSaved: afterSave };
    if (week) opts.curriculumWeek = week;
    window.RecordModal.open(opts);
  }

  /* [+ 기록] → 수업일 고르기 → 수업기록 모달 */
  function pickDate(week) {
    var wk = S.data.curriculum.weeks[week - 1];
    var mask = document.createElement("div");
    mask.className = "pgp-mask";
    mask.innerHTML = '<div class="pgp-dlg" role="dialog" aria-modal="true" aria-label="수업일 고르기">' +
      "<h3>" + week + "주차 기록</h3><div class=\"sub\">" + esc(wk.langLabel) + " · " + esc(wk.topic) + "</div>" +
      '<div class="body"><div id="pgpDp"></div></div>' +
      '<div class="act"><button type="button" class="pgp-btn" data-x>취소</button>' +
      '<button type="button" class="pgp-btn pri" data-ok>다음</button></div></div>';
    document.body.appendChild(mask);
    var dp = window.DatePicker.mount(mask.querySelector("#pgpDp"), { value: window.DatePicker.today() });
    var close = function () { mask.remove(); };
    window.ModalGuard.wire(mask, mask.querySelector(".pgp-dlg"), close);
    mask.querySelector("[data-x]").onclick = close;
    mask.querySelector("[data-ok]").onclick = function () {
      var date = dp.get();
      if (!date) return;
      close();
      openRecord(date, week);
    };
  }

  /* 원장: 과정마다 진도표 연결 */
  function openCourses() {
    api("GET", "/api/progress/courses").then(function (r) {
      if (!r.ok) return;
      var cs = r.j.courses, curs = r.j.curricula;
      var mask = document.createElement("div");
      mask.className = "pgp-mask";
      mask.innerHTML = '<div class="pgp-dlg" role="dialog" aria-modal="true" aria-label="과정 연결">' +
        '<h3>과정 연결</h3><div class="sub">과정마다 쓸 진도표</div><div class="body">' +
        cs.map(function (c) {
          return '<div class="pgp-crow"><span>' + esc(c.name) + '</span><select data-cid="' + c.id + '">' +
            '<option value="">진도표 없음</option>' +
            curs.map(function (k) {
              return '<option value="' + esc(k.key) + '"' + (k.key === c.curriculumKey ? " selected" : "") + ">" +
                esc(k.title) + " (" + k.totalWeeks + "주)</option>";
            }).join("") + "</select></div>";
        }).join("") +
        '</div><div class="pgp-err" id="pgpCErr"></div><div class="act"><button type="button" class="pgp-btn" data-x>닫기</button></div></div>';
      document.body.appendChild(mask);
      var close = function () { mask.remove(); loadStudents(); };
      window.ModalGuard.wire(mask, mask.querySelector(".pgp-dlg"), close);
      mask.querySelector("[data-x]").onclick = close;
      mask.querySelectorAll("select[data-cid]").forEach(function (sel) {
        sel.onchange = function () {
          sel.disabled = true;
          api("PUT", "/api/progress/course", { courseId: Number(sel.getAttribute("data-cid")), curriculumKey: sel.value || null })
            .then(function (res) {
              sel.disabled = false;
              mask.querySelector("#pgpCErr").textContent = res.ok ? "" : (res.j.error || "저장하지 못했습니다.");
            });
        };
      });
    });
  }

  function render(container, me) {
    injectStyle();
    stopPoll();
    C = container; ME = me;
    C.innerHTML = '<div class="pgp"><aside class="pgp-side">' +
      '<input class="pgp-search" type="search" placeholder="학생 이름" aria-label="학생 이름 검색">' +
      '<div class="pgp-stus"><div class="pgp-empty">불러오는 중…</div></div></aside>' +
      '<section class="pgp-main"><div class="pgp-empty">불러오는 중…</div></section></div>';
    C.querySelector(".pgp-search").addEventListener("input", function (e) { S.q = e.target.value; drawStudents(); });
    C.querySelector(".pgp-stus").addEventListener("click", function (e) {
      var b = e.target.closest("[data-sid]");
      if (!b) return;
      S.selId = Number(b.getAttribute("data-sid"));
      S.pollCount = 0;
      drawStudents();
      loadStudent();
    });
    C.querySelector(".pgp-main").addEventListener("click", function (e) {
      if (e.target.closest("#pgpCourses")) openCourses();
    });
    loadStudents();
  }

  window.ProgressPane = { render: render, VIEW_DEFAULTS: VIEW_DEFAULTS };
})();
