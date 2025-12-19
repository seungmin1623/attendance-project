const express = require("express");
const router = express.Router();

const ACTION_TYPES = require("../utils/actionTypes");
const writeAuditLog = require("../utils/auditLogger");

const {
  User,
  Course,
  AttendanceSession,
  AttendanceRecord,
  StudentCourse,
  Notification,
  Notice,
  AbsenceRequest,
} = require("../models");

// 채팅방용 신원확인 미들웨어
const checkAuth = require("../middlewares/checkAuth");
// 학생 전용 미들웨어
const checkStudent = require("../middlewares/checkStudent");
const uploadAbsence = require("../middlewares/uploadAbsence");

// ------------------------------
// 1) 학생: 수강 과목 목록 조회
// GET /student/courses
// ------------------------------
router.get("/courses", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 수강 및 출결']
    // #swagger.summary = '수강 과목 목록 조회'
    // #swagger.description = '현재 로그인한 학생이 수강 중인 모든 과목의 목록과 담당 교수 정보를 조회합니다.'
  try {
    const studentId = req.session.user.id;

    const studentCourses = await StudentCourse.findAll({
      where: { student_id: studentId },
      include: [
        {
          model: Course,
          attributes: ["id", "name", "instructor_id"],
          include: [
            {
              model: User,
              as: "Instructor",
              attributes: ["name"],
            },
            {
              model: require("../models").Semester,
              attributes: ["name"],
            },
          ],
        },
      ],
    });

    const coursesList = studentCourses.map((sc) => ({
      courseId: sc.Course.id,
      courseName: sc.Course.name,

      instructorId: sc.Course.instructor_id,
      instructorName: sc.Course.Instructor ? sc.Course.Instructor.name : "미정",

      semesterName: sc.Course.Semester ? sc.Course.Semester.name : "미정",
    }));

    return res.json({
      message: "수강 과목 목록 조회 완료",
      courses: coursesList,
    });
  } catch (err) {
    console.error("❌ /student/courses 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 학생: 과목 상세 정보 조회
// GET /student/courses/:courseId/info
// ------------------------------
router.get("/courses/:courseId/info", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 수강 및 출결']
    // #swagger.summary = '과목 상세 정보 조회'
    /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
  const { courseId } = req.params;
  const studentId = req.session.user.id;

  try {
    const enrolled = await StudentCourse.findOne({
      where: { course_id: courseId, student_id: studentId },
    });

    if (!enrolled) {
      return res.status(403).json({ error: "수강 중인 과목이 아닙니다." });
    }

    const course = await Course.findOne({
      where: { id: courseId },
      include: [
        { model: User, as: "Instructor", attributes: ["name"] },
        { model: require("../models").Semester, attributes: ["name"] },
      ],
    });

    return res.json({
      courseName: course.name,
      instructorName: course.Instructor?.name || "미정",
      semesterName: course.Semester?.name || "미정",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 학생: 특정 과목의 출석 현황 조회
// GET /student/courses/:courseId/attendance
// ------------------------------
router.get("/courses/:courseId/attendance", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 수강 및 출결']
    // #swagger.summary = '특정 과목의 출석 현황 조회'
    // #swagger.description = '특정 과목에 대해 주차별 출석 상태, 전자출결 모드 여부, 공결 신청 상태를 한눈에 조회합니다.'
    /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
  const { courseId } = req.params;
  const studentId = req.session.user.id;

  try {
    const enrolled = await StudentCourse.findOne({
      where: { course_id: courseId, student_id: studentId },
    });

    if (!enrolled) {
      return res.status(403).json({ error: "이 과목의 수강생이 아닙니다." });
    }

    const sessions = await AttendanceSession.findAll({
      where: { course_id: courseId },
      attributes: ["id", "week", "mode", "state", "start_time"],
      order: [["week", "ASC"]],
    });

    const records = await AttendanceRecord.findAll({
      where: { student_id: studentId },
      attributes: ["id", "session_id", "status"],
    });

    const recordMap = {};
    records.forEach((r) => {
      recordMap[r.session_id] = {
        status: r.status,
        recordId: r.id,
      };
    });

    const absenceRequests = await AbsenceRequest.findAll({
      where: { student_id: studentId },
      attributes: ["session_id", "status", "review_comment"],
    });

    const absenceMap = {};
    absenceRequests.forEach((a) => {
      absenceMap[a.session_id] = {
        absenceStatus: a.status,
        absenceComment: a.review_comment,
      };
    });

    const attendance = sessions.map((s) => ({
      session_id: s.id,
      week: s.week,
      mode: s.mode,
      state: s.state,
      status: recordMap[s.id]?.status ?? null,
      recordId: recordMap[s.id]?.recordId ?? null,
      absenceStatus: absenceMap[s.id]?.absenceStatus ?? null,
      absenceComment: absenceMap[s.id]?.absenceComment ?? null,
    }));

    return res.json({
      message: "출석 현황 조회 성공",
      attendance,
    });
  } catch (err) {
    console.error("❌ 학생 출석 조회 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 학생: 공결 신청
// POST /student/courses/:courseId/weeks/:week/absence
// ------------------------------
router.post(
  "/courses/:courseId/weeks/:week/absence",
  checkStudent,
  uploadAbsence.single("attachment"),
  async (req, res) => {
        // #swagger.tags = ['Student - 공결 및 이의']
        // #swagger.summary = '공결 신청 접수'
        // #swagger.description = '특정 주차의 수업에 대해 공결을 신청합니다. 이미 출석 처리된 경우나 중복 신청은 제한됩니다.'
        // #swagger.consumes = ['multipart/form-data']
        /* #swagger.parameters['attachment'] = { in: 'formData', type: 'file', description: '증빙 서류 파일' } */
        /* #swagger.parameters['reason_type'] = { in: 'formData', type: 'string', description: '사유 종류 (예: 병결, 경조사)' } */
        /* #swagger.parameters['reason_text'] = { in: 'formData', type: 'string', description: '상세 사유 설명' } */

    const studentId = req.session.user.id;
    const { courseId, week } = req.params;
    const { reason_type, reason_text } = req.body;

    if (!reason_type || !reason_text) {
      return res.status(400).json({ error: "사유를 입력하세요." });
    }

    try {
      const enrolled = await StudentCourse.findOne({
        where: { course_id: courseId, student_id: studentId },
      });
      if (!enrolled) {
        return res.status(403).json({ error: "수강 중인 과목이 아닙니다." });
      }

      const session = await AttendanceSession.findOne({
        where: { course_id: courseId, week: Number(week) },
      });
      if (!session) {
        return res.status(404).json({ error: "출석 세션이 없습니다." });
      }

      const record = await AttendanceRecord.findOne({
        where: { session_id: session.id, student_id: studentId },
      });

      if (record && [1, 4].includes(record.status)) {
        return res.status(400).json({
          error: "출석 또는 공결 처리된 수업은 공결 신청이 불가능합니다.",
        });
      }

      const exists = await AbsenceRequest.findOne({
        where: {
          student_id: studentId,
          session_id: session.id,
          status: [0, 1], // 대기 or 승인
        },
      });

      if (exists) {
        return res.status(409).json({
          error: "이미 공결 신청이 접수되어 있습니다.",
        });
      }

      const originalName = req.file
        ? req.file.originalname
          ? Buffer.from(req.file.originalname, "latin1").toString("utf8")
          : null
        : null;

      const newRequest = await AbsenceRequest.create({
        student_id: studentId,
        course_id: courseId,
        session_id: session.id,
        reason_type,
        reason_text,
        request_timing: record ? "after" : "before",

        attachment_path: req.file ? `/uploads/absence/${req.file.filename}` : null,
        attachment_original_name: originalName,
      });

      // 🧾 감사 로그: 학생 공결 신청
      await writeAuditLog(req, {
        actionType: ACTION_TYPES.REQUEST_ABSENCE,
        targetType: "AbsenceRequest",
        targetId: newRequest.id,
        description: `공결 신청 (과목 ID: ${courseId}, 주차: ${week})`,
      });

      // 🔔 교수 알림
      const course = await Course.findByPk(courseId);

      await Notification.create({
        user_id: course.instructor_id,
        type: "absence_request",
        title: "공결 신청",
        message: `${req.session.user.name} 학생이 공결 신청을 했습니다.`,
        link_url: JSON.stringify({
          type: "absence",
          courseId,
          week,
        }),
      });

      return res.json({ message: "공결 신청이 접수되었습니다." });
    } catch (err) {
      console.error("❌ 공결 신청 오류:", err);
      return res.status(500).json({ error: "서버 오류" });
    }
  }
);

// ------------------------------
// 학생: 출석 이의 신청
// POST /student/attendance/:attendanceRecordId/appeal
// ------------------------------
router.post("/attendance/:attendanceRecordId/appeal", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 공결 및 이의']
    // #swagger.summary = '출석 이의 신청 접수'
    // #swagger.description = '지각/결석 처리된 기록에 대해 이의를 신청합니다. 출석 세션이 마감된 후에만 신청 가능합니다.'
    /* #swagger.parameters['obj'] = {
        in: 'body',
        schema: { $message: '출석 체크를 했으나 지각으로 처리되었습니다.' }
    } */
  const studentId = req.session.user.id;
  const { attendanceRecordId } = req.params;
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: "이의 신청 사유를 입력하세요." });
  }

  try {
    const record = await AttendanceRecord.findOne({
      where: { id: attendanceRecordId, student_id: studentId },
    });

    if (!record) {
      return res.status(404).json({ error: "출석 기록을 찾을 수 없습니다." });
    }

    if (![2, 3].includes(record.status)) {
      return res.status(400).json({
        error: "이의 신청은 지각 또는 결석 상태에서만 가능합니다.",
      });
    }

    const session = await AttendanceSession.findOne({
      where: { id: record.session_id },
    });

    if (!session || session.state !== "closed") {
      return res.status(400).json({
        error: "출석 마감 후에만 이의 신청이 가능합니다.",
      });
    }

    const { AttendanceAppeal } = require("../models");

    const exists = await AttendanceAppeal.findOne({
      where: {
        attendance_record_id: attendanceRecordId,
        status: 0,
      },
    });

    if (exists) {
      return res.status(409).json({
        error: "이미 처리 대기 중인 이의 신청이 있습니다.",
      });
    }

    const newAppeal = await AttendanceAppeal.create({
      attendance_record_id: attendanceRecordId,
      student_id: studentId,
      message,
    });

    // 🧾 감사 로그: 학생 이의 신청
    await writeAuditLog(req, {
      actionType: ACTION_TYPES.REQUEST_ATTENDANCE_APPEAL,
      targetType: "AttendanceAppeal",
      targetId: newAppeal.id,
      description: `출석 이의 신청 (출석기록 ID: ${attendanceRecordId}, 세션 ID: ${record.session_id})`,
    });

    // 🔔 교수 알림
    const sessionInfo = await AttendanceSession.findByPk(record.session_id);
    const courseInfo = await Course.findByPk(sessionInfo.course_id);

    await Notification.create({
      user_id: courseInfo.instructor_id,
      type: "attendance_appeal",
      title: "출석 이의 신청",
      message: `${req.session.user.name} 학생이 출석 이의 신청을 했습니다.`,
      link_url: JSON.stringify({
        type: "attendance",
        courseId: courseInfo.id,
        week: sessionInfo.week,
      }),
    });

    return res.json({ message: "이의 신청이 정상적으로 접수되었습니다." });
  } catch (err) {
    console.error("❌ 이의 신청 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 학생: 전자출결 버튼
// POST /student/attendance/:courseId/:week/checkin
// ------------------------------
router.post("/attendance/:courseId/:week/checkin", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 수강 및 출결']
    // #swagger.summary = '전자출결 체크인 실행'
    // #swagger.description = '수업 시작 후 경과 시간에 따라 출석, 지각, 결석으로 자동 분류되어 기록됩니다.'
  const { courseId, week } = req.params;
  const studentId = req.session.user.id;

  try {
    const enrolled = await StudentCourse.findOne({
      where: { course_id: courseId, student_id: studentId },
    });
    if (!enrolled) {
      return res.status(403).json({ error: "이 과목의 수강생이 아닙니다." });
    }

    const session = await AttendanceSession.findOne({
      where: { course_id: courseId, week: Number(week) },
    });
    if (!session) {
      return res.status(400).json({ error: "출석 세션이 없습니다." });
    }

    if (session.mode !== "electronic") {
      return res.status(400).json({ error: "전자출결 모드가 아닙니다." });
    }
    if (session.state !== "open") {
      return res.status(400).json({ error: "현재 출석할 수 없습니다." });
    }

    const exists = await AttendanceRecord.findOne({
      where: { session_id: session.id, student_id: studentId },
    });
    if (exists) {
      return res.json({
        message: "이미 출석을 완료했습니다.",
        previousStatus: exists.status,
      });
    }

    const now = new Date();
    const start = new Date(session.start_time);
    const diffMin = (now - start) / 1000 / 60;

    let status;
    if (diffMin <= 5) status = 1;
    else if (diffMin <= 10) status = 2;
    else status = 3;

    await AttendanceRecord.create({
      session_id: session.id,
      student_id: studentId,
      status,
    });

    return res.json({
      message:
        status === 1 ? "출석 처리되었습니다."
        : status === 2 ? "지각 처리되었습니다."
        : "결석 처리되었습니다.",
      status,
      diffMin: Math.floor(diffMin),
    });
  } catch (err) {
    console.error("❌ 전자출결 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// student 알림 API
// GET /student/notifications
// ------------------------------
router.get("/notifications", checkAuth, async (req, res) => {
    // #swagger.tags = ['Student - 알림 및 투표']
    // #swagger.summary = '학생 알림 목록 조회'
  const notifications = await Notification.findAll({
    where: { user_id: req.session.user.id },
    order: [["createdAt", "DESC"]],
    limit: 20,
  });

  const parsedNotifications = notifications.map((n) => {
    const json = n.toJSON();
    return {
      ...json,
      link_url: typeof json.link_url === "string" ? JSON.parse(json.link_url) : json.link_url,
    };
  });

  const unreadCount = parsedNotifications.filter((n) => !n.is_read).length;

  res.json({
    notifications: parsedNotifications,
    unreadCount,
  });
});

// 읽음 처리
router.post("/notifications/:id/read", checkAuth, async (req, res) => {
    // #swagger.tags = ['Student - 알림 및 투표']
    // #swagger.summary = '알림 읽음 처리'
  await Notification.update(
    { is_read: true },
    { where: { id: req.params.id, user_id: req.session.user.id } }
  );
  res.json({ success: true });
});

// 특정 공지 조회
router.get("/courses/:courseId/notices/:noticeId", checkAuth, async (req, res) => {
    // #swagger.tags = ['Student - 수강 및 출결']
    // #swagger.summary = '특정 과목의 공지사항 상세 조회'
  const { courseId, noticeId } = req.params;

  try {
    const notice = await Notice.findOne({
      where: { id: noticeId, course_id: courseId },
    });
    if (!notice) return res.status(404).json({ error: "공지 없음" });

    res.json({ notice });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "공지 조회 실패" });
  }
});

// 알림 삭제
router.delete("/notifications/:id", checkAuth, async (req, res) => {
    // #swagger.tags = ['Student - 알림 및 투표']
    // #swagger.summary = '알림 삭제'
  await Notification.destroy({
    where: { id: req.params.id, user_id: req.session.user.id },
  });
  res.json({ success: true });
});

// 투표 정보 및 본인 참여 여부 조회
router.get("/votes/:voteId", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 알림 및 투표']
    // #swagger.summary = '투표 정보 및 본인 참여 내역 조회'
  const vote = await Vote.findByPk(req.params.voteId);
  const myResponse = await VoteResponse.findOne({
    where: { vote_id: req.params.voteId, student_id: req.session.user.id }
  });
  res.json({ vote, myResponse });
});

// 투표 제출
router.post("/votes/:voteId/submit", checkStudent, async (req, res) => {
    // #swagger.tags = ['Student - 알림 및 투표']
    // #swagger.summary = '투표 응답 제출'
    /* #swagger.parameters['obj'] = {
        in: 'body',
        schema: { $choice: 'yes' }
    } */
  const { choice } = req.body; // 'yes' or 'no'
  await VoteResponse.upsert({
    vote_id: req.params.voteId,
    student_id: req.session.user.id,
    choice
  });
  res.json({ success: true });
});


module.exports = router;
