// 관리자 권한을 확인하는 미들웨어
module.exports = (req, res, next) => {
    // 1) 로그인 여부 확인 (세션 존재 여부)
    if (!req.session.user) {
        return res.status(401).json({ error: "로그인이 필요합니다." });
    }

    // 2) 관리자(admin)인지 확인
    if (req.session.user.role !== "admin") {
        return res.status(403).json({ error: "관리자만 접근 가능합니다." });
    }

    // 3) 관리자일 경우 다음 단계 실행
    next();
};
