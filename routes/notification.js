//알림 조회 API
const express = require("express");
const router = express.Router();
const { Notification } = require("../models");
const checkAuth = require("../middlewares/checkAuth");

router.get("/", checkAuth, async (req, res) => {
    // #swagger.tags = ['Notification - 알림 관리']
    // #swagger.summary = '사용자 알림 목록 조회'
    // #swagger.description = '현재 로그인한 사용자의 최근 알림 20개를 조회하며, JSON 문자열로 저장된 link_url을 객체로 변환하여 반환합니다.'
    /* #swagger.responses[200] = {
        description: '알림 목록 및 읽지 않은 개수 반환',
        schema: {
            notifications: [{ id: 1, title: '새 메시지', is_read: false, link_url: { kind: 'chat', targetId: 5 } }],
            unreadCount: 1
        }
    } */
  try {
    const userId = req.session.user.id;

    const notifications = await Notification.findAll({
      where: { user_id: userId },
      order: [["createdAt", "DESC"]],
      limit: 20,
    });

    const parsed = notifications.map(n => {
      const json = n.toJSON();
      return {
        ...json,
        link_url: typeof json.link_url === "string"
          ? JSON.parse(json.link_url)
          : json.link_url,
      };
    });

    const unreadCount = parsed.filter(n => !n.is_read).length;

    res.json({ notifications: parsed, unreadCount });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "알림 조회 실패" });
  }
});


//안읽은 알림개수 카운터
router.get("/unread-count", checkAuth, async (req, res) => {
    // #swagger.tags = ['Notification - 알림 관리']
    // #swagger.summary = '읽지 않은 알림 개수 요약'
    // #swagger.description = '현재 사용자가 아직 읽지 않은 알림의 총 개수만 빠르게 반환합니다.'
  const userId = req.session.user.id;

  const count = await Notification.count({
    where: {
      user_id: userId,
      is_read: false,
    },
  });

  res.json({ count });
});


//읽음 처리 API
// POST /notifications/:id/read
router.post("/:id/read", checkAuth, async (req, res) => {
    // #swagger.tags = ['Notification - 알림 관리']
    // #swagger.summary = '특정 알림 읽음 처리'
    // #swagger.description = '사용자가 특정 알림을 클릭하거나 확인했을 때 읽음 상태(is_read=true)로 업데이트합니다.'
    /* #swagger.parameters['id'] = { description: '알림 ID' } */
  try {
    await Notification.update(
      { is_read: true },
      { where: { id: req.params.id, user_id: req.session.user.id } }
    );
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "알림 읽음 처리 실패" });
  }
});

// 알림 삭제
router.delete("/:id", checkAuth, async (req, res) => {
    // #swagger.tags = ['Notification - 알림 관리']
    // #swagger.summary = '특정 알림 삭제'
    // #swagger.description = '사용자의 알림 목록에서 특정 알림을 영구적으로 삭제합니다. 본인의 알림만 삭제 가능합니다.'
    /* #swagger.parameters['id'] = { description: '삭제할 알림 ID' } */
  const userId = req.session.user.id;
  const notificationId = req.params.id;

  try {
    const deleted = await Notification.destroy({
      where: {
        id: notificationId,
        user_id: userId   // ⭐ 본인 알림만 삭제 가능
      }
    });

    if (!deleted) {
      return res.status(404).json({ error: "알림 없음" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "알림 삭제 실패" });
  }
});




module.exports = router;