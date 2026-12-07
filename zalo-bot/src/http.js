"use strict";

const crypto = require("crypto");
const db = require("./db");
const { recalculate } = require("./scheduler");
const { renderMessageTemplate } = require("./template");

function authorized(req, token) {
  const header = req.headers["x-zalo-internal-token"];
  if (!header || !token) return false;
  const a = Buffer.from(String(header));
  const b = Buffer.from(String(token));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function secretMatches(value, secret) {
  if (!value || !secret) return false;
  const a = Buffer.from(String(value));
  const b = Buffer.from(String(secret));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 32000) {
        reject(new Error("Nội dung quá dài"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(new Error("JSON không hợp lệ")); }
    });
    req.on("error", reject);
  });
}

function send(res, status, body, type) {
  const payload = type === "png" ? body : Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    "content-type": type === "png" ? "image/png" : "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": payload.length,
  });
  res.end(payload);
}


function forwardToReportBot(update, webhookSecret, log) {
  const target = process.env.REPORT_BOT_WEBHOOK_URL || "http://meritronics_report_api:8000/webhook/zalo";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  fetch(target, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-bot-api-secret-token": String(webhookSecret || ""),
    },
    body: JSON.stringify(update),
    signal: controller.signal,
  })
    .then((resp) => {
      if (!resp.ok) {
        log.warn("Forward webhook to report-bot returned non-2xx", { status: resp.status });
      }
    })
    .catch((err) => {
      log.warn("Forward webhook to report-bot failed", { message: err.message });
    })
    .finally(() => clearTimeout(timer));
}

function createServer(deps) {
  const { pool, zalo, log, token, webhookSecret } = deps;
  return async function handle(req, res) {
    const url = new URL(req.url, "http://zalo-bot.local");
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return send(res, 200, { ok: true, status: zalo.status });
      }
      if (req.method === "POST" && url.pathname === "/api/zalo-bot/webhook") {
        const update = await readBody(req);
        const verificationRequest = Object.keys(update).length === 0;
        if (!verificationRequest && !secretMatches(req.headers["x-bot-api-secret-token"], webhookSecret)) {
          return send(res, 401, { error: "Invalid webhook secret" });
        }
        if (verificationRequest) return send(res, 200, { ok: true });
        const groups = zalo.acceptUpdate(update);
        await db.replaceGroups(pool, groups);
        log.info("Received Zalo Bot webhook event", {
          eventName: String(update?.event_name || update?.result?.event_name || "unknown").slice(0, 100),
          groups: groups.length,
        });
        forwardToReportBot(update, webhookSecret, log);
        return send(res, 200, { ok: true });
      }
      if (!authorized(req, token)) return send(res, 401, { error: "Không được phép" });
      if (req.method === "GET" && url.pathname === "/session") {
        return send(res, 200, zalo.publicState());
      }
      if (req.method === "GET" && url.pathname === "/session/qr") {
        const image = zalo.qrImage();
        if (!image) return send(res, 404, { error: "Chưa có mã QR" });
        return send(res, 200, image, "png");
      }
      if (req.method === "POST" && url.pathname === "/session/connect") {
        const state = await zalo.connect();
        await db.saveSession(pool, {
          status: state.status,
          displayName: state.displayName,
          lastError: state.lastError,
          lastCheckedAt: new Date(),
          connectedAt: state.status === "connected" ? new Date() : null,
        });
        return send(res, 200, state);
      }
      if (req.method === "POST" && url.pathname === "/session/logout") {
        const state = await zalo.logout();
        await db.saveSession(pool, {
          status: "disconnected",
          displayName: null,
          encryptedState: null,
          lastError: null,
          connectedAt: null,
          lastCheckedAt: new Date(),
        });
        return send(res, 200, state);
      }
      if (req.method === "POST" && url.pathname === "/groups/sync") {
        const groups = await zalo.syncGroups();
        await db.replaceGroups(pool, groups);
        await db.saveSession(pool, { status: zalo.status, displayName: zalo.displayName, lastCheckedAt: new Date(), lastError: null });
        return send(res, 200, { count: groups.length });
      }
      if (req.method === "POST" && url.pathname === "/send-test") {
        const body = await readBody(req);
        const settings = await db.settings(pool);
        if (!settings.botEnabled) return send(res, 409, { error: "Bot đang tắt." });
        const group = await db.groupByZaloId(pool, body.zaloGroupId);
        if (!group || !group.allowed || !group.enabled || !group.present) {
          return send(res, 409, { error: "Nhóm chưa được phép nhận tin." });
        }
        const sent = await db.countSentLastHour(pool);
        if (sent >= settings.maxSendsPerHour) return send(res, 429, { error: "Đã đạt giới hạn số tin trong một giờ." });
        const renderedBody = renderMessageTemplate(body.body, new Date(), settings.timezone);
        const result = await zalo.sendToGroup(group.zaloGroupId, renderedBody, group.name);
        await db.insertLog(pool, {
          id: crypto.randomUUID(),
          reminderId: null,
          groupId: group.id,
          slotKey: null,
          reminderName: "Gửi thử",
          groupName: group.name,
          groupZaloId: group.zaloGroupId,
          body: renderedBody,
          status: result.status,
          error: result.error,
          isTest: true,
        });
        if (result.status === "success") await db.noteSuccess(pool);
        else await db.noteFailure(pool, result.status === "unknown");
        return send(res, result.status === "success" ? 200 : 502, result);
      }
      if (req.method === "POST" && url.pathname === "/recalculate") {
        const settings = await db.settings(pool);
        await recalculate(pool, settings.timezone);
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: "Không có đường dẫn này" });
    } catch (error) {
      log.error("Lỗi HTTP nội bộ", { message: error.message });
      return send(res, 500, { error: error.message || "Lỗi dịch vụ Zalo" });
    }
  };
}

module.exports = { createServer };
