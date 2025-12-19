// URL에서 courseId 가져오기
const params = new URLSearchParams(window.location.search);
const courseId = params.get("courseId");

// 과목명은 일단 mock
const mockCourseName = "웹프로그래밍";

document.getElementById("courseTitle").innerText =
  `${mockCourseName} - 주차 선택`;

// 1~15주 버튼 생성
const container = document.getElementById("weeksContainer");

for (let week = 1; week <= 15; week++) {
  const btn = document.createElement("button");
  btn.innerText = `${week}주차`;
  btn.onclick = () => {
    goToAttendance(week);
  };
  container.appendChild(btn);
}

// 출석 관리 화면으로 이동
function goToAttendance(week) {
  location.href =
    `/instructor/attendance.html?courseId=${courseId}&week=${week}`;
}

document.addEventListener("DOMContentLoaded", async () => {
  const ok = await ensureLoggedIn("instructor");
  if (!ok) return;
});
