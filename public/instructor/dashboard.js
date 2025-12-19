// ===============================
// 교수 대시보드 초기 로딩
// ===============================
async function loadDashboard() {
  try {
    const res = await fetch("/auth/me", {
      credentials: "same-origin"
    });

    if (!res.ok) return; // 401이면 auth.js가 로그인으로 보냄

    const data = await res.json();
    const user = data.user;

    // ------------------------------
    // 교수 정보 표시
    // ------------------------------
    document.getElementById("profName").innerText = user.name;
    document.getElementById("profUserId").innerText = user.user_id;
    document.getElementById("profDept").innerText =
      user.department ? user.department.name : "-";

    // 다음 단계에서 과목 불러오기 예정
    loadCourses();

  } catch (err) {
    console.error(err);
    alert("서버 오류 (대시보드)");
  }
}

// ===============================
// 맡은 과목 불러오기 
// ===============================
async function loadCourses() {
  const courseList = document.getElementById("courseList");
  courseList.innerHTML = "<p class='muted'>과목을 불러오는 중...</p>";

  try {
    const res = await fetch("/instructor/courses", {
      credentials: "same-origin"
    });

    if (!res.ok) {
      // 401이면 auth.js가 자동으로 로그인 페이지로 이동시킴
      courseList.innerHTML = "<p class='muted'>과목을 불러오지 못했습니다.</p>";
      return;
    }

    const data = await res.json();

    courseList.innerHTML = "";

    if (data.courses.length === 0) {
      courseList.innerHTML = "<p class='muted'>담당 과목이 없습니다.</p>";
      return;
    }

    data.courses.forEach(course => {
      const btn = document.createElement("button");
      btn.innerText = course.name;
      btn.classList.add("course-btn");

      btn.onclick = () => {
        document
          .querySelectorAll(".course-btn")
          .forEach(b => b.classList.remove("active"));

        btn.classList.add("active");
        selectCourse(course);
      };

      courseList.appendChild(btn);
    });

    

  } catch (err) {
    console.error(err);
    courseList.innerHTML = "<p class='muted'>서버 오류</p>";
  }
}


// ===============================
// 과목 선택 시
// ===============================
function selectCourse(course) {
  // 1. 선택된 과목 정보 표시
    document.getElementById("selectedCourseInfo").innerText =
        `${course.name} (${course.semester ?? "-"})`;

    
    
    
    renderWeeks(course.id, course.name);
}

// ===============================
// 주차 렌더링
// ===============================
function renderWeeks(courseId, courseName) {
  const weekList = document.getElementById("weekList");
  weekList.innerHTML = "";

  for (let week = 1; week <= 16; week++) {
    const btn = document.createElement("button");
    btn.innerText = `${week}주차`;
    btn.onclick = () => {
      location.href =
        `/instructor/attendance.html?courseId=${courseId}&week=${week}`;
    };
    weekList.appendChild(btn);
  }
  // 2. ⭐️ 과목 관리 버튼 섹션 (새 컨테이너 필요)
    const actionGroup = document.createElement("div");
    actionGroup.style.marginTop = '15px';
    actionGroup.style.display = 'flex';
    actionGroup.style.gap = '10px';

    // 2-1. ⭐️ 수강생 목록 버튼 추가
    const studentListBtn = document.createElement("button");
    studentListBtn.innerText = "👥 수강생 목록 보기";
    studentListBtn.classList.add("action-button-large"); // 기존 CSS 재사용 또는 새 클래스 추가
    studentListBtn.style.backgroundColor = '#2ecc71'; // 초록색 계열로 변경
    studentListBtn.style.width = 'auto'; // 버튼 너비 자동 조절
    
    studentListBtn.onclick = () => {
        showStudentList(courseId, courseName); // ⭐️ 새로 정의할 함수 호출
    };
    actionGroup.appendChild(studentListBtn);
    
    // 2-2. 공지 관리 버튼 (기존 로직 유지)
    const noticeBtn = document.createElement("button");
    noticeBtn.innerText = "📣 공지 관리 페이지 이동";
    noticeBtn.classList.add("action-button-large"); 
    noticeBtn.style.width = 'auto';
    
    noticeBtn.onclick = () => {
        location.href =
            `/instructor/notice.html?courseId=${courseId}&courseName=${courseName}`;
    };
    actionGroup.appendChild(noticeBtn);

    // 2-3. ⭐️ 공강 투표 관리 버튼 추가
  const voteBtn = document.createElement("button");
  voteBtn.innerText = "📊 공강 투표 관리";
  voteBtn.classList.add("action-button-large");
  voteBtn.style.width = 'auto';
  voteBtn.style.backgroundColor = '#f39c12'; // 주황 계열
  voteBtn.onclick = () => {
      location.href = `/instructor/vote.html?courseId=${courseId}&courseName=${courseName}`;
  };
  actionGroup.appendChild(voteBtn);

    // 3. weekList 영역에 버튼 그룹 삽입
    weekList.appendChild(actionGroup);
}
// 3. ⭐️ 수강생 목록 표시 및 채팅 기능 함수 추가 (모달/새 페이지 대신 간단한 새 페이지로 이동)
// 이 함수는 수강생 목록을 보여주는 전용 페이지로 이동하게 합니다.
function showStudentList(courseId, courseName) {
    // 수강생 목록 및 채팅 기능이 구현된 새 페이지로 이동합니다.
    location.href = `/instructor/student_list.html?courseId=${courseId}&courseName=${courseName}`;
}

// ===============================
// 로그아웃
// ===============================
document.getElementById("logoutBtn").onclick = async () => {
  await fetch("/auth/logout", {
    method: "POST",
    credentials: "same-origin"
  });
  location.href = "/login.html";
};

document.addEventListener("DOMContentLoaded", async () => {
  const ok = await ensureLoggedIn("instructor");
  if (!ok) return;

  loadDashboard();
});


 /* ======================================================
   [최종 통합본] 알림 목록 로드 및 스마트 이동 처리
====================================================== */
async function loadNotifications() {
    try {
        // 💡 1. 반드시 /instructor/ 경로여야 로그아웃되지 않습니다.
        const res = await fetch("/instructor/notifications");
        if (!res.ok) throw new Error("알림 로드 실패");

        const data = await res.json();
        const listEl = document.getElementById("notificationList");
        const countEl = document.getElementById("notificationCount");

        listEl.innerHTML = "";

        // 알림 배지 업데이트
        if (data.unreadCount > 0) {
            countEl.textContent = data.unreadCount;
            countEl.style.display = "block";
        } else {
            countEl.style.display = "none";
        }

        if (data.notifications.length === 0) {
            listEl.innerHTML = '<div style="padding:10px; text-align:center;">새 알림이 없습니다.</div>';
            return;
        }

        data.notifications.forEach(noti => {
            const item = document.createElement("div");
            item.className = "dropdown-item";
            if (!noti.is_read) item.classList.add("unread");

            // 💡 아이콘 분기 로직
            let icon = "🔔"; 
            if (noti.type === "attendance_appeal") icon = "❓";
            else if (noti.type === "absence_request" || noti.type === "absence") icon = "📄";
            else if (noti.type === "vote") icon = "🗳️";

            item.innerHTML = `
                <div class="noti-content">
                    <span style="font-size: 1.1em; margin-right: 5px;">${icon}</span>
                    <strong>${noti.title}</strong><br/>
                    <small style="color: #666;">${noti.message}</small>
                </div>`;

            // 삭제 버튼 (교수용 경로 적용)
            const delBtn = document.createElement("button");
            delBtn.className = "noti-delete";
            delBtn.textContent = "✕";
            delBtn.onclick = async (e) => {
                e.stopPropagation();
                if (!confirm("이 알림을 삭제할까요?")) return;
                const delRes = await fetch(`/instructor/notifications/${noti.id}`, { method: "DELETE" });
                if (delRes.ok) {
                    item.remove();
                    loadUnreadCount(); 
                }
            };

            // 알림 클릭 시 이동 로직
            item.onclick = async () => {
                // 💡 교수용 읽음 처리 경로
                await fetch(`/instructor/notifications/${noti.id}/read`, { method: "POST" });
                item.classList.remove("unread");
                loadUnreadCount(); // 하단에 정의된 함수 호출
                document.getElementById("notificationDropdown").style.display = "none";

                if (!noti.link_url) return;
                const link = typeof noti.link_url === "string" ? JSON.parse(noti.link_url) : noti.link_url;
                const moveType = link.type || link.kind;

                setTimeout(() => {
        // 1. 공결/이의 신청 (이미 해결됨)
        if (moveType === "attendance_appeal") {
            location.href = "/instructor/requests.html?tab=appeal";
            return;
        } 
        if (moveType === "absence" || moveType === "absence_request") {
            location.href = "/instructor/requests.html?tab=absence";
            return;
        } 

        // 2. 📢 공지사항 관련 이동 (수정 부분)
        if (moveType === "announcement") {
            // 💡 url이 직접 있으면 그곳으로, 없으면 courseId를 이용해 공지 관리 페이지로 이동
            const targetUrl = link.url || `/instructor/notice.html?courseId=${link.courseId}`;
            if (targetUrl) {
                location.href = targetUrl;
            } else {
                console.warn("공지사항 이동 경로를 찾을 수 없습니다.", link);
            }
            return;
        }

        // 3. 일반 출석 관리 이동
        if (moveType === "attendance" && link.courseId) {
            location.href = `/instructor/attendance.html?courseId=${link.courseId}&week=${link.week}`;
            return;
        }

        // 4. 채팅 알림
        if (moveType === "chat") {
            location.href = `/chat/chat_room.html?courseId=${link.courseId}&targetId=${link.targetId}`;
            return;
        }
    }, 50);
};

            item.appendChild(delBtn);
            listEl.appendChild(item);
        });
    } catch (err) {
        console.error("알림 로드 오류:", err);
    }
}

    // 드롭다운 열기/닫기
        function toggleDropdown() {
            const dropdown = document.getElementById('notificationDropdown');
            dropdown.style.display = dropdown.style.display === 'block' ? 'none' : 'block';
            if (dropdown.style.display === 'block') {
                loadNotifications(); // 열 때마다 최신 알림 로드
            }
        }

    function openChatRoom(targetId, courseId) {
    location.href =`/chat/chat_room.html?targetId=${targetId}&courseId=${courseId}`;
    }
    
    function goChat() {
    location.href = "/instructor/messages.html";
    }


async function loadUnreadCount() {
    try {
        const res = await fetch("/instructor/notifications");
        if (!res.ok) return;
        const data = await res.json();
        const countEl = document.getElementById("notificationCount");
        if (countEl) {
            if (data.unreadCount > 0) {
                countEl.textContent = data.unreadCount;
                countEl.style.display = "block";
            } else {
                countEl.style.display = "none";
            }
        }
    } catch (e) { console.error(e); }
}



    // 기존 loadCourses 함수 호출 부분에 loadNotifications 추가

    loadNotifications(); // 페이지 로드 시 알림도 함께 로드


