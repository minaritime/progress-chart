"use strict";
/*
 * mock-api.js: 웹 배포판(GitHub Pages) 전용 가짜 서버. 플랫폼으로 옮기지 않는다.
 *
 *  Pages 에는 서버가 없어서 화면이 부르는 /api/* 를 브라우저 안에서 받아 준다(window.fetch 가로채기).
 *  규칙은 진짜 서버 코드(lib/routes/progress.js · lib/progress-week.js · lib/progress-public.js · feedback-mock.js)와 같게 맞춘다.
 *  ⚠️ 서버 규칙을 바꾸면 여기도 같이 바꾼다. tests/progress.test.js 는 서버 쪽만 검사한다.
 *
 *  자료는 이 기기 localStorage 에만 있다(시험 학생). window.ProgressMock.reset() 으로 처음 상태로 되돌린다.
 *  build-web.js 가 배포판 html 의 <!--MOCK--> 자리에만 이 파일을 넣는다. 로컬 개발 서버에서는 쓰지 않는다.
 */
(function () {
  var DATA_KEY = "progress-chart:data:v1";
  var ROLE_KEY = "progress-chart:role";
  var MOCK_POLISH_MS = 1500;
  var HIDDEN_STATUS = ["퇴원", "졸업", "예비"];
  var ATTITUDE = ["상", "중", "하", ""];
  var TEACHER_ID = 2;
  var USERS = {
    master: { id: 1, name: "원장(미리보기)", role: "master", branchId: 1, branchName: "미리보기" },
    teacher: { id: TEACHER_ID, name: "선생님(미리보기)", role: "teacher", branchId: 1, branchName: "미리보기" },
  };
  var NOTES = [
    "처음에는 문제를 끝까지 읽지 않고 바로 코드를 쓰려 해서 실수가 있었습니다. 문제를 읽고 입력과 출력을 먼저 적어 보게 했더니 차분하게 풀었습니다. 마지막 문제까지 스스로 완성했습니다.",
    "새로 배운 내용을 헷갈려 했지만 예시를 직접 바꿔 보며 차이를 확인했습니다. 질문을 적극적으로 해 주어 수업 분위기가 좋았습니다.",
    "오타 때문에 실행이 안 되는 경우가 있었는데, 오류 문구를 같이 읽고 어디가 틀렸는지 찾아보았습니다. 스스로 고쳐서 실행에 성공했습니다.",
  ];

  var realFetch = window.fetch.bind(window);
  var curPromise = null;
  function loadCurriculum() {
    if (!curPromise) curPromise = realFetch("curriculum.json").then(function (r) { return r.json(); });
    return curPromise;
  }

  /* ── 시험 자료 (scripts/dev-db.js seed 와 같은 학생) ── */
  function weeksBefore(base, n) {
    var d = new Date(base + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - 7 * n);
    return d.toISOString().slice(0, 10);
  }
  function seed() {
    var now = new Date().toISOString();
    var courses = [
      { id: 1, name: "초등코딩반", teacher_id: TEACHER_ID, curriculum_key: "elementary-coding" },
      { id: 2, name: "중등 정올반", teacher_id: null, curriculum_key: null },
    ];
    var plan = [["테스트학생A", "초3", [1, 2, 3]], ["테스트학생B", "초5", [14, 15, 16, 17, 18, 19, 19, 20]], ["테스트학생C", "초6", [40, 41, 42, 43, 44, 45]]];
    var students = [], records = [], rid = 1;
    plan.forEach(function (p, si) {
      var sid = si + 1, weeks = p[2];
      students.push({ id: sid, name: p[0], grade: p[1], enroll_status: "등록", course_id: 1 });
      weeks.forEach(function (w, i) {
        var last = i === weeks.length - 1, note = NOTES[(w + i) % NOTES.length];
        records.push({
          id: rid++, student_id: sid, date: weeksBefore("2026-11-26", weeks.length - 1 - i), course_id: 1,
          attitude: ["상", "중", "상"][i % 3], progress: w + "주차 진행", note_raw: note, note_ai: last ? null : note,
          internal_memo: i === 0 ? "내부메모: 학부모 비공개 시험 문구 XYZ123" : null,
          curriculum_week: w, status: last ? "pending" : "done", updated_at: now,
        });
      });
    });
    students.push({ id: 4, name: "테스트학생D", grade: "중1", enroll_status: "등록", course_id: 2 });
    return { courses: courses, students: students, records: records, nextId: rid };
  }

  function read() {
    try {
      var d = JSON.parse(localStorage.getItem(DATA_KEY) || "null");
      if (d && d.students && d.records && d.courses) return d;
    } catch (e) { /* 깨진 자료는 새로 만든다 */ }
    var fresh = seed();
    write(fresh);
    return fresh;
  }
  function write(d) { localStorage.setItem(DATA_KEY, JSON.stringify(d)); }
  function role() { return localStorage.getItem(ROLE_KEY) === "teacher" ? "teacher" : "master"; }

  /* ── 규칙 (서버와 같게) ── */
  function visibleIds(d) {
    if (role() === "master") return d.students.map(function (s) { return s.id; });
    var mine = d.courses.filter(function (c) { return c.teacher_id === TEACHER_ID; }).map(function (c) { return c.id; });
    return d.students.filter(function (s) { return mine.indexOf(s.course_id) >= 0; }).map(function (s) { return s.id; });
  }
  function ownStudent(d, id) {
    var sid = Number(id);
    if (visibleIds(d).indexOf(sid) < 0) return null;
    return d.students.filter(function (s) { return s.id === sid; })[0] || null;
  }
  function courseOf(d, stu) { return d.courses.filter(function (c) { return c.id === stu.course_id; })[0] || null; }
  function curriculumOf(d, stu, cur) {
    var c = stu && courseOf(d, stu);
    return c && c.curriculum_key === cur.key ? cur : null;
  }
  function currentWeekOf(d, sid) {
    return d.records.reduce(function (m, r) { return r.student_id === sid && r.curriculum_week > m ? r.curriculum_week : m; }, 0);
  }
  function readWeekField(body, prev, cur) {
    if (!body || !Object.prototype.hasOwnProperty.call(body, "curriculumWeek")) return { value: prev == null ? null : prev };
    var raw = body.curriculumWeek;
    if (raw === null || raw === "" || raw === 0) return { value: null };
    var n = Number(raw);
    if (!cur) return { error: "이 학생의 과정에는 진도표가 없습니다." };
    if (!Number.isInteger(n) || n < 1 || n > cur.totalWeeks) return { error: "주차는 1~" + cur.totalWeeks + " 사이여야 합니다." };
    return { value: n };
  }
  function recordToClient(r) {
    if (!r) return null;
    return {
      id: r.id, studentId: r.student_id, date: r.date, attitude: r.attitude || "", progress: r.progress || "",
      note: r.note_raw || "", noteAi: r.note_ai || "", internalMemo: r.internal_memo || "",
      curriculumWeek: r.curriculum_week == null ? null : r.curriculum_week, status: r.status, updatedAt: r.updated_at,
    };
  }
  function weekRecords(d, sid) {
    return d.records.filter(function (r) { return r.student_id === sid && r.curriculum_week != null; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id; });
  }

  /* ── 경로별 처리 ── */
  function handle(method, path, q, body, cur) {
    var d = read();
    if (path === "/api/me") return [200, USERS[role()]];

    if (path === "/api/progress/students") {
      var ids = visibleIds(d);
      var list = d.students.filter(function (s) {
        var c = courseOf(d, s);
        return ids.indexOf(s.id) >= 0 && HIDDEN_STATUS.indexOf(s.enroll_status || "") < 0 && c && c.curriculum_key === cur.key;
      }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(function (s) {
        var recs = weekRecords(d, s.id);
        return {
          id: s.id, name: s.name, grade: s.grade || "", courseName: courseOf(d, s).name, curriculumKey: cur.key,
          totalWeeks: cur.totalWeeks, currentWeek: currentWeekOf(d, s.id), lastDate: recs.length ? recs[recs.length - 1].date : "",
        };
      });
      return [200, { students: list }];
    }

    if (path === "/api/progress/student") {
      var stu = ownStudent(d, q.get("id"));
      if (!stu) return [404, { error: "학생을 찾을 수 없습니다." }];
      if (!curriculumOf(d, stu, cur)) return [404, { error: "이 학생의 과정에는 진도표가 없습니다." }];
      return [200, {
        student: { id: stu.id, name: stu.name, grade: stu.grade || "", courseName: courseOf(d, stu).name },
        curriculum: cur,
        records: weekRecords(d, stu.id).map(function (r) {
          return { id: r.id, date: r.date, week: r.curriculum_week, attitude: r.attitude || "", progress: r.progress || "",
            note: r.note_raw || "", noteAi: r.note_ai || "", status: r.status };
        }),
        currentWeek: currentWeekOf(d, stu.id),
      }];
    }

    if (path === "/api/progress/week-hint") {
      var s2 = ownStudent(d, q.get("studentId"));
      if (!s2) return [404, { error: "학생을 찾을 수 없습니다." }];
      if (!curriculumOf(d, s2, cur)) return [200, { hasCurriculum: false }];
      var rec = d.records.filter(function (r) { return r.student_id === s2.id && r.date === q.get("date"); })[0];
      return [200, {
        hasCurriculum: true, title: cur.title, totalWeeks: cur.totalWeeks, currentWeek: currentWeekOf(d, s2.id),
        recordWeek: rec ? rec.curriculum_week : null,
        weeks: cur.weeks.map(function (w) { return { week: w.week, langLabel: w.langLabel, unit: w.unit, topic: w.topic }; }),
      }];
    }

    if (path === "/api/progress/courses" || path === "/api/progress/course") {
      if (role() !== "master") return [403, { error: "원장만 바꿀 수 있습니다." }];
      if (method === "GET") {
        return [200, {
          courses: d.courses.map(function (c) { return { id: c.id, name: c.name, curriculumKey: c.curriculum_key || null }; }),
          curricula: [{ key: cur.key, title: cur.title, totalWeeks: cur.totalWeeks }],
        }];
      }
      var key = body && body.curriculumKey ? String(body.curriculumKey) : null;
      if (key && key !== cur.key) return [400, { error: "없는 진도표입니다." }];
      var cid = Number(body && body.courseId);
      if (!d.courses.some(function (c) { return c.id === cid; })) return [404, { error: "과정을 찾을 수 없습니다." }];
      write(Object.assign({}, d, { courses: d.courses.map(function (c) { return c.id === cid ? Object.assign({}, c, { curriculum_key: key }) : c; }) }));
      return [200, { ok: true, courseId: cid, curriculumKey: key }];
    }

    if (path === "/api/feedback/record") return feedback(d, method, q, body, cur);

    var pm = /^\/api\/p-dev\/(\d+)$/.exec(path);
    if (pm) return parentPayload(d, Number(pm[1]), cur);

    return [404, { error: "not found" }];
  }

  function feedback(d, method, q, body, cur) {
    var isYMD = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); };
    if (method === "GET") {
      if (!isYMD(q.get("date"))) return [400, { error: "date=YYYY-MM-DD 가 필요합니다." }];
      var st = ownStudent(d, q.get("studentId"));
      if (!st) return [404, { error: "학생을 찾을 수 없습니다." }];
      var row = d.records.filter(function (r) { return r.student_id === st.id && r.date === q.get("date"); })[0];
      return [200, { record: recordToClient(row) }];
    }
    var b = body || {};
    if (!isYMD(b.date)) return [400, { error: "날짜 형식이 잘못되었습니다." }];
    var stu = ownStudent(d, b.studentId);
    if (!stu) return [404, { error: "학생을 찾을 수 없습니다." }];
    var attitude = String(b.attitude == null ? "" : b.attitude).trim();
    if (ATTITUDE.indexOf(attitude) < 0) return [400, { error: "수업태도는 상·중·하 만 됩니다." }];
    var prev = d.records.filter(function (r) { return r.student_id === stu.id && r.date === b.date; })[0] || null;
    var wk = readWeekField(b, prev ? prev.curriculum_week : null, curriculumOf(d, stu, cur));
    if (wk.error) return [400, { error: wk.error }];
    var noteRaw = String(b.note || "").trim() || null;
    var changed = !prev || prev.note_raw !== noteRaw;
    var status = changed ? (noteRaw ? "pending" : "draft") : prev.status;
    var next = Object.assign({}, prev || { id: d.nextId, student_id: stu.id, date: b.date, course_id: stu.course_id }, {
      attitude: attitude || null, progress: String(b.progress || "").trim() || null, note_raw: noteRaw,
      internal_memo: String(b.internalMemo || "").trim() || null, curriculum_week: wk.value, status: status,
      note_ai: changed ? null : (prev ? prev.note_ai : null), updated_at: new Date().toISOString(),
    });
    var records = prev ? d.records.map(function (r) { return r.id === prev.id ? next : r; }) : d.records.concat([next]);
    write(Object.assign({}, d, { records: records, nextId: prev ? d.nextId : d.nextId + 1 }));
    if (status === "pending") mockPolish(next.id);
    return [200, { record: recordToClient(next) }];
  }

  /* 정리 워커 흉내: 원문을 그대로 학부모용 문장으로 옮긴다 */
  function mockPolish(id) {
    setTimeout(function () {
      var d = read();
      write(Object.assign({}, d, {
        records: d.records.map(function (r) {
          return r.id === id && r.status === "pending" ? Object.assign({}, r, { note_ai: r.note_raw, status: "done" }) : r;
        }),
      }));
    }, MOCK_POLISH_MS);
  }

  /* 학부모 자료: lib/progress-public.js 와 같은 화이트리스트(정리된 note_ai 만) */
  function parentPayload(d, sid, cur) {
    var stu = d.students.filter(function (s) { return s.id === sid; })[0];
    if (!stu) return [404, { error: "not found" }];
    var has = curriculumOf(d, stu, cur);
    var progress = has ? {
      title: cur.title, totalWeeks: cur.totalWeeks, sections: cur.sections, weeks: cur.weeks,
      currentWeek: currentWeekOf(d, sid),
      feedback: weekRecords(d, sid).filter(function (r) { return r.status === "done" && r.note_ai && String(r.note_ai).trim(); })
        .map(function (r) { return { date: r.date, week: r.curriculum_week, note: r.note_ai }; }),
    } : null;
    return [200, { student: { name: stu.name }, branch: { name: "미리보기" }, progress: progress }];
  }

  /* ── fetch 가로채기 ── */
  window.fetch = function (input, init) {
    var url = new URL(typeof input === "string" ? input : input.url, location.href);
    var at = url.pathname.indexOf("/api/");
    if (at < 0) return realFetch(input, init);
    var path = url.pathname.slice(at);
    var method = ((init && init.method) || "GET").toUpperCase();
    var body = null;
    try { body = init && init.body ? JSON.parse(init.body) : null; } catch (e) { return Promise.resolve(json(400, { error: "bad json" })); }
    return loadCurriculum().then(function (cur) {
      var out = handle(method, path, url.searchParams, body, cur);
      return json(out[0], out[1]);
    });
  };
  function json(status, obj) {
    return new Response(JSON.stringify(obj), { status: status, headers: { "Content-Type": "application/json; charset=utf-8" } });
  }

  window.ProgressMock = {
    setRole: function (r) { localStorage.setItem(ROLE_KEY, r === "teacher" ? "teacher" : "master"); },
    reset: function () { localStorage.removeItem(DATA_KEY); },
  };
})();
