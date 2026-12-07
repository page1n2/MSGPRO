"use strict";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}`);
  return value;
}

function config() {
  return {
    port: Number(process.env.PORT || 3010),
    databaseUrl: required("DATABASE_URL"),
    internalToken: required("ZALO_BOT_TOKEN"),
    platformBotToken: required("ZALO_PLATFORM_BOT_TOKEN"),
    platformWebhookSecret: required("ZALO_PLATFORM_WEBHOOK_SECRET"),
    timezone: process.env.ZALO_TIMEZONE || "Asia/Ho_Chi_Minh",
    platformDataDir: process.env.ZALO_PLATFORM_DATA_DIR || "/data/platform",
  };
}

module.exports = { config };
