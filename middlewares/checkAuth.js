const checkAuth = (req, res, next) => {
    // 세션에 사용자 정보가 있는지 확인 (로그인 여부만 체크)
    if (req.session.user) {
        next(); // 로그인되어 있다면 다음(라우터)으로 진행
    } else {
        // 로그인이 안 되어 있다면 401 Unauthorized 반환
        return res.status(401).json({ error: "로그인이 필요합니다." });
    }
};

module.exports = checkAuth;