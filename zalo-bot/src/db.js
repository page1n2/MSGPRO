"use strict";

const { Pool } = require("pg");

function poolFor(databaseUrl) {
  return new Pool({ connectionString: databaseUrl, max: 4, idleTimeoutMillis: 30000 });
}

async function ensureRows(pool) {
  await pool.query(`INSERT INTO "zalo_bot_settings" ("id","updatedAt") VALUES ('default', NOW()) ON CONFLICT ("id") DO NOTHING`);
  await pool.query(`INSERT INTO "zalo_session" ("id","updatedAt") VALUES ('default', NOW()) ON CONFLICT ("id") DO NOTHING`);
}

async function settings(pool) {
  const { rows } = await pool.query(`SELECT * FROM "zalo_bot_settings" WHERE "id" = 'default'`);
  return rows[0];
}

async function sessionRow(pool) {
  const { rows } = await pool.query(`SELECT * FROM "zalo_session" WHERE "id" = 'default'`);
  return rows[0];
}

async function saveSession(pool, patch) {
  const fields = ["status", "displayName", "encryptedState", "lastError", "connectedAt", "lastCheckedAt"];
  const sets = [];
  const values = [];
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(patch, field)) {
      values.push(patch[field]);
      sets.push(`"${field}" = $${values.length}`);
    }
  }
  sets.push(`"updatedAt" = NOW()`);
  await pool.query(`UPDATE "zalo_session" SET ${sets.join(", ")} WHERE "id" = 'default'`, values);
}

async function remindersDue(pool) {
  const { rows } = await pool.query(`
    SELECT r.*, g."zaloGroupId", g."name" AS "groupName", g."allowed", g."enabled" AS "groupEnabled", g."present"
    FROM "zalo_reminders" r
    JOIN "zalo_groups" g ON g."id" = r."groupId"
    WHERE r."enabled" = true AND r."nextRunAt" IS NOT NULL
    ORDER BY r."nextRunAt" ASC
  `);
  return rows;
}

async function allReminders(pool) {
  const { rows } = await pool.query(`SELECT * FROM "zalo_reminders" ORDER BY "createdAt" ASC`);
  return rows;
}

async function setNextRun(pool, id, nextRunAt) {
  await pool.query(`UPDATE "zalo_reminders" SET "nextRunAt" = $2, "updatedAt" = NOW() WHERE "id" = $1`, [id, nextRunAt]);
}

async function disableReminder(pool, id) {
  await pool.query(`UPDATE "zalo_reminders" SET "enabled" = false, "nextRunAt" = NULL, "updatedAt" = NOW() WHERE "id" = $1`, [id]);
}

async function recentOpenLog(pool, reminderId) {
  const { rows } = await pool.query(`
    SELECT * FROM "zalo_send_logs"
    WHERE "reminderId" = $1
    ORDER BY "createdAt" DESC
    LIMIT 1
  `, [reminderId]);
  return rows[0] || null;
}

async function countSentLastHour(pool) {
  const { rows } = await pool.query(`
    SELECT COUNT(*)::int AS count FROM "zalo_send_logs"
    WHERE "status" = 'success' AND "createdAt" > NOW() - INTERVAL '1 hour'
  `);
  return rows[0].count;
}

async function claimSlot(pool, row) {
  const { rows } = await pool.query(`
    INSERT INTO "zalo_send_logs"
      ("id","reminderId","groupId","slotKey","reminderName","groupName","groupZaloId","body","status","isTest","createdAt")
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'sending',false,NOW())
    ON CONFLICT ("reminderId","slotKey") DO NOTHING
    RETURNING "id"
  `, [row.id, row.reminderId, row.groupId, row.slotKey, row.reminderName, row.groupName, row.groupZaloId, row.body]);
  return rows[0] || null;
}

async function insertLog(pool, row) {
  await pool.query(`
    INSERT INTO "zalo_send_logs"
      ("id","reminderId","groupId","slotKey","reminderName","groupName","groupZaloId","body","status","error","isTest","createdAt","finishedAt")
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW())
    ON CONFLICT ("reminderId","slotKey") DO NOTHING
  `, [row.id, row.reminderId, row.groupId, row.slotKey, row.reminderName, row.groupName, row.groupZaloId, row.body, row.status, row.error || null, !!row.isTest]);
}

async function finishLog(pool, id, status, error) {
  await pool.query(`
    UPDATE "zalo_send_logs" SET "status" = $2, "error" = $3, "finishedAt" = NOW() WHERE "id" = $1
  `, [id, status, error || null]);
}

async function expireUnknown(pool) {
  const { rowCount } = await pool.query(`
    UPDATE "zalo_send_logs"
    SET "status" = 'unknown',
        "error" = 'Tiến trình dừng trước khi xác nhận kết quả gửi.',
        "finishedAt" = NOW()
    WHERE "status" = 'sending' AND "createdAt" < NOW() - INTERVAL '3 minutes'
  `);
  return rowCount || 0;
}

async function noteFailure(pool, unknown) {
  if (unknown) {
    await pool.query(`
      UPDATE "zalo_bot_settings"
      SET "botEnabled" = false,
          "pausedReason" = 'Kết quả một lần gửi chưa xác định. Bot đã dừng để tránh gửi lại hoặc gửi trùng.',
          "consecutiveFailures" = "consecutiveFailures" + 1,
          "updatedAt" = NOW()
      WHERE "id" = 'default'
    `);
    return;
  }
  const { rows } = await pool.query(`
    UPDATE "zalo_bot_settings"
    SET "consecutiveFailures" = "consecutiveFailures" + 1, "updatedAt" = NOW()
    WHERE "id" = 'default'
    RETURNING "consecutiveFailures", "failureStopThreshold"
  `);
  const row = rows[0];
  if (row && row.consecutiveFailures >= row.failureStopThreshold) {
    await pool.query(`
      UPDATE "zalo_bot_settings"
      SET "botEnabled" = false,
          "pausedReason" = 'Gửi lỗi liên tục nên bot đã tự dừng.',
          "updatedAt" = NOW()
      WHERE "id" = 'default'
    `);
  }
}

async function noteSuccess(pool) {
  await pool.query(`
    UPDATE "zalo_bot_settings"
    SET "consecutiveFailures" = 0, "updatedAt" = NOW()
    WHERE "id" = 'default' AND "pausedReason" IS NULL
  `);
}

async function replaceGroups(pool, groups) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (groups.length > 0) {
      await client.query(`UPDATE "zalo_groups" SET "present" = false, "updatedAt" = NOW()`);
    }
    for (const group of groups) {
      await client.query(`
        INSERT INTO "zalo_groups" ("id","zaloGroupId","name","kind","memberCount","present","lastSeenAt","createdAt","updatedAt")
        VALUES ($1,$2,$3,$4,$5,true,NOW(),NOW(),NOW())
        ON CONFLICT ("zaloGroupId") DO UPDATE
        SET "name" = CASE
              WHEN EXCLUDED."name" LIKE 'Zalo group %'
               AND "zalo_groups"."name" NOT LIKE 'Zalo group %'
              THEN "zalo_groups"."name"
              ELSE EXCLUDED."name"
            END,
            "kind" = EXCLUDED."kind",
            "memberCount" = EXCLUDED."memberCount",
            "present" = true,
            "lastSeenAt" = NOW(),
            "updatedAt" = NOW()
      `, [group.id, group.zaloGroupId, group.name, group.kind, group.memberCount]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function groupByZaloId(pool, zaloGroupId) {
  const { rows } = await pool.query(`SELECT * FROM "zalo_groups" WHERE "zaloGroupId" = $1`, [zaloGroupId]);
  return rows[0] || null;
}

module.exports = {
  poolFor,
  ensureRows,
  settings,
  sessionRow,
  saveSession,
  remindersDue,
  allReminders,
  setNextRun,
  disableReminder,
  recentOpenLog,
  countSentLastHour,
  claimSlot,
  insertLog,
  finishLog,
  expireUnknown,
  noteFailure,
  noteSuccess,
  replaceGroups,
  groupByZaloId,
};
