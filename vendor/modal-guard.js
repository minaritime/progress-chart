"use strict";
/*
 * 입력 모달 바깥 클릭 규칙(원장 확정 2026-07-23):
 *   아무것도 입력·선택 안 함 → 바깥 클릭 = 닫힘(취소와 동일)
 *   입력·선택함(dirty) → 바깥 클릭 = 확인 창을 띄우고, 확인했을 때만 닫힘
 *   (셀렉트 목록이 열린 채 바깥을 누르면 브라우저가 그 클릭을 목록 닫기에 소비해 모달까지 안 닿는다)
 *  닫힘 판정은 '배경에서 눌러 배경에서 뗀 경우'만 — 입력칸 텍스트를 드래그하다 배경에서 손을 떼도 안 닫힌다.
 *
 *   ModalGuard.wire(mask, dialog, close[, extraSel][, msg])  — 열 때마다 새로 만드는 모달용
 *   ModalGuard.create() → g.wire(...) / g.reset()            — 다시 그리는 모달(수업기록 탭 등)은 g 재사용으로 dirty 유지
 */
(function () {
  var MSG = "작성 중인 내용이 있습니다. 닫으면 사라집니다. 닫을까요?";
  // 값 입력(input·change) 외에, 클릭 자체가 선택인 위젯들
  var WIDGETS = [
    ".ttp-line", ".ttp-day", ".ttp-chip",   // 시간선 · 요일 버튼 · 시간표 칩
    ".cal", ".calclear",                    // 옛 달력(상담기록이 아직 자체 구현을 쓴다)
    ".dpk",                                 // 공용 달력 date-picker.js (컨테이너째 — 달 이동 화살표까지 포함)
    ".ex-opt",                              // 자리배치 추가수업 학생 선택
    ".rmrad", ".rmthumb-x", "#reDo",        // 수업기록 O/X · 사진 삭제 · 다시 정리
    "#pPrev",                               // 수업계획 이전 계획 불러오기
  ].join(",");

  function create() {
    var g = { dirty: false };
    g.markDirty = function () { g.dirty = true; };
    g.reset = function () { g.dirty = false; };
    g.wire = function (mask, dialog, close, extraSel, msg) {
      var sel = WIDGETS + (extraSel ? "," + extraSel : "");
      dialog.addEventListener("input", g.markDirty, true);
      dialog.addEventListener("change", g.markDirty, true);
      dialog.addEventListener("pointerdown", function (e) {
        if (e.target && e.target.closest && e.target.closest(sel)) g.markDirty();
      }, true);
      var down = false;
      mask.addEventListener("mousedown", function (e) { down = (e.target === mask); });
      mask.addEventListener("mouseup", function (e) {
        var hit = down && e.target === mask;
        down = false;
        if (!hit) return;
        if (!g.dirty || confirm(msg || MSG)) close();
      });
      return g;
    };
    return g;
  }

  window.ModalGuard = {
    create: create,
    wire: function (mask, dialog, close, extraSel, msg) { return create().wire(mask, dialog, close, extraSel, msg); },
  };
})();
