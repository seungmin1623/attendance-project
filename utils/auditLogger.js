const { AuditLog } = require("../models");

async function writeAuditLog(req, {
  actionType,
  targetType = null,
  targetId = null,
  description = "",  
}) {
  try {
    await AuditLog.create({
      actor_user_id: req.session?.user?.id ?? null,
      actor_role: req.session?.user?.role ?? "system",
      action_type: actionType,
      target_type: targetType,
      target_id: targetId,
      description: description || "(설명 없음)", // ⭐ 안전장치
      ip_address: req.ip,
      user_agent: req.headers["user-agent"],
    });
  } catch (err) {
    console.error("❌ AuditLog 기록 실패 (무시됨):", err.message);
  }
}

module.exports = writeAuditLog;
