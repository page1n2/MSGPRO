"use strict";

const http = require("http");
const { config } = require("./config");
const log = require("./log");
const db = require("./db");
const { ZaloPlatformClient } = require("./platform");
const { createServer } = require("./http");
const { startScheduler } = require("./scheduler");

async function main() {
  const cfg = config();
  const pool = db.poolFor(cfg.databaseUrl);
  await db.ensureRows(pool);
  const zalo = new ZaloPlatformClient(log, cfg.platformBotToken, cfg.platformDataDir);
  const server = http.createServer(createServer({
    pool,
    zalo,
    log,
    token: cfg.internalToken,
    webhookSecret: cfg.platformWebhookSecret,
  }));
  server.listen(cfg.port, "0.0.0.0", () => log.info("Dịch vụ nhắc Zalo đang lắng nghe", { port: cfg.port }));
  startScheduler(pool, zalo, log);
  setInterval(() => {
    zalo.poke()
      .then(async (state) => {
        const patch = {
          status: state.status,
          displayName: state.displayName,
          lastError: state.lastError,
          lastCheckedAt: new Date(),
        };
        if (state.status === "connected") patch.connectedAt = new Date();
        await db.saveSession(pool, patch);
      })
      .catch((error) => log.warn("Không đọc được trạng thái Zalo", { message: error.message }));
  }, 15000).unref?.();
}

main().catch((error) => {
  log.error("Không khởi động được dịch vụ nhắc Zalo", { message: error.message });
  process.exit(1);
});
