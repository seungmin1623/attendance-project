const absenceBtn = document.getElementById("absenceBtn");
const appealBtn = document.getElementById("appealBtn");
const requestButtons = document.getElementById("requestButtons");
const absenceFormArea = document.getElementById("absenceFormArea");

// ⭐ 현재 선택 주차의 session_id
let currentSessionId = null;

document.addEventListener("DOMContentLoaded", async () => {
  const absenceFile = document.getElementById("absenceFile");
  const submitAbsenceBtn = document.getElementById("submitAbsenceBtn");
  const cancelAbsenceBtn = document.getElementById("cancelAbsenceBtn");

  // 🔐 로그인 확인
  const ok = await ensureLoggedIn("student");
  if (!ok) return;

  const params = new URLSearchParams(window.location.search);
  const courseId = params.get("courseId");
  const targetWeek = params.get("week"); // ⭐️ 추가: URL에서 week 파라미터 읽기

  let selectedWeek = null;

  /* ===============================
     과목 정보
  =============================== */
  async function loadCourseInfo() {
    try {
      const res = await fetch(
        `/student/courses/${courseId}/info`,
        { credentials: "same-origin" }
      );
      if (!res.ok) return;

      const data = await res.json();
      document.getElementById("courseName").innerText = data.courseName;
      document.getElementById("semesterName").innerText = data.semesterName;
      document.getElementById("instructorName").innerText = data.instructorName;
    } catch (err) {
      console.error(err);
      alert("서버 오류 (과목 정보)");
    }
  }

  /* ===============================
      주차 버튼 (수정됨)
  =============================== */
  function renderWeeks() {
    const container = document.getElementById("weekButtons");
    container.innerHTML = "";

    for (let i = 1; i <= 15; i++) {
      const btn = document.createElement("button");
      btn.id = `week-btn-${i}`; // ⭐️ 추가: 자동 선택을 위해 각 버튼에 고유 ID 부여
      btn.innerText = `${i}주차`;
      btn.style.marginRight = "6px";
      btn.addEventListener("click", () => loadAttendanceStatus(i));
      container.appendChild(btn);
    }
  }

  /* ===============================
     공결 / 이의 버튼 표시
  =============================== */
  function updateRequestButtons(session, record) {
    requestButtons.style.display = "none";
    absenceBtn.style.display = "none";
    appealBtn.style.display = "none";
    absenceFormArea.style.display = "none";

    if (!session) return;

    // 출석 시작 전 → 공결만
    if (!record || session.state === "waiting") {
      requestButtons.style.display = "block";
      absenceBtn.style.display = "inline-block";
      return;
    }

    // 출석 마감 후 + 지각/결석
    if (
      session.state === "closed" &&
      record &&
      [2, 3].includes(record.status)
    ) {
      requestButtons.style.display = "block";
      absenceBtn.style.display = "inline-block";
      appealBtn.style.display = "inline-block";
    }
  }

/* ===============================
   주차별 출석 상태 조회
=============================== */
async function loadAttendanceStatus(week) {
  selectedWeek = week;
  currentSessionId = null;

  document.getElementById("selectedWeek").innerText = `${week}주차`;
  document.getElementById("attendanceState").innerText = "조회 중...";
  document.getElementById("checkinBtn").style.display = "none";

  try {
    // ✅ attendance 조회 (sessions API 사용 ❌)
    const res = await fetch(
      `/student/courses/${courseId}/attendance`,
      { credentials: "same-origin" }
    );
    if (!res.ok) return;

    const data = await res.json();

    // ⭐ 해당 주차 데이터 찾기
    const record = data.attendance.find(r => r.week === week);

    // ⭐ 출석 시작 전이어도 session_id는 여기서 확보
    currentSessionId = record?.session_id || null;

    const session = {
      state: record?.state || "waiting",
    };

    updateRequestButtons(session, record);

    // 출석 시작 전
    if (!record || record.state === "waiting") {
      document.getElementById("attendanceState").innerText = "출석 시작 전";
      return;
    }

    // 출석 결과 존재
    if (record.status !== null) {
      const statusText = {
        1: "출석 완료",
        2: "지각 처리",
        3: "결석 처리",
        4: "공결 처리"
      };
      document.getElementById("attendanceState").innerText =
        statusText[record.status];
      return;
    }

    // 출석 진행 상태
    const stateText = {
      open: "출석 가능",
      closed: "출석 마감",
      edit: "수정 중"
    };

    document.getElementById("attendanceState").innerText =
      stateText[record.state] || record.state;

    if (record.mode === "electronic" && record.state === "open") {
      document.getElementById("checkinBtn").style.display = "inline-block";
    }

  } catch (err) {
    console.error(err);
    document.getElementById("attendanceState").innerText = "서버 오류";
  }
}

  /* ===============================
     출석하기
  =============================== */
  document.getElementById("checkinBtn").addEventListener("click", async () => {
    if (!selectedWeek) {
      alert("주차를 먼저 선택하세요.");
      return;
    }

    try {
      const res = await fetch(
        `/student/attendance/${courseId}/${selectedWeek}/checkin`,
        { method: "POST", credentials: "same-origin" }
      );

      const data = await res.json();
      alert(data.message || "출석 완료");
      loadAttendanceStatus(selectedWeek);
    } catch (err) {
      console.error(err);
      alert("서버 오류");
    }
  });

  /* ===============================
     📄 공결 신청
  =============================== */
  absenceBtn.addEventListener("click", () => {
    if (!selectedWeek) {
      alert("주차를 먼저 선택하세요.");
      return;
    }
    absenceFormArea.style.display = "block";
  });

  submitAbsenceBtn.addEventListener("click", async () => {
    const reason = document.querySelector("#absenceReason").value.trim();

    if (!reason) {
      alert("공결 사유를 입력하세요.");
      return;
    }

    if (!currentSessionId) {
      alert("출석 세션 정보를 찾을 수 없습니다.");
      return;
    }

    const formData = new FormData();
    formData.append("reason_type", "기타");
    formData.append("reason_text", reason);
    formData.append("session_id", currentSessionId);

    if (absenceFile.files.length > 0) {
      formData.append("attachment", absenceFile.files[0]);
    }

    try {
      const res = await fetch(
        `/student/courses/${courseId}/weeks/${selectedWeek}/absence`,
        {
          method: "POST",
          credentials: "same-origin",
          body: formData,
        }
      );

      const data = await res.json();
      alert(data.message || data.error);

      absenceFormArea.style.display = "none";
      document.querySelector("#absenceReason").value = "";
      absenceFile.value = "";

      loadAttendanceStatus(selectedWeek);
    } catch (err) {
      console.error(err);
      alert("서버 오류 (공결 신청)");
    }
  });

  cancelAbsenceBtn.addEventListener("click", () => {
    absenceFormArea.style.display = "none";
    document.querySelector("#absenceReason").value = "";
    absenceFile.value = "";
  });

  /* ===============================
     ✉️ 이의 신청
  =============================== */
  appealBtn.addEventListener("click", async () => {
    if (!selectedWeek) {
      alert("주차를 먼저 선택하세요.");
      return;
    }

    const message = prompt("이의 신청 사유를 입력하세요.");
    if (!message) return;

    try {
      const res1 = await fetch(
        `/student/courses/${courseId}/attendance`,
        { credentials: "same-origin" }
      );
      const data1 = await res1.json();
      const record = data1.attendance.find(r => r.week === selectedWeek);

      if (!record || !record.recordId) {
        alert("출석 기록을 찾을 수 없습니다.");
        return;
      }

      const res = await fetch(
        `/student/attendance/${record.recordId}/appeal`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ message }),
        }
      );

      const data = await res.json();
      alert(data.message || data.error);
      loadAttendanceStatus(selectedWeek);
    } catch (err) {
      console.error(err);
      alert("서버 오류 (이의 신청)");
    }
  });

  /* ===============================
     초기 실행
  =============================== */
  await loadCourseInfo();
  renderWeeks();


  // 2. ⭐️ 알림을 통해 들어온 경우 해당 주차 자동 클릭 로직 추가
  if (targetWeek) {
    setTimeout(() => {
        const autoBtn = document.getElementById(`week-btn-${targetWeek}`);
        if (autoBtn) {
            console.log(`알림에 의해 ${targetWeek}주차 자동 선택됨`);
            autoBtn.click(); // 여기서 loadAttendanceStatus(targetWeek)가 실행됨
        }
    }, 200);
  }
});
