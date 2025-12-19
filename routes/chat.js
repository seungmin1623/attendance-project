// routes/chat.js
const express = require("express");
const router = express.Router();
const { Message, User, Course, Notification  } = require("../models");
const { Op } = require("sequelize");
const checkAuth = require("../middlewares/checkAuth");

// ----------------------------
// 채팅방 메시지 조회 (공용)
// ----------------------------
router.get(
  "/student/:targetId/course/:courseId",
  checkAuth,
  async (req, res) => {
    // #swagger.tags = ['Chat - 메시지 관리']
    // #swagger.summary = '채팅 메시지 목록 조회'
    // #swagger.description = '특정 과목 내에서 상대방과 주고받은 모든 메시지 내역을 가져오고, 나에게 온 메시지를 읽음 처리합니다.'
    /* #swagger.parameters['targetId'] = { description: '대화 상대방의 ID (교수 또는 학생)' } */
    /* #swagger.parameters['courseId'] = { description: '해당 과목의 ID' } */
    /* #swagger.responses[200] = {
        description: '메시지 내역 조회 성공',
        schema: {
            courseName: '컴퓨터네트워크',
            partnerName: '김교수',
            messages: [
                { senderId: 1, senderName: '홍길동', senderRole: 'student', content: '안녕하세요.', createdAt: '2025-12-19T01:29:40Z' }
            ]
        }
    } */
    

    console.log("📌 params:", req.params);
    console.log("📌 session user:", req.session.user);

    const myId = req.session.user.id;
    const { targetId, courseId } = req.params;

    if (!targetId || !courseId) {
      console.error("❌ 파라미터 누락", { targetId, courseId });
      return res.status(400).json({ error: "채팅 파라미터 누락" });
    }
    try {
      // 1️⃣ 과목 조회
      const course = await Course.findByPk(courseId, {
        attributes: ["id", "name"],
      });

      // 2️⃣ 상대방 조회
      const partner = await User.findByPk(targetId, {
        attributes: ["id", "name", "role"],
      });

      const messages = await Message.findAll({
        where: {
          course_id: courseId,
          [Op.or]: [
            { sender_id: myId, receiver_id: targetId },
            { sender_id: targetId, receiver_id: myId },
          ],
        },
        include: [
          {
            model: User,
            as: "Sender",
            attributes: ["id", "name", "role"],
          },
        ],
        order: [["createdAt", "ASC"]],
      });

      // 읽음 처리
      await Message.update(
        { is_read: true },
        {
          where: {
            receiver_id: myId,
            sender_id: targetId,
            course_id: courseId,
          },
        }
      );

      res.json({
        courseName: course?.name ?? "",
        partnerName: partner?.name ?? "",
        messages: messages.map(m => ({
          senderId: m.sender_id,
          senderName: m.Sender?.name ?? "알 수 없음",
          senderRole: m.Sender?.role ?? "unknown",
          content: m.content,
          createdAt: m.createdAt,
        })),
      });

    } catch (err) {
      console.error("채팅 메시지 조회 오류:", err);
      res.status(500).json({ error: "메시지 조회 실패" });
    }
  }
);

// ----------------------------
// 메시지 전송 (공용)
// ----------------------------
router.post(
    // #swagger.tags = ['Chat - 메시지 관리']
    // #swagger.summary = '메시지 전송 및 알림 생성'
    // #swagger.description = '상대방에게 메시지를 보내고, 상대방의 알림 목록에 새로운 메시지 도착 알림을 추가합니다.'
    /* #swagger.parameters['targetId'] = { description: '받는 사람의 ID' } */
    /* #swagger.parameters['courseId'] = { description: '해당 과목의 ID' } */
    /* #swagger.parameters['obj'] = {
        in: 'body',
        description: '전송할 메시지 내용',
        schema: { $content: '교수님, 질문이 있습니다.' }
    } */
  "/student/:targetId/course/:courseId",
  checkAuth,
  async (req, res) => {
    const { targetId, courseId } = req.params;
    const { content } = req.body;
    const me = req.session.user;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: "내용 없음" });
    }

    try {
      // 1️⃣ 메시지 저장
      await Message.create({
        sender_id: me.id,
        receiver_id: Number(targetId),
        course_id: Number(courseId),
        content,
        is_read: false,
      });

      // 2️⃣ 알림 생성 (⭐ 핵심)
      await Notification.create({
        user_id: Number(targetId),          // ✅ 받는 사람 = 상대방
        type: "chat",
        title: `${me.name}님의 새 메시지`,   // ✅ 보낸 사람 이름
        message: content.length > 40
          ? content.slice(0, 40) + "..."
          : content,
        link_url: JSON.stringify({
          kind: "chat",
          courseId: Number(courseId),
          targetId: me.id,                  // ✅ 채팅 상대 = 나
        }),
        is_read: false,
        });

      res.json({ message: "전송 성공" });

    } catch (err) {
      console.error("메시지 전송 오류:", err);
      res.status(500).json({ error: "전송 실패" });
    }
  }
);
module.exports = router;