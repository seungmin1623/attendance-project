// ===============================
// 1️⃣ fetch 전역 가로채기
// ===============================
if (!window.originalFetch) {
  window.originalFetch = window.fetch;

  window.fetch = async (...args) => {
    const res = await window.originalFetch(...args);

    if (res.status === 401) {
      // 로그인 페이지가 아닐 때만 알림을 띄우고 이동
      if (!window.location.pathname.includes("login.html")) {
        alert("세션이 만료되어 로그인 페이지로 이동합니다."); // ✨ 알림 추가
        window.location.href = "/login.html";
      }
      return new Promise(() => {}); 
    }

    return res;
  };
}

// ===============================
// 2️⃣ 페이지 진입 시 로그인 체크
// ===============================
async function ensureLoggedIn(requiredRole = null) {
  try {
    const res = await window.originalFetch("/auth/me", { credentials: "same-origin" });
    
    if (res.status === 401) {
      // 로그인 페이지가 아닐 때만 리다이렉트
      if (!window.location.pathname.includes("login.html")) {
        alert("로그인이 필요하거나 세션이 만료되었습니다."); // ✨ 순서 변경
        window.location.href = "/login.html";
      }
      return false;
    }

    const data = await res.json();

    if (requiredRole && data.user.role !== requiredRole) {
      alert("접근 권한이 없습니다.");
      window.location.href = "/index.html";
      return false;
    }

    return true;
  } catch (err) {
    console.error("인증 체크 실패:", err);
    return false;
  }
}