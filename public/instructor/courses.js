async function loadCourses() {
  try {
    const res = await fetch("/instructor/courses", {
      credentials: "same-origin"
    });

    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "과목 목록 조회 실패");
      return;
    }

    const tbody = document.getElementById("courseTableBody");
    tbody.innerHTML = "";

    data.courses.forEach(course => {
      const tr = document.createElement("tr");

      tr.innerHTML = `
        <td>${course.name}</td>
        <td>${course.semester ?? "-"}</td>
        <td>${course.department ?? "-"}</td>
        <td>
          <button onclick="goToWeeks(${course.id})">
            출석 관리
          </button>
        </td>
      `;

      tbody.appendChild(tr);
    });

  } catch (err) {
    console.error(err);
    alert("서버 오류 (과목 목록)");
  }
}

function goToWeeks(courseId) {
  location.href = `./weeks.html?courseId=${courseId}`;
}

document.addEventListener("DOMContentLoaded", async () => {
  const ok = await ensureLoggedIn("instructor");
  if (!ok) return;

  loadCourses();
});