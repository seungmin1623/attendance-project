export async function authGuard() {
  try {
    const res = await fetch("/auth/me");

    if (!res.ok) throw new Error();

    const data = await res.json();
    return data.user; // ⭐ 로그인 유저 정보 반환
  } catch {
    location.href = "/login.html";
    throw new Error("not authenticated"); // ⭐ 이후 코드 실행 차단
  }
}
