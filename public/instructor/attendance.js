// ===============================
// URL 파라미터
// ===============================
const params = new URLSearchParams(window.location.search);
const courseId = params.get("courseId");
const week = params.get("week");

// ===============================
// 제목 표시
// ===============================
document.getElementById("title").innerText =
  `과목 ${courseId} - ${week}주차 출석 관리`;

// ===============================
// 출석 상태 텍스트
// ===============================
const STATUS = {
  0: "미정",
  1: "출석",
  2: "지각",
  3: "결석",
  4: "공결",
};

const STATE_TEXT = {
  waiting: "출석 시작 전",
  open: "🟢 출석 진행 중",
  closed: "🔴 출석 마감",
  edit: "✏️ 수정 중",
};

let students = [];
let currentSessionState = "waiting";
let currentSessionMode = null;

// ===============================
// 출석 상태 변경 가능 여부 판단
// ===============================
function canEditStatus() {
  // 출석 시작 전
  if (currentSessionState === "waiting") return false;

  // 마감 상태
  if (currentSessionState === "closed") return false;

  // 전자출결 → 수정 모드에서만 가능
  if (currentSessionMode === "electronic") {
    return currentSessionState === "edit";
  }

  // 호명출결 → open 또는 edit 가능
  if (currentSessionMode === "manual") {
    return currentSessionState === "open" || currentSessionState === "edit";
  }

  return false;
}

// ===============================
// 출석 데이터 조회
// ===============================
async function loadAttendance() {
  try {
    const res = await fetch(
      `/instructor/courses/${courseId}/weeks/${week}/attendance`,
      { credentials: "same-origin" }
    );

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "출석 데이터 조회 실패");
      return;
    }

    const data = await res.json();

    // 세션 상태 저장
    currentSessionState = data.session.state;
    currentSessionMode = data.session.mode;

    // 상단 정보
    document.getElementById("courseName").innerText =
      data.course?.name || "과목 정보 없음";
    document.getElementById("weekInfo").innerText = `${week}주차`;
    document.getElementById("sessionState").innerText =
      STATE_TEXT[currentSessionState] || currentSessionState;

    students = data.students;
    renderStudents();

    // 출석 방식 라디오 반영
    if (currentSessionMode) {
      const radio = document.querySelector(
        `input[name="mode"][value="${currentSessionMode}"]`
      );
      if (radio) radio.checked = true;
    }

  } catch (err) {
    console.error(err);
    alert("네트워크 오류 (출석 조회)");
  }
}

// ===============================
// 학생 목록 렌더링
// ===============================
function renderStudents() {
  const tbody = document.getElementById("studentTableBody");
  tbody.innerHTML = "";

  const sessionState = document.getElementById("sessionState").innerText;
  const isEditable =
    sessionState.includes("✏️") ||  // edit
    (sessionState.includes("🟢") && getSelectedMode() === "manual");

  students.forEach((s) => {
    const tr = document.createElement("tr");

    // ===============================
    // ⭐ 이의 신청된 학생 강조
    // ===============================
    if (s.hasAppeal) {
      tr.classList.add("appeal-row");
    }

    const options = Object.entries(STATUS)
      .map(
        ([value, label]) =>
          `<option value="${value}" ${
            Number(value) === s.status ? "selected" : ""
          }>${label}</option>`
      )
      .join("");

    tr.innerHTML = `
      <td>${s.name}</td>
      <td>
        <select
          ${isEditable ? "" : "disabled"}
          onchange="changeStatus(${s.id}, this.value, this)">
          ${options}
        </select>
      </td>
    `;

    tbody.appendChild(tr);
  });

  updateSummary();
}

function getSelectedMode() {
  const checked = document.querySelector('input[name="mode"]:checked');
  return checked ? checked.value : null;
}

// ===============================
// 출석 상태 변경
// ===============================
async function changeStatus(studentId, status, selectEl) {
  const prev = selectEl.getAttribute("data-prev");

  try {
    const res = await fetch(
      `/instructor/courses/${courseId}/weeks/${week}/student/${studentId}/status`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status: Number(status) }),
      }
    );

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "출석 상태 변경 실패");
      selectEl.value = prev; // 🔥 서버에서 막히면 원복
      return;
    }

    selectEl.setAttribute("data-prev", status);
    await loadAttendance();

  } catch (err) {
    console.error(err);
    selectEl.value = prev;
    alert("네트워크 오류 (상태 변경)");
  }
}

// ===============================
// 출석 요약
// ===============================
function updateSummary() {
  const count = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  students.forEach((s) => count[s.status]++);

  document.getElementById("summary").innerText =
    `출석 ${count[1]} / 지각 ${count[2]} / 결석 ${count[3]} / 공결 ${count[4]} / 미정 ${count[0]}`;
}

// ===============================
// 출석 방식 저장
// ===============================
async function saveMode() {
  const selected = document.querySelector('input[name="mode"]:checked');
  if (!selected) {
    alert("출석 방식을 선택하세요.");
    return false;
  }

  try {
    const res = await fetch(
      `/instructor/courses/${courseId}/weeks/${week}/mode`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ mode: selected.value }),
      }
    );

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "출석 방식 저장 실패");
      return false;
    }

    return true;

  } catch (err) {
    console.error(err);
    alert("네트워크 오류 (출석 방식 저장)");
    return false;
  }
}

// ===============================
// 출석 제어
// ===============================
async function controlSession(action) {
  try {
    const res = await fetch(
      `/instructor/courses/${courseId}/weeks/${week}/${action}`,
      {
        method: "POST",
        credentials: "same-origin",
      }
    );

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || "출석 제어 실패");
      return;
    }

    if (action === "start") alert("출석이 시작되었습니다.");
    if (action === "finish") alert("출석이 마감되었습니다.");
    if (action === "edit") alert("수정 모드로 전환되었습니다.");

    await loadAttendance();

  } catch (err) {
    console.error(err);
    alert("네트워크 오류 (출석 제어)");
  }
}

// ===============================
// 버튼 이벤트
// ===============================
document.getElementById("startBtn").addEventListener("click", async () => {
  const ok = await saveMode();
  if (!ok) return;
  await controlSession("start");
});

document.getElementById("finishBtn").addEventListener("click", () => {
  controlSession("finish");
});

document.getElementById("editBtn").addEventListener("click", () => {
  controlSession("edit");
});

document.addEventListener("DOMContentLoaded", async () => {
  const ok = await ensureLoggedIn("instructor");
  if (!ok) return;

  loadAttendance();

  if (currentSessionState === "closed") {
    // 이의 처리 목적으로 들어온 경우 → 바로 수정모드 전환
    await controlSession("edit");
  }
});