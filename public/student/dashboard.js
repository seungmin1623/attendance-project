// ===============================
// 학생 대시보드 로딩
// ===============================
async function loadStudentDashboard() {
  try {
    // -------------------------------
    // 1) 로그인한 사용자 정보
    // -------------------------------
    const meRes = await fetch("/auth/me", {
      credentials: "same-origin",
    });

    if (!meRes.ok) return; // 401이면 auth.js가 로그인으로 이동

    const meData = await meRes.json();
    const user = meData.user;

    // 학생 정보 표시
    document.getElementById("studentName").innerText = user.name;
    document.getElementById("studentUserId").innerText = user.user_id;
    document.getElementById("studentDept").innerText =
      user.department ? user.department.name : "-";

    // -------------------------------
    // 2) 수강 과목 조회
    // -------------------------------
    const courseRes = await fetch("/student/courses", {
      credentials: "same-origin",
    });

    if (!courseRes.ok) {
      document.getElementById("courseHint").innerText =
        "수강 과목을 불러오지 못했습니다.";
      return;
    }

    const courseData = await courseRes.json();
    renderCourses(courseData.courses);

  } catch (err) {
    console.error(err);
    alert("서버 오류 (학생 대시보드)");
  }
}

// ===============================
// 수강 과목 렌더링
// ===============================
function renderCourses(courses) {
  const hint = document.getElementById("courseHint");
  const grid = document.getElementById("courseGrid");
  if (!grid) return;

  grid.innerHTML = "";

  if (!courses || courses.length === 0) {
    hint.innerText = "수강 중인 과목이 없습니다.";
    return;
  }

  hint.innerText = "";

  courses.forEach((c) => {
    console.log(c);
    const card = document.createElement("div");
    card.className = "course-card";

    card.innerHTML = `
        <div class="course-title">${c.courseName}</div>
        <div class="course-semester">${c.semesterName}</div>
        <div class="course-instructor">담당교수: ${c.instructorName}</div>

        <div class="course-action">
          <a href="/student/attendance.html?courseId=${c.courseId}">
            출석 현황 보기 →
          </a>
        </div>

        <div class="course-action" style="margin-top:6px; color:#10b981; cursor:pointer;">
          💬 교수님께 메시지 보내기 →
        </div>
      `;

    card.onclick = () => {
      location.href = `/student/attendance.html?courseId=${c.courseId}`;
    };

      card.querySelector(".course-action:last-child").onclick = (e) => {
    e.stopPropagation(); // 카드 클릭 방지
    location.href =
      `/chat/chat_room.html?courseId=${c.courseId}&targetId=${c.instructorId}`;
  };

    grid.appendChild(card);
  });
}

// ===============================
// 로그아웃
// ===============================
document.getElementById("logoutBtn").addEventListener("click", async () => {
  await fetch("/auth/logout", {
    method: "POST",
    credentials: "same-origin",
  });

  location.href = "/login.html";
});

// ===============================
// 최초 실행 (🔥 핵심)
// ===============================
document.addEventListener("DOMContentLoaded", async () => {
  const ok = await ensureLoggedIn("student");
  if (!ok) return;

  loadStudentDashboard();
});


/////////////////////////

async function loadNotifications() {
    try {
        const res = await fetch("/student/notifications");
        const data = await res.json();

        const list = document.getElementById("notificationList");
        const count = document.getElementById("notificationCount");

        list.innerHTML = "";

        // 1) 읽지 않은 알림 개수 업데이트
        if (data.unreadCount > 0) {
            count.textContent = data.unreadCount;
            count.style.display = "block";
        } else {
            count.style.display = "none";
        }

        if (data.notifications.length === 0) {
            list.innerHTML = `<div style="padding:10px;text-align:center;">알림 없음</div>`;
            return;
        }

        // 2) 알림 목록 렌더링
        data.notifications.forEach(n => {
            const item = document.createElement("div");
            item.className = "dropdown-item";
            if (!n.is_read) item.classList.add("unread");

            // 💡 [기능 통합] 알림 타입에 따른 아이콘 설정 (n.type 기준)
            let icon = "🔔"; 
            if (n.type === "announcement") icon = "📢";
            else if (n.type === "vote") icon = "🗳️";
            else if (n.type === "attendance" || n.type === "attendance_updated") icon = "📝";
            else if (n.type === "absence_approved") icon = "✅";
            else if (n.type === "absence_rejected") icon = "❌";

            // 알림 내용 구성 (조원분의 레이아웃 유지)
            item.innerHTML = `
                <div class="noti-content">
                    <span style="font-size: 1.1em; margin-right: 5px;">${icon}</span>
                    <strong>${n.title}</strong><br/>
                    <small style="color: #666;">${n.message}</small>
                </div>
            `;

            // ❌ 삭제 버튼 로직 (기존 기능 유지)
            const del = document.createElement("button");
            del.className = "noti-delete";
            del.textContent = "✕";
            del.onclick = async (e) => {
                e.stopPropagation();
                if (!confirm("이 알림을 삭제할까요?")) return;
                const res = await fetch(`/student/notifications/${n.id}`, { method: "DELETE" });
                if (res.ok) {
                    item.remove();
                    loadUnreadCount();
                }
            };

            // 🖱️ 알림 클릭 시 이동 로직 (조원분의 link.type와 kind를 모두 대응)
            item.onclick = async () => {
                await fetch(`/student/notifications/${n.id}/read`, { method: "POST" });
                loadUnreadCount(); 
                document.getElementById("notificationDropdown").style.display = "none";
                item.classList.remove("unread");

                if (!n.link_url) return;

                const link = typeof n.link_url === "string" ? JSON.parse(n.link_url) : n.link_url;

                setTimeout(() => {
                    // 알림 데이터 내의 kind 또는 type 추출
                    const moveType = link.kind || link.type;

                    // 🔔 출석/결석/공결 관련 이동 (courseId와 week 파라미터 조합)
                    if (
                        ["attendance", "attendance_updated", "absence_approved", "absence_rejected", "absence"].includes(moveType) &&
                        link.courseId
                    ) {
                        let targetUrl = `/student/attendance.html?courseId=${link.courseId}`;
                        if (link.week) targetUrl += `&week=${link.week}`;
                        location.href = targetUrl;
                    } 
                    // 🔔 투표 알림 이동
                    else if (moveType === "vote" && link.voteId) {
                        location.href = `/student/vote.html?voteId=${link.voteId}`;
                    }
                    // 🔔 채팅 알림 이동
                    else if (moveType === "chat") {
                        location.href = `/chat/chat_room.html?courseId=${link.courseId}&targetId=${link.targetId}`;
                    }
                    // 🔔 기타 공지사항 등
                    else if (moveType === "announcement" && link.url) {
                        location.href = link.url;
                    }
                    else {
                        console.warn("이동 경로를 찾을 수 없는 알림입니다.", link);
                    }
                }, 50);
            };

            item.appendChild(del);
            list.appendChild(item);
        });
    } catch (err) {
        console.error("알림 로딩 오류:", err);
    }
}

                function toggleDropdown() {
                const d = document.getElementById("notificationDropdown");
                const open = d.style.display === "block";

                d.style.display = open ? "none" : "block";

                if (!open) {
                    loadNotifications();
                }
                }

                async function loadUnreadCount() {
  try {
    const res = await fetch("/student/notifications");
    if (!res.ok) return;

    const data = await res.json();
    const countEl = document.getElementById("notificationCount");

    if (data.unreadCount > 0) {
      countEl.textContent = data.unreadCount;
      countEl.style.display = "block";
    } else {
      countEl.style.display = "none";
    }
  } catch (e) {
    console.error("알림 개수 로드 실패", e);
  }
}
        loadUnreadCount();