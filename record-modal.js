"use strict";
/*
 * ⚠️ 단독 개발용 RecordModal 대역. 플랫폼으로 옮기지 않는다(플랫폼엔 진짜 public/record-modal.js 가 있다).
 *
 *  호출 모양은 플랫폼과 같다: window.RecordModal.open({ name, studentId, date, onSaved, curriculumWeek? })
 *  진짜 모달에 더할 것은 [주차] 칸 하나뿐이고, 그 동작을 여기서 그대로 보여 준다(HANDOFF.md 4-4):
 *    · GET /api/progress/week-hint?studentId=&date= 로 진도표 유무·주차 목록·현재 주차를 받는다
 *    · hasCurriculum=false 면 주차 칸을 그리지 않는다(다른 과정 학생은 지금과 똑같다)
 *    · 기본값 = opts.curriculumWeek(진도표에서 연 경우) → 그 날짜 기록의 주차 → 현재 주차 → 비움
 *    · 저장 본문에 curriculumWeek(숫자 또는 null)를 싣는다
 */
(function () {
  var DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  var styled = false;
  var CSS = [
    ".rmd-mask{position:fixed;inset:0;background:rgba(10,15,25,.45);display:flex;align-items:center;justify-content:center;z-index:300;}",
    ".rmd{background:var(--panel);color:var(--text);border-radius:14px;box-shadow:var(--shadow);width:min(520px,94vw);max-height:92vh;",
    "  display:flex;flex-direction:column;padding:clamp(14px,2.4vh,22px);}",
    ".rmd h3{margin:0;font-size:17px;}",
    ".rmd .sub{font-size:13px;color:var(--muted);margin:2px 0 12px;}",
    ".rmd .body{overflow:auto;display:flex;flex-direction:column;gap:clamp(8px,1.4vh,12px);}",
    ".rmd label{font-size:12.5px;font-weight:800;color:var(--muted);display:block;margin-bottom:4px;}",
    ".rmd select,.rmd input,.rmd textarea{width:100%;min-width:0;font:inherit;font-size:13.5px;padding:8px 10px;border-radius:9px;",
    "  border:1px solid var(--line);background:var(--bg);color:var(--text);}",
    ".rmd textarea{min-height:clamp(60px,12vh,120px);resize:vertical;}",
    ".rmd .seg{display:flex;gap:6px;}",
    ".rmd .seg button{font:inherit;font-size:13px;font-weight:700;padding:6px 14px;border-radius:8px;border:1px solid var(--line);",
    "  background:var(--bg);color:var(--text);cursor:pointer;}",
    ".rmd .seg button.on{background:var(--accent);border-color:var(--accent);color:#fff;}",
    ".rmd .ai{font-size:13px;background:var(--bg);border-radius:9px;padding:8px 10px;line-height:1.6;}",
    ".rmd .err{color:var(--danger);font-size:13px;min-height:1em;}",
    ".rmd .act{display:flex;justify-content:flex-end;gap:8px;margin-top:12px;}",
    ".rmd .act button{font:inherit;font-size:13px;font-weight:700;padding:7px 14px;border-radius:9px;border:1px solid var(--line);",
    "  background:var(--panel);color:var(--text);cursor:pointer;}",
    ".rmd .act .pri{background:var(--accent);border-color:var(--accent);color:#fff;}",
  ].join("");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[<>&"']/g, function (c) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(ymd) {
    var d = new Date(ymd + "T00:00:00Z");
    return (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일 (" + DAYS[d.getUTCDay()] + ")";
  }
  function getJSON(url) { return fetch(url).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }); }

  function weekSelectHTML(hint, value) {
    if (!hint || !hint.hasCurriculum) return "";
    return '<div><label for="rmdWeek">주차 (' + esc(hint.title) + ")</label><select id=\"rmdWeek\">" +
      '<option value="">정하지 않음</option>' +
      hint.weeks.map(function (w) {
        return '<option value="' + w.week + '"' + (w.week === value ? " selected" : "") + ">" +
          w.week + "주차 · " + esc(w.langLabel) + " · " + esc(w.topic) + (w.week === hint.currentWeek ? " (현재)" : "") + "</option>";
      }).join("") + "</select></div>";
  }

  function open(opts) {
    if (!styled) { var s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); styled = true; }
    var q = "studentId=" + encodeURIComponent(opts.studentId) + "&date=" + encodeURIComponent(opts.date);
    Promise.all([getJSON("/api/feedback/record?" + q), getJSON("/api/progress/week-hint?" + q)]).then(function (res) {
      var rec = (res[0].ok && res[0].j.record) || {};
      var hint = res[1].ok ? res[1].j : null;
      var week = opts.curriculumWeek || rec.curriculumWeek || (hint && hint.currentWeek) || null;
      var attitude = rec.attitude || "";

      var mask = document.createElement("div");
      mask.className = "rmd-mask";
      mask.innerHTML = '<div class="rmd" role="dialog" aria-modal="true" aria-label="수업 기록">' +
        "<h3>" + esc(opts.name) + " 수업 기록</h3><div class=\"sub\">" + fmtDate(opts.date) + "</div><div class=\"body\">" +
        weekSelectHTML(hint, week) +
        '<div><label>수업태도</label><div class="seg" id="rmdAtt">' +
        ["상", "중", "하"].map(function (a) { return '<button type="button" data-a="' + a + '"' + (a === attitude ? ' class="on"' : "") + ">" + a + "</button>"; }).join("") +
        "</div></div>" +
        '<div><label for="rmdProg">진도</label><input id="rmdProg" value="' + esc(rec.progress || "") + '"></div>' +
        '<div><label for="rmdNote">피드백</label><textarea id="rmdNote">' + esc(rec.note || "") + "</textarea></div>" +
        (rec.noteAi ? '<div><label>학부모용 문장</label><div class="ai">' + esc(rec.noteAi) + "</div></div>" : "") +
        '<div><label for="rmdMemo">내부 메모 (학부모 비공개)</label><textarea id="rmdMemo">' + esc(rec.internalMemo || "") + "</textarea></div>" +
        '</div><div class="err" id="rmdErr"></div>' +
        '<div class="act"><button type="button" data-x>취소</button><button type="button" class="pri" data-save>저장</button></div></div>';
      document.body.appendChild(mask);

      var close = function () { mask.remove(); };
      window.ModalGuard.wire(mask, mask.querySelector(".rmd"), close);
      mask.querySelector("[data-x]").onclick = close;
      mask.querySelector("#rmdAtt").onclick = function (e) {
        var b = e.target.closest("[data-a]");
        if (!b) return;
        attitude = attitude === b.getAttribute("data-a") ? "" : b.getAttribute("data-a");
        mask.querySelectorAll("#rmdAtt button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-a") === attitude); });
      };
      mask.querySelector("[data-save]").onclick = function () {
        var btn = this;
        var body = {
          studentId: opts.studentId, date: opts.date, attitude: attitude,
          progress: mask.querySelector("#rmdProg").value,
          note: mask.querySelector("#rmdNote").value,
          internalMemo: mask.querySelector("#rmdMemo").value,
        };
        var sel = mask.querySelector("#rmdWeek");
        if (sel) body.curriculumWeek = sel.value ? Number(sel.value) : null;
        btn.disabled = true;
        fetch("/api/feedback/record", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (r) {
            btn.disabled = false;
            if (!r.ok) { mask.querySelector("#rmdErr").textContent = r.j.error || "저장하지 못했습니다."; return; }
            close();
            if (opts.onSaved) opts.onSaved(r.j.record);
          })
          .catch(function () { btn.disabled = false; mask.querySelector("#rmdErr").textContent = "저장하지 못했습니다."; });
      };
    });
  }

  window.RecordModal = { open: open };
})();
