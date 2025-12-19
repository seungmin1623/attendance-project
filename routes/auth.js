const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const ACTION_TYPES = require("../utils/actionTypes");
const writeAuditLog = require("../utils/auditLogger");

// Sequelize User 모델 불러오기
const { User, Department } = require("../models");

// 로그인: 교번/학번(user_id) + 비밀번호로 인증
router.post("/login", async (req, res) => {
    // #swagger.tags = ['Auth - 인증 관리']
    // #swagger.summary = '사용자 로그인'
    // #swagger.description = '교번/학번과 비밀번호를 사용하여 인증하고 세션을 생성합니다. 성공 시 역할(role)에 맞는 대시보드 URL을 반환합니다.'
    /* #swagger.parameters['obj'] = {
        in: 'body',
        description: '로그인 정보',
        schema: { $user_id: '20250001', $password: 'password123' }
    } */
    /* #swagger.responses[200] = {
        description: '로그인 성공',
        schema: { message: '로그인 성공', redirect: '/student/dashboard', user: { id: 1, name: '홍길동', role: 'student' } }
    } */
    /* #swagger.responses[401] = {
        description: '인증 실패 (아이디 불일치 또는 비밀번호 오류)',
        schema: { code: 'INVALID_ID' }
    } */
  const { user_id, password } = req.body;

  try {
    // 1) DB에서 user_id로 사용자 + 학과 찾기
    const user = await User.findOne({
      where: { user_id },
      include: {
        model: Department,
        as: "Department",
        attributes: ["id", "name"],
        required: false 
      }
    });

    console.log("👉 user 조회 결과:", user ? "존재함" : "없음");

    if (!user) {
      return res.status(401).json({ code: "INVALID_ID" });
    }

    // 2) bcrypt로 비밀번호 비교
    console.log("👉 입력 비밀번호:", password);
    console.log("👉 DB 비밀번호:", user.password);

    const isMatch = await bcrypt.compare(password, user.password);
    console.log("👉 bcrypt 결과:", isMatch);

    if (!isMatch) {
      return res.status(401).json({ code: "INVALID_PASSWORD" });
    }

    // 3) 로그인 성공 → 세션에 사용자 정보 저장 (학과 포함)
    req.session.user = {
      id: user.id,
      name: user.name,
      user_id: user.user_id,
      role: user.role,
      department: user.Department
        ? {
            id: user.Department.id,
            name: user.Department.name
          }
        : null
    };

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.LOGIN,
      targetType: "User",
      targetId: user.id,
      description: `로그인 (${user.name}, role=${user.role})`,
    });

    // 4) 역할(role)에 따라 redirect URL 반환
    let redirectUrl = "";
    if (user.role === "admin") redirectUrl = "/admin/dashboard";
    else if (user.role === "instructor") redirectUrl = "/instructor/dashboard";
    else redirectUrl = "/student/dashboard";

    // 5) 성공 응답
    return res.json({
      message: "로그인 성공",
      redirect: redirectUrl,
      user: req.session.user
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// 로그아웃: 세션 제거
router.post("/logout", (req, res) => {
  // #swagger.tags = ['Auth - 인증 관리']
  // #swagger.summary = '사용자 로그아웃 (POST)'
  // #swagger.description = '현재 세션을 파기하고 인증 쿠키(connect.sid)를 제거합니다.'
  if (!req.session) {
    return res.json({ message: "이미 로그아웃 상태입니다." });
  }

  req.session.destroy((err) => {
    if (err) {
      console.error("세션 삭제 중 오류:", err);
      return res.status(500).json({ error: "로그아웃 중 오류 발생" });
    }

    // 세션 쿠키 제거 (기본 이름: connect.sid)
    res.clearCookie("connect.sid");
    return res.json({ message: "로그아웃 되었습니다." });
  });
});

// 브라우저에서 a태그로도 쓰고 싶으면 GET 버전도 추가 가능
router.get("/logout", (req, res) => {
  
    // #swagger.tags = ['Auth - 인증 관리']
    // #swagger.summary = '사용자 로그아웃 (GET)'
    // #swagger.description = '브라우저 주소창이나 a 태그를 통한 로그아웃 요청을 처리합니다.'
  if (!req.session) {
    return res.send("이미 로그아웃 상태입니다.");
  }

  req.session.destroy((err) => {
    if (err) {
      console.error("세션 삭제 중 오류:", err);
      return res.status(500).send("로그아웃 중 오류 발생");
    }
    res.clearCookie("connect.sid");
    return res.send("로그아웃 되었습니다.");
  });
});
// ------------------------------
// 로그인한 사용자 정보 조회
// ------------------------------
router.get("/me", (req, res) => {
  
    // #swagger.tags = ['Auth - 인증 관리']
    // #swagger.summary = '현재 로그인 사용자 정보 조회'
    // #swagger.description = '현재 세션에 저장된 사용자 정보를 반환합니다. 인증 가로채기(Interceptor) 등에서 세션 유지 확인용으로 사용됩니다.'
    /* #swagger.responses[200] = {
        description: '조회 성공',
        schema: { user: { id: 1, name: '홍길동', role: 'student', department: { name: '컴퓨터공학' } } }
    } */
    /* #swagger.responses[401] = {
        description: '로그인 되어 있지 않음',
        schema: { error: '로그인이 필요합니다.' }
    } */
  if (!req.session.user) {
    return res.status(401).json({
      error: "로그인이 필요합니다."
    });
  }

  return res.json({
    user: req.session.user
  });
});

module.exports = router;
