//공지 라우터

// routes/notice.js
const express = require("express");
const router = express.Router();
const { Notice, Notification, StudentCourse, Course } = require("../models");
const checkAuth = require("../middlewares/checkAuth");
const checkInstructor = require("../middlewares/checkInstructor");
const ACTION_TYPES = require("../utils/actionTypes");
const writeAuditLog = require("../utils/auditLogger");

// 1) 공지 조회 - 교수·학생 모두 가능
router.get("/:courseId", checkAuth, async (req, res) => {
  // #swagger.tags = ['Notice - 공지사항 관리']
  // #swagger.summary = '과목별 공지사항 목록 조회'
  // #swagger.description = '특정 과목에 등록된 모든 공지사항 리스트를 최신순으로 가져옵니다.'
  /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
  const { courseId } = req.params;
  try {
    const notices = await Notice.findAll({
      where: { course_id: courseId },
      order: [["createdAt", "DESC"]],
    });
    res.json({ notices });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "공지 조회 실패" });
  }
});


/// 2) 공지 작성 - 교수만 가능
router.post("/:courseId", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Notice - 공지사항 관리']
  // #swagger.summary = '새로운 공지사항 등록'
  // #swagger.description = '교수가 공지사항을 작성하며, 등록 시 수강생 전원에게 실시간 알림이 발송되고 감사 로그에 기록됩니다.'
  /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
  /* #swagger.parameters['obj'] = {
      in: 'body',
      description: '공지 제목 및 내용',
      schema: { $title: '기말고사 일정 안내', $content: '기말고사는 12월 20일입니다.' }
  } */
  const { courseId } = req.params;
  const { title, content } = req.body;
  const instructorId = req.session.user.id;

  try {
    const course = await Course.findByPk(courseId);
    if (!course) return res.status(404).json({ error: "존재하지 않는 과목" });

    const notice = await Notice.create({ course_id: courseId, title, content });

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.CREATE_NOTICE,
      targetType: "Notice",
      targetId: notice.id,
      description: `공지 등록 (${title})`,
    });

    // 수강생 알림 생성
    const students = await StudentCourse.findAll({ where: { course_id: courseId }, raw: true });
    await Promise.all(
      students.map(s => Notification.create({
        user_id: s.student_id,
        type: "announcement",
        title: `[${course.name}] 새 공지`,
        message: title,
        link_url: JSON.stringify({
          kind: "announcement",         // 공지 종류
          courseId,                     // 과목 ID
          noticeId: notice.id,           // 공지 ID
          url: `/student/notice.html?courseId=${courseId}&noticeId=${notice.id}`
        }),
        is_read: false,
      }))
    );

    // 교수 본인 알림
    await Notification.create({
      user_id: instructorId,
      type: "announcement",
      title: `[${course.name}] 공지 등록`,
      message: "공지가 성공적으로 등록되었습니다.",
      link_url: JSON.stringify({
          kind: "announcement",
          courseId,
          noticeId: notice.id,
          url: `/instructor/notice.html?courseId=${courseId}`
      }),
      is_read: true,
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "공지 작성 실패" });
  }
});

// 3) 공지 삭제 - 교수만
router.delete("/:noticeId", checkInstructor, async (req, res) => {
  // #swagger.tags = ['Notice - 공지사항 관리']
  // #swagger.summary = '공지사항 삭제'
  // #swagger.description = '특정 공지사항을 삭제하며, 삭제 내역은 감사 로그에 기록됩니다.'
  /* #swagger.parameters['noticeId'] = { description: '삭제할 공지 ID' } */
  const { noticeId } = req.params;

  try {
    const notice = await Notice.findByPk(noticeId);
    if (!notice) {
      return res.status(404).json({ error: "공지 없음" });
    }

    await notice.destroy();

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.DELETE_NOTICE,
      targetType: "Notice",
      targetId: notice.id,
      description: `공지 삭제 (id=${notice.id})`,
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "공지 삭제 실패" });
  }
});

// 학생: 공지 단건 조회
// GET /notice/:courseId/:noticeId
router.get("/:courseId/:noticeId", checkAuth, async (req, res) => {
  // #swagger.tags = ['Notice - 공지사항 관리']
  // #swagger.summary = '공지사항 상세 내용 조회'
  /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
  /* #swagger.parameters['noticeId'] = { description: '공지 ID' } */

  const { courseId, noticeId } = req.params;

  try {
    const notice = await Notice.findOne({
      where: {
        id: noticeId,
        course_id: courseId,
      },
    });

    if (!notice) {
      return res.status(404).json({ error: "공지 없음" });
    }

    res.json(notice);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "공지 조회 실패" });
  }
});

module.exports = router;