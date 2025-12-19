module.exports = (req, res, next) => {
  if (!req.session.user) {
    return res.status(401).json({ error: "로그인이 필요합니다." });
  }

  if (req.session.user.role !== "student") {
    return res.status(403).json({ error: "학생 전용 기능입니다." });
  }

  next();
};

