// routes/instructor.js
const express = require("express");
const router = express.Router();

const ACTION_TYPES = require("../utils/actionTypes");
const writeAuditLog = require("../utils/auditLogger");

const {
  Course,
  User,
  AttendanceSession,
  AttendanceRecord,
  StudentCourse,
  Notification,
  AbsenceRequest,
} = require("../models");

const checkInstructor = require("../middlewares/checkInstructor");
// 채팅용 제한해제 미들웨어
const checkAuth = require("../middlewares/checkAuth");

/* ======================================================
   공통 유틸: 전자출결 마감 시 미출석자 결석 처리 + 경고 체크
====================================================== */
async function markAbsentsIfElectronic(session) {
  if (!session || session.mode !== "electronic") return;

  const enrollments = await StudentCourse.findAll({
    where: { course_id: session.course_id },
    attributes: ["student_id"],
    raw: true,
  });
  if (enrollments.length === 0) return;

  const records = await AttendanceRecord.findAll({
    where: { session_id: session.id },
    attributes: ["student_id"],
    raw: true,
  });
  const recordedSet = new Set(records.map((r) => r.student_id));

  const approvedAbsences = await AbsenceRequest.findAll({
    where: {
      course_id: session.course_id,
      session_id: session.id,
      status: 1,
    },
    attributes: ["student_id"],
    raw: true,
  });
  const excusedSet = new Set(approvedAbsences.map((a) => a.student_id));

  const targets = enrollments
    .map((e) => e.student_id)
    .filter((id) => !recordedSet.has(id));

  if (targets.length === 0) return;

  const toCreate = targets.map((studentId) => ({
    session_id: session.id,
    student_id: studentId,
    status: excusedSet.has(studentId) ? 4 : 3,
  }));

  // 1. 미출석자 DB 한 번에 저장
  await AttendanceRecord.bulkCreate(toCreate);

  // 💡 2. [추가] 결석 처리된 학생들에 대해 경고 스택 체크
  // status가 3(결석)인 학생들만 필터링해서 체크합니다.
  const absentStudents = toCreate.filter(t => t.status === 3).map(t => t.student_id);
  
  for (const studentId of absentStudents) {
    // 각 학생의 누적 결석을 계산하여 알림 발송
    await checkAbsentWarning(studentId, session.course_id);
  }
}


/* ======================================================
   결석 횟수 체크 및 경고 알림 발송 (중복 방지 보강)
====================================================== */
async function checkAbsentWarning(studentId, courseId) {
  try {
    const sessions = await AttendanceSession.findAll({ where: { course_id: courseId } });
    const sessionIds = sessions.map(s => s.id);

    // 1. 해당 과목(sessionIds) 내에서 이 학생의 결석 횟수 카운트
    const absentCount = await AttendanceRecord.count({
      where: {
        student_id: studentId,
        session_id: sessionIds, // 💡 과목별 카운트를 위해 반드시 필요합니다.
        status: 3 // 결석
      }
    });

    const course = await Course.findByPk(courseId);
    let alertTitle = "";
    let alertMessage = "";

    // 2. 임계치 도달 확인
    if (absentCount === 2) {
      alertTitle = `⚠️ [결석 경고] ${course.name}`;
      alertMessage = `현재 누적 결석이 2회입니다. 출결 관리에 주의하세요.`;
    } else if (absentCount >= 3) {
      alertTitle = `🚨 [결석 위험] ${course.name}`;
      alertMessage = `현재 누적 결석이 ${absentCount}회입니다. 학점 미이수(F) 위험이 있습니다.`;
    }

    if (alertTitle) {
      // 💡 [중복 방지] 같은 제목의 '안 읽은' 알림이 이미 있다면 새로 보내지 않음
      const existNoti = await Notification.findOne({
        where: {
          user_id: studentId,
          title: alertTitle,
          is_read: false
        }
      });

      if (!existNoti) {
        await Notification.create({
          user_id: studentId,
          title: alertTitle,
          message: alertMessage,
          type: "attendance",
          link_url: JSON.stringify({ kind: "attendance", courseId: course.id }),
          is_read: false
        });
      }
    }
  } catch (err) {
    console.error("경고 알림 프로세스 오류:", err);
  }
}



/* ======================================================
   1) 교수 대시보드
====================================================== */
router.get("/dashboard", checkInstructor, (req, res) => {
    // #swagger.tags = ['Instructor - 메인']
    // #swagger.summary = '교수 대시보드 정보'
    res.json({
        message: "교수 대시보드",
        user: req.session.user,
    });
});

/* ======================================================
   2) 담당 과목 목록
====================================================== */
router.get("/courses", checkInstructor, async (req, res) => {
    // #swagger.tags = ['Instructor - 과목 및 학생']
    // #swagger.summary = '담당 과목 목록 조회'
    // #swagger.description = '현재 로그인한 교수가 담당하는 모든 과목 리스트를 가져옵니다.'
    try {
        const instructorId = req.session.user.id;
        const courses = await Course.findAll({
            where: { instructor_id: instructorId },
            include: [
                { model: User, as: "Instructor", attributes: ["name"] },
                { model: require("../models").Department, attributes: ["name"] },
                { model: require("../models").Semester, attributes: ["name"] },
            ],
        });
        res.json({
            courses: courses.map((c) => ({
                id: c.id,
                name: c.name,
                semester: c.Semester?.name ?? null,
                department: c.Department?.name ?? null,
            })),
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "서버 오류" });
    }
});

/* ======================================================
   3) 주차별 출석 조회
====================================================== */
router.get("/courses/:courseId/weeks/:week/attendance", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
  // #swagger.summary = '주차별 학생 출석 현황 조회'
  // #swagger.description = '특정 과목의 특정 주차에 대한 학생들의 출석 상태 및 이의 신청 여부를 확인합니다.'
  const { courseId, week } = req.params;
  const instructorId = req.session.user.id;

  try {
    const course = await Course.findOne({
      where: { id: courseId, instructor_id: instructorId },
    });
    if (!course) return res.status(403).json({ error: "권한 없음" });

    const session = await AttendanceSession.findOne({
      where: { course_id: courseId, week: Number(week) },
    });

    const students = await StudentCourse.findAll({
      where: { course_id: courseId },
      include: [{ model: User, attributes: ["id", "name"] }],
    });

    let records = [];
    if (session) {
      records = await AttendanceRecord.findAll({
        where: { session_id: session.id },
      });
    }

    const recordMap = {};
    records.forEach((r) => {
      recordMap[r.student_id] = r.status;
    });

    // ⭐ 이의 신청된 학생 조회 (미처리)
    const { AttendanceAppeal } = require("../models");
    let appealedSet = new Set();

    if (session) {
      const appeals = await AttendanceAppeal.findAll({
        where: { status: 0 },
        include: [
          {
            model: AttendanceRecord,
            where: { session_id: session.id },
            attributes: ["student_id"],
          },
        ],
      });

      appealedSet = new Set(appeals.map((a) => a.AttendanceRecord.student_id));
    }

    res.json({
      course: { id: course.id, name: course.name },
      session:
        session ??
        ({
          id: null,
          week: Number(week),
          state: "waiting",
          mode: null,
          locked: false,
        }),
      students: students.map((s) => ({
        id: s.User.id,
        name: s.User.name,
        status: recordMap[s.User.id] ?? 0,
        hasAppeal: appealedSet.has(s.User.id),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "서버 오류" });
  }
});

/* ======================================================
   4) 출석 방식 설정
====================================================== */
router.post("/courses/:courseId/weeks/:week/mode", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
    // #swagger.summary = '출석 방식 설정 (전자/호명)'
    /* #swagger.parameters['obj'] = {
        in: 'body',
        schema: { $mode: 'electronic' }
    } */
  
  const { courseId, week } = req.params;
  const { mode } = req.body;
  const instructorId = req.session.user.id;

  if (!["manual", "electronic"].includes(mode)) {
    return res.status(400).json({ error: "mode 오류" });
  }

  const course = await Course.findOne({
    where: { id: courseId, instructor_id: instructorId },
  });
  if (!course) return res.status(403).json({ error: "권한 없음" });

  let session = await AttendanceSession.findOne({
    where: { course_id: courseId, week: Number(week) },
  });

  if (!session) {
    session = await AttendanceSession.create({
      course_id: courseId,
      week: Number(week),
      state: "waiting",
      locked: false,
    });
  }

  if (session.state !== "waiting") {
    return res.status(400).json({ error: "이미 출석 시작됨" });
  }

  session.mode = mode;
  await session.save();

  res.json({ message: "출석 방식 설정 완료", session });
});

/* ======================================================
   5) 출석 시작 (+ 자동마감 타이머)
====================================================== */
router.post("/courses/:courseId/weeks/:week/start", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
  // #swagger.summary = '출석 세션 시작'
  // #swagger.description = '출석을 시작하고 학생들에게 알림을 발송합니다. 전자출결인 경우 10분 후 자동 마감 타이머가 작동합니다.'
  const { courseId, week } = req.params;
  const instructorId = req.session.user.id;
try{
  const course = await Course.findOne({
    where: { id: courseId, instructor_id: instructorId },
  });
  if (!course) return res.status(403).json({ error: "권한 없음" });

  let session = await AttendanceSession.findOne({
    where: { course_id: courseId, week: Number(week) },
  });

  if (!session || !session.mode) {
    return res.status(400).json({ error: "출석 방식 먼저 선택" });
  }
  if (session.state !== "waiting") {
    return res.status(400).json({ error: "이미 시작됨" });
  }

  session.state = "open";
  session.start_time = new Date();
  session.locked = false;
  await session.save();

  // 🔔 [알림 발송] 과목명, 주차, 방식 포함
        const enrollments = await StudentCourse.findAll({ where: { course_id: courseId } });
        if (enrollments.length > 0) {
            const modeName = session.mode === "electronic" ? "전자출결" : "호명출결";
            const startNotis = enrollments.map(e => ({
                user_id: e.student_id,
                title: `📢 [출석 시작] ${course.name}`,
                message: `${course.name} ${week}주차 출석이 시작되었습니다. (${modeName})`,
                type: "attendance",
                // 🔗 학생 출석 페이지 이동 경로 (과목ID와 주차 포함)
                link_url: JSON.stringify({ kind: "attendance", courseId: course.id, week: week }),
                is_read: false
            }));
            await Notification.bulkCreate(startNotis);
        }
////출석알림?
  await writeAuditLog(req, {
    actionType: ACTION_TYPES.START_ATTENDANCE,
    targetType: "AttendanceSession",
    targetId: session.id,
    description: `출석 시작 (과목 ID: ${courseId}, 주차: ${week})`,
  });

  if (session.mode === "electronic") {
    setTimeout(async () => {
      const s = await AttendanceSession.findByPk(session.id);
      if (!s || s.state !== "open") return;

      s.state = "closed";
      s.locked = true;
      s.end_time = new Date();
      await s.save();

      await markAbsentsIfElectronic(s);

      await writeAuditLog(req, {
        actionType: ACTION_TYPES.AUTO_ABSENT_PROCESS,
        targetType: "AttendanceSession",
        targetId: s.id,
        description: `전자출결 자동 마감 및 결석 처리 (과목 ID: ${courseId}, 주차: ${week})`,
      });
    }, 10 * 60 * 1000);
  }

  res.json({ message: "출석 시작", session });
}catch (err) {
        res.status(500).json({ error: "서버 오류" });
    }
});

/* ======================================================
   6) 출석 마감 (수동)
====================================================== */
router.post("/courses/:courseId/weeks/:week/finish", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
  // #swagger.summary = '출석 세션 수동 마감'  
  
  const { courseId, week } = req.params;

    try {
        const course = await Course.findByPk(courseId);
        if (!course) return res.status(404).json({ error: "과목 없음" });

        const session = await AttendanceSession.findOne({
            where: { course_id: courseId, week: Number(week) },
        });

        if (!session || !["open", "edit"].includes(session.state)) {
            return res.status(400).json({ error: "마감 불가 상태" });
        }

        session.state = "closed";
        session.locked = true;
        session.end_time = new Date();
        await session.save();

        await markAbsentsIfElectronic(session);
         // 🔔 추가된 알림 로직 
        const enrollments = await StudentCourse.findAll({ where: { course_id: courseId } });
        if (enrollments.length > 0) {
            const finishNotis = enrollments.map(e => ({
                user_id: e.student_id,
                title: `🏁 [출석 마감] ${course.name}`,
                message: `${course.name} ${week}주차 출석이 마감되었습니다.`,
                type: "attendance",
                link_url: JSON.stringify({ kind: "attendance", courseId: course.id, week: week }),
                is_read: false
            }));
            await Notification.bulkCreate(finishNotis);
        }

        // 결석 경고 스택 체크 루프
        for (const enroll of enrollments) {
            await checkAbsentWarning(enroll.student_id, courseId);
        }

        await writeAuditLog(req, {
            actionType: ACTION_TYPES.END_ATTENDANCE,
            targetType: "AttendanceSession",
            targetId: session.id,
            description: `출석 수동 마감 (과목 ID: ${courseId}, 주차: ${week})`,
        });

        res.json({ message: "출석 마감 완료", session });

    } catch (err) {
        console.error("마감 에러 상세:", err);
        res.status(500).json({ error: "서버 오류" });
    }
});


/* ======================================================
   7) 출석 수정 모드
====================================================== */
router.post("/courses/:courseId/weeks/:week/edit", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
  // #swagger.summary = '출석 상태 수정모드로 전환'
  const { courseId, week } = req.params;

  const session = await AttendanceSession.findOne({
    where: { course_id: courseId, week: Number(week) },
  });
  if (!session || session.state !== "closed") {
    return res.status(400).json({ error: "수정 불가" });
  }

  session.state = "edit";
  session.locked = false;
  await session.save();

  res.json({ message: "수정 모드", session });
});

/* ======================================================
   8) 학생 출석 상태 변경 (교수)
   + 이의 처리 완료 감사로그
====================================================== */
router.post("/courses/:courseId/weeks/:week/student/:studentId/status", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 출결 관리']
  // #swagger.summary = '특정 학생의 출석 상태 수정'
  /* #swagger.parameters['obj'] = {
      in: 'body',
      schema: { $status: 1 }
  } */
  
  const { courseId, week, studentId } = req.params;
  const { status } = req.body;

  if (![0, 1, 2, 3, 4].includes(status)) {
    return res.status(400).json({ error: "status 오류" });
  }

  const session = await AttendanceSession.findOne({
    where: { course_id: courseId, week: Number(week) },
  });
  if (!session) return res.status(400).json({ error: "출석 세션 없음" });
  if (session.state === "waiting") return res.status(400).json({ error: "출석 시작 전" });

  if (session.mode === "electronic" && session.state !== "edit") {
    return res.status(400).json({ error: "전자출결 수정은 수정모드만 가능" });
  }
  if (session.mode === "manual" && !["open", "edit"].includes(session.state)) {
    return res.status(400).json({ error: "호명출결 수정 불가 상태" });
  }

  let record = await AttendanceRecord.findOne({
    where: { session_id: session.id, student_id: studentId },
  });

  const beforeStatus = record ? record.status : null;

  if (!record) {
    record = await AttendanceRecord.create({
      session_id: session.id,
      student_id: studentId,
      status,
    });
  } else {
    record.status = status;
    await record.save();
  }

  // 🔔 이의 신청 후처리
  const { AttendanceAppeal, AttendanceCorrection } = require("../models");

  const appeal = await AttendanceAppeal.findOne({
    where: { attendance_record_id: record.id, status: 0 },
  });

  if (appeal && beforeStatus !== null) {
    await AttendanceCorrection.create({
      appeal_id: appeal.id,
      instructor_id: req.session.user.id,
      before_status: beforeStatus,
      after_status: status,
      comment: "이의 신청 확인 후 교수에 의해 출석 수정",
    });

    appeal.status = 1;
    await appeal.save();

    // 🧾 감사 로그: 이의 처리로 출석 상태 변경
    await writeAuditLog(req, {
      actionType: ACTION_TYPES.RESOLVE_ATTENDANCE_APPEAL,
      targetType: "AttendanceRecord",
      targetId: record.id,
      description: `이의 처리로 출석 상태 변경 (학생 ID: ${studentId}, ${beforeStatus} → ${status})`,
    });
  }

  // 🧾 감사 로그: 출석 상태 변경 (일반)
  await writeAuditLog(req, {
    actionType: ACTION_TYPES.UPDATE_ATTENDANCE_STATUS,
    targetType: "AttendanceRecord",
    targetId: record.id,
    description: `출석 상태 수정 (과목 ID: ${courseId}, 주차: ${week}, 학생 ID: ${studentId}, 상태: ${status})`,
  });

  res.json({ message: "상태 변경 완료", record });
});

// ------------------------------
// 교수: 출석 이의 신청 목록 조회
// GET /instructor/appeals
// ------------------------------
router.get("/appeals", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 공결 및 이의']
  // #swagger.summary = '출석 이의 신청 목록 조회'
  const instructorId = req.session.user.id;

  try {
    const appeals = await require("../models").AttendanceAppeal.findAll({
      where: {status:0},
      include: [
        {
          model: AttendanceRecord,
          include: [
            {
              model: AttendanceSession,
              include: [
                {
                  model: Course,
                  where: { instructor_id: instructorId },
                  attributes: ["id", "name"],
                },
              ],
              attributes: ["week"],
            },
            {
              model: User,
              attributes: ["id", "name"],
            },
          ],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const result = appeals.map((a) => ({
      appealId: a.id,
      studentName: a.AttendanceRecord.User.name,
      courseId: a.AttendanceRecord.AttendanceSession.Course.id,
      courseName: a.AttendanceRecord.AttendanceSession.Course.name,
      week: a.AttendanceRecord.AttendanceSession.week,
      beforeStatus: a.AttendanceRecord.status,
      message: a.message,
      status: a.status,
      createdAt: a.createdAt,
    }));

    res.json({ appeals: result });
  } catch (err) {
    console.error("❌ 교수 이의 목록 오류:", err);
    res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 교수: 공결 신청 승인 / 반려
// POST /instructor/absence-requests/:requestId/decision
// ------------------------------
router.post("/absence-requests/:requestId/decision", checkInstructor, async (req, res) => {
 
  // #swagger.tags = ['Instructor - 공결 및 이의']
  // #swagger.summary = '공결 신청 승인 또는 반려'
  /* #swagger.parameters['obj'] = {
      in: 'body',
      schema: { $decision: 'approve', comment: '사유 확인됨' }
  } */
  const instructorId = req.session.user.id;
  const { requestId } = req.params;
  const { decision, comment } = req.body;

  if (!["approve", "reject"].includes(decision)) {
    return res.status(400).json({ error: "잘못된 처리 값입니다." });
  }

  const { sequelize, AttendanceSession, AttendanceRecord, Course } = require("../models");
  const t = await sequelize.transaction();

  try {
    const request = await AbsenceRequest.findOne({
      where: { id: requestId },
      transaction: t,
    });

    if (!request || request.status !== 0) {
      await t.rollback();
      return res.status(404).json({ error: "처리 가능한 공결 신청이 아닙니다." });
    }

    const session = await AttendanceSession.findOne({
      where: { id: request.session_id },
      include: [{ model: Course }],
      transaction: t,
    });

    if (!session || session.Course.instructor_id !== instructorId) {
      await t.rollback();
      return res.status(403).json({ error: "처리 권한이 없습니다." });
    }

    // 🚦 반려
    if (decision === "reject") {
      request.status = 2;
      request.review_comment = comment || null;
      await request.save({ transaction: t });

      // 🧾 감사 로그: 공결 반려
      await writeAuditLog(req, {
        actionType: ACTION_TYPES.REJECT_ABSENCE,
        targetType: "AbsenceRequest",
        targetId: request.id,
        description: `공결 반려 (학생 ID: ${request.student_id}, 사유: ${comment || "없음"})`,
      });

      // 🔔 학생 알림 (코멘트 포함)
      await Notification.create(
        {
          user_id: request.student_id,
          type: "absence_rejected",
          title: "공결 신청 반려",
          message: `공결 신청이 반려되었습니다.${comment ? " (코멘트: " + comment + ")" : ""}`,
          link_url: JSON.stringify({
            type: "attendance",
            courseId: session.course_id,
            week: session.week,
          }),
        },
        { transaction: t }
      );

      await t.commit();
      return res.json({ message: "공결 신청이 반려되었습니다." });
    }

    // ✅ 승인
    request.status = 1;
    request.review_comment = comment || null;
    await request.save({ transaction: t });

    // 🧾 감사 로그: 공결 승인
    await writeAuditLog(req, {
      actionType: ACTION_TYPES.APPROVE_ABSENCE,
      targetType: "AbsenceRequest",
      targetId: request.id,
      description: `공결 승인 (학생 ID: ${request.student_id}, 코멘트: ${comment || "없음"})`,
    });

    const record = await AttendanceRecord.findOne({
      where: { session_id: request.session_id, student_id: request.student_id },
      transaction: t,
    });

    if (record) {
      const beforeStatus = record.status;
      record.status = 4;
      await record.save({ transaction: t });

      // 🧾 감사 로그: 공결 승인으로 출석 상태 변경
      await writeAuditLog(req, {
        actionType: ACTION_TYPES.APPLY_ABSENCE_TO_RECORD,
        targetType: "AttendanceRecord",
        targetId: record.id,
        description: `공결 승인 반영 (학생 ID: ${request.student_id}, ${beforeStatus} → 4)`,
      });
    }

    // 🔔 학생 알림 (코멘트 포함)
    await Notification.create(
      {
        user_id: request.student_id,
        type: "absence_approved",
        title: "공결 신청 승인",
        message: `공결 신청이 승인되었습니다.${comment ? " (코멘트: " + comment + ")" : ""}`,
        link_url: JSON.stringify({
          type: "attendance",
          courseId: session.course_id,
          week: session.week,
        }),
      },
      { transaction: t }
    );

    await t.commit();

    return res.json({
      message: record
        ? "공결 신청이 승인되어 공결로 반영되었습니다."
        : "공결 신청이 승인되었습니다. 출석 마감 시 자동 반영됩니다.",
    });
  } catch (err) {
    await t.rollback();
    console.error("❌ 공결 승인 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 교수: 공결 신청 목록 조회
// GET /instructor/absence-requests
// ------------------------------
router.get("/absence-requests", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 공결 및 이의']
  // #swagger.summary = '공결 신청 목록 조회'
  try {
    const instructorId = req.session.user.id;

    const requests = await AbsenceRequest.findAll({
      include: [
        {
          model: Course,
          as: "Course",
          where: { instructor_id: instructorId },
          attributes: ["id", "name"],
        },
        {
          model: User,
          as: "Student",
          attributes: ["id", "name"],
        },
        {
          model: AttendanceSession,
          as: "Session",
          attributes: ["week"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });

    const result = requests.map((r) => ({
      requestId: r.id,
      studentName: r.Student?.name || "알 수 없음",
      courseName: r.Course?.name || "알 수 없음",
      week: r.Session?.week,
      reasonType: r.reason_type,
      reasonText: r.reason_text,
      status: r.status,
      attachmentPath: r.attachment_path || null,
      attachmentName: r.attachment_original_name || null,
      reviewComment: r.review_comment || null,
    }));

    return res.json({ absenceRequests: result });
  } catch (err) {
    console.error("❌ 공결 요청 목록 조회 오류:", err);
    return res.status(500).json({ error: "서버 오류" });
  }
});

// ------------------------------
// 교수: 알림 조회
// GET /instructor/notifications
// ------------------------------
router.get("/notifications", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 알림 및 채팅']
  // #swagger.summary = '교수 알림 목록 조회'
  const instructorId = req.session.user.id;

  try {
    const notifications = await Notification.findAll({
      where: { user_id: instructorId },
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
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "알림 조회 실패" });
  }
});

router.post("/notifications/:id/read", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 알림 및 채팅']
  // #swagger.summary = '알림 읽음 처리'
  await Notification.update(
    { is_read: true },
    {
      where: {
        id: req.params.id,
        user_id: req.session.user.id,
      },
    }
  );
  res.json({ success: true });
});

// ------------------------------
// 채팅 (공용) - 기존 코드 유지
// ------------------------------
router.get("/chat/:targetId/course/:courseId", checkAuth, async (req, res) => {
  // #swagger.tags = ['알림 및 채팅']
  // #swagger.summary = '채팅 메시지 내역 조회'
  const { targetId, courseId } = req.params;
  const me = req.session.user;

  try {
    const messages = await Message.findAll({
      where: {
        course_id: courseId,
        [require("sequelize").Op.or]: [
          { sender_id: me.id, receiver_id: targetId },
          { sender_id: targetId, receiver_id: me.id },
        ],
      },
      include: [{ model: User, as: "Sender", attributes: ["id", "name", "role"] }],
      order: [["createdAt", "ASC"]],
    });

    res.json({
      messages: messages.map((m) => ({
        senderId: m.sender_id,
        senderName: m.Sender.name,
        senderRole: m.Sender.role,
        content: m.content,
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    console.error("채팅 메시지 조회 오류:", err);
    res.status(500).json({ error: "메시지 조회 실패" });
  }
});

// ------------------------------
// 메시지 전송 (공용)
// ------------------------------
router.post("/chat/:targetId/course/:courseId", checkAuth, async (req, res) => {
  // #swagger.tags = ['Instructor - 알림 및 채팅']
  // #swagger.summary = '메시지 전송'
  const { targetId, courseId } = req.params;
  const { content } = req.body;
  const me = req.session.user;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: "메시지 내용 없음" });
  }

  try {
    await Message.create({
      sender_id: me.id,
      receiver_id: Number(targetId),
      course_id: Number(courseId),
      content,
      is_read: false,
    });

    res.json({ message: "전송 성공" });
  } catch (err) {
    console.error("메시지 전송 오류:", err);
    res.status(500).json({ error: "메시지 전송 실패" });
  }
});
// 메시지 읽음 처리
router.post("/chat/:targetId/course/:courseId/read", checkAuth, async (req, res) => {
  // #swagger.tags = ['Instructor - 알림 및 채팅']
  // #swagger.summary = '메시지 읽음처리'
  const { targetId, courseId } = req.params;
  const me = req.session.user;

  await Message.update(
    { is_read: true },
    {
      where: {
        sender_id: targetId,
        receiver_id: me.id,
        course_id: courseId,
        is_read: false,
      },
    }
  );

  res.json({ success: true });
});

// 교수: 특정 과목 수강 학생 목록
router.get("/courses/:courseId/students", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 과목 및 학생']
  // #swagger.summary = '과목 수강 학생 목록 조회'
  const { courseId } = req.params;

  try {
    const students = await StudentCourse.findAll({
      where: { course_id: courseId },
      include: [{ model: User, attributes: ["id", "name", "user_id"] }],
    });

    res.json({
      students: students.map((e) => ({
        id: e.User.id,
        name: e.User.name,
        user_id: e.User.user_id,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "학생 목록 조회 실패" });
  }
});

// 알림 삭제
router.delete("/notifications/:id", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 투표']
  // #swagger.summary = '과목 내 투표 생성 및 알림 발송'
  const { id } = req.params;

  try {
    const deleted = await Notification.destroy({
      where: { id, user_id: req.session.user.id },
    });

    if (deleted === 0) return res.status(404).json({ error: "알림 없음" });

    res.json({ success: true });
  } catch (err) {
    console.error("알림 삭제 실패:", err);
    res.status(500).json({ error: "알림 삭제 실패" });
  }
});

// 투표 생성 및 알림 발송
router.post("/courses/:courseId/votes", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 투표']
  // #swagger.summary = '과목 내 투표 생성 및 알림 발송'
  const { courseId } = req.params;
  const { title, content } = req.body;

  try {
    // 1. 투표 생성
    const vote = await Vote.create({ course_id: courseId, title, content, status: 'open' });

    // 2. 수강 학생 목록 조회
    const enrollments = await StudentCourse.findAll({ where: { course_id: courseId } });

    // 3. 학생들에게 알림 생성
    if (enrollments.length > 0) {
      const notifications = enrollments.map(e => ({
        user_id: e.student_id,
        title: `🗳️ [투표] ${title}`,
        message: "새로운 공강/보강 투표가 등록되었습니다. 참여해주세요.",
        // 학생 대시보드 알림 클릭 시 이동할 URL
        link_url: JSON.stringify({ kind: "vote", voteId: vote.id }),
        is_read: false
      }));
      await Notification.bulkCreate(notifications);
    }

    res.json({ success: true, vote });
  } catch (err) {
    res.status(500).json({ error: "투표 생성 실패" });
  }
});

// 투표 마감 처리
router.post("/votes/:voteId/close", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Instructor - 투표']
  // #swagger.summary = '투표 마감 및 알림 발송'
  await Vote.update({ status: 'closed' }, { where: { id: req.params.voteId } });
  res.json({ success: true });
});

module.exports = router;
