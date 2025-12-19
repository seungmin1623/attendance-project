// middlewares/checkInstructor.js
// ✅ 교수(instructor) 권한을 확인하는 미들웨어

module.exports = (req, res, next) => {
  // 1) 로그인 여부 확인 (세션에 user 정보가 있는지 확인)
  if (!req.session.user) {
    return res.status(401).json({ error: "로그인이 필요합니다." });
  }

  // 2) 교수인지(role === "instructor") 확인
  if (req.session.user.role !== "instructor") {
    return res.status(403).json({ error: "교수만 접근 가능합니다." });
  }

  // 3) 통과 → 다음 미들웨어/핸들러로 진행
  next();
};

