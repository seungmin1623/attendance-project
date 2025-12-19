const express = require("express");
const session = require("express-session");
const { autoSetCurrentSemester } = require("./controllers/adminController");
require("dotenv").config();
// Sequelize 모델 불러오기
const { sequelize, Semester } = require("./models");

// 기능별 라우터 불러오기
const authRouter = require("./routes/auth.js");
const adminRouter = require("./routes/admin.js");
const instructorRouter = require("./routes/instructor.js");
const studentRouter = require("./routes/student.js");
const chatRouter = require("./routes/chat");
const noticeRouter = require("./routes/notice");
const notificationRouter = require("./routes/notification");
const voteRouter = require("./routes/vote");

const app = express();

const swaggerUi = require('swagger-ui-express');
const swaggerFile = require('./swagger-output.json'); // 자동 생성될 파일

// app 선언 이후에 작성
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerFile));


// JSON 형식 요청을 처리하기 위한 설정
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 로그인한 사용자의 정보를 서버에서 기억하기 위한 세션 설정
app.use(session({
    secret: "secret-key",
    resave: false,
    saveUninitialized: true
}));

app.use(express.static("public"));

// 서버 테스트용 기본 라우터
app.get("/", (req, res) => {
  // #swagger.summary = '서버테스트용'
    res.send("Attendance System Server Running");
});

// 로그인 관련 기능을 /auth URL로 묶기
app.use("/auth", authRouter);

// 관리자 기능을 /admin URL로 묶기
app.use("/admin", adminRouter);

// 교수 기능을 /instructor URL로 묶기
app.use("/instructor", instructorRouter);

// 학생 기능을 /instructor URL로 묶기
app.use("/student", studentRouter);

//채팅방
app.use("/chat", chatRouter);
//알림창
app.use("/notice", noticeRouter);         // 공지 관련
app.use("/notifications", notificationRouter); // 알림 관련
//투표
app.use("/vote", voteRouter); // 알림 관련
//파일 업로드
app.use("/uploads", express.static("uploads"));

// Sequelize가 모델 기반으로 DB 테이블 자동 생성/업데이트
sequelize.sync({ alter: false })
  .then(async () => {
    console.log("Sequelize DB Sync 완료");

    // 🔹 학기 6개 초기 데이터 넣기
    const semesters = [
      "2024-1",
      "2024-2",
      "2025-1",
      "2025-2",
      "2026-1",
      "2026-2",
    ];

    for (const name of semesters) {
      await Semester.findOrCreate({
        where: { name },
        defaults: { name },
      });
    }

    await autoSetCurrentSemester();

    console.log("준비 끝!!");
  })
  .catch((err) => {
    console.error("Sequelize Sync 오류:", err);
  });


// 서버 실행 (3000번 포트에서 대기)
app.listen(3000, () => {
    console.log("Server running on http://localhost:3000");
});

