"use strict";

const crypto = require("crypto");
const db = require("./db");
const {
  GRACE_MS,
  computeNextRun,
  evaluateTick,
  initialNotBefore,
} = require("./schedule");
const { renderMessageTemplate } = require("./template");

function reminderFields(row, timezone) {
  return {
    id: row.id,
    startDate: typeof row.startDate === "string" ? row.startDate.slice(0, 10) : row.startDate.toISOString().slice(0, 10),
    sendTime: row.sendTime,
    repeatType: row.repeatType,
    weekdays: row.weekdays,
    monthlyLastDay: row.monthlyLastDay,
    timezone,
  };
}

async function recalculate(pool, timezone) {
  const rows = await db.allReminders(pool);
  const now = new Date();
  for (const row of rows) {
    if (!row.enabled) continue;
    const next = computeNextRun(reminderFields(row, timezone), initialNotBefore(now));
    await db.setNextRun(pool, row.id, next ? next.at : null);
    if (!next && row.repeatType === "once") await db.disableReminder(pool, row.id);
  }
}

async function moveForward(pool, row, now, timezone) {
  if (row.repeatType === "once") {
    await db.disableReminder(pool, row.id);
    return;
  }
  const fields = reminderFields(row, timezone);
  const after = new Date(new Date(row.nextRunAt).getTime() + 1);
  let next = computeNextRun(fields, after);
  if (next && now.getTime() - next.at.getTime() > GRACE_MS) {
    next = computeNextRun(fields, new Date(now.getTime() - GRACE_MS + 1));
  }
  if (!next) await db.disableReminder(pool, row.id);
  else await db.setNextRun(pool, row.id, next.at);
}

async function tick(pool, zalo, log) {
  const stale = await db.expireUnknown(pool);
  if (stale > 0) {
    await db.noteFailure(pool, true);
    log.warn("Đánh dấu lần gửi dở dang là chưa xác định và dừng bot", { count: stale });
    return;
  }
  const current = await db.settings(pool);
  if (!current?.botEnabled) return;
  const now = new Date();
  const sentThisHour = await db.countSentLastHour(pool);
  const due = await db.remindersDue(pool);
  for (const row of due) {
    const fresh = await db.settings(pool);
    if (!fresh.botEnabled) return;
    const openLog = await db.recentOpenLog(pool, row.id);
    const renderedBody = renderMessageTemplate(row.body, new Date(row.nextRunAt), fresh.timezone);
    const decision = evaluateTick({
      reminder: row,
      now,
      settings: fresh,
      group: {
        allowed: row.allowed,
        enabled: row.groupEnabled,
        present: row.present,
        zaloGroupId: row.zaloGroupId,
      },
      sentThisHour,
      openLog,
    });
    if (decision.action === "idle" || decision.action === "wait" || decision.action === "wait_rate") continue;
    if (decision.action === "block") {
      await db.noteFailure(pool, true);
      log.warn("Dừng bot vì kết quả lần gửi trước chưa xác định", { reminderId: row.id });
      return;
    }
    if (decision.action === "miss" || decision.action === "skip") {
      await db.insertLog(pool, {
        id: crypto.randomUUID(),
        reminderId: row.id,
        groupId: row.groupId,
        slotKey: decision.slotKey,
        reminderName: row.name,
        groupName: row.groupName,
        groupZaloId: row.zaloGroupId || "",
        body: renderedBody,
        status: decision.action === "miss" ? "skipped_missed" : decision.status,
        error: decision.error || (decision.action === "miss" ? "Đã qua giờ gửi khi dịch vụ không xử lý kịp. Không gửi bù." : null),
        isTest: false,
      });
      await moveForward(pool, row, now, fresh.timezone);
      continue;
    }
    const claimId = crypto.randomUUID();
    const claimed = await db.claimSlot(pool, {
      id: claimId,
      reminderId: row.id,
      groupId: row.groupId,
      slotKey: decision.slotKey,
      reminderName: row.name,
      groupName: row.groupName,
      groupZaloId: row.zaloGroupId,
      body: renderedBody,
    });
    if (!claimed) {
      log.info("Bỏ qua vì mốc giờ đã được ghi nhận", { reminderId: row.id });
      await moveForward(pool, row, now, fresh.timezone);
      continue;
    }
    let result;
    try {
      result = await zalo.sendToGroup(row.zaloGroupId, renderedBody, row.groupName);
    } catch (error) {
      result = { status: "failed", error: error.message || "Lỗi gửi" };
    }
    await db.finishLog(pool, claimId, result.status, result.error);
    if (result.status === "success") await db.noteSuccess(pool);
    else await db.noteFailure(pool, result.status === "unknown");
    await moveForward(pool, row, now, fresh.timezone);
    if (result.status === "unknown") return;
  }
}

function startScheduler(pool, zalo, log) {
  const timer = setInterval(() => {
    tick(pool, zalo, log).catch((error) => log.error("Lỗi vòng nhắc", { message: error.message }));
  }, 20000);
  timer.unref?.();
  return timer;
}

module.exports = { recalculate, tick, startScheduler, moveForward };
