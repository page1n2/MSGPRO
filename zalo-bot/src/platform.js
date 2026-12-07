"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const API_ROOT = "https://bot-api.zaloplatforms.com";

function cleanChat(update) {
  update = update?.result || update;
  const message = update?.message || update?.edited_message || update?.channel_post || null;
  const chat = message?.chat || update?.my_chat_member?.chat || update?.chat_member?.chat || null;
  if (!chat || chat.id === undefined || chat.id === null) return null;
  const type = String(chat.type || chat.chat_type || "").toLowerCase();
  const title = String(
    chat.title || chat.name || chat.display_name || chat.group_name || chat.chat_name || "",
  ).trim();
  if (!title && type !== "group" && type !== "supergroup") return null;
  return {
    id: crypto.randomUUID(),
    zaloGroupId: String(chat.id),
    name: (title || `Zalo group ${String(chat.id).slice(-6)}`).slice(0, 200),
    kind: "group",
    memberCount: Number.isFinite(Number(chat.member_count)) ? Number(chat.member_count) : null,
  };
}

class ZaloPlatformClient {
  constructor(log, token, dataDir = "/data/platform") {
    this.log = log;
    this.token = token;
    this.dataDir = dataDir;
    this.groupsFile = path.join(dataDir, "groups.json");
    this.offsetFile = path.join(dataDir, "offset.txt");
    this.status = "disconnected";
    this.displayName = null;
    this.lastError = null;
    this.provider = "platform";
  }

  async call(method, payload = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${API_ROOT}/bot${this.token}/${method}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (method === "getUpdates" && Number(data.error_code) === 408) return [];
      if (!response.ok || data.ok !== true) {
        throw new Error(String(data.description || `Zalo Bot API error ${response.status}`).slice(0, 300));
      }
      return data.result;
    } finally {
      clearTimeout(timer);
    }
  }

  async connect() {
    try {
      const bot = await this.call("getMe");
      this.status = "connected";
      this.displayName = String(bot?.display_name || bot?.name || bot?.first_name || bot?.username || "Zalo Bot").slice(0, 120);
      this.lastError = null;
    } catch (error) {
      this.status = "disconnected";
      this.lastError = error.message || "Không kết nối được Zalo Bot Platform.";
    }
    return this.publicState();
  }

  async logout() {
    this.status = "disconnected";
    this.lastError = "Token vẫn được lưu trên máy chủ. Bấm Kết nối lại để kiểm tra kết nối.";
    return this.publicState();
  }

  async poke() {
    return this.connect();
  }

  readGroups() {
    try {
      const rows = JSON.parse(fs.readFileSync(this.groupsFile, "utf8"));
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  writeGroups(groups) {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.groupsFile, JSON.stringify(groups, null, 2), { mode: 0o600 });
  }

  readOffset() {
    try {
      const value = Number(fs.readFileSync(this.offsetFile, "utf8").trim());
      return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
    } catch {
      return undefined;
    }
  }

  writeOffset(offset) {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.writeFileSync(this.offsetFile, String(offset), { mode: 0o600 });
  }

  acceptUpdate(update) {
    const known = new Map(this.readGroups().map((group) => [group.zaloGroupId, group]));
    const group = cleanChat(update);
    if (!group) return [...known.values()];
    const existing = known.get(group.zaloGroupId);
    known.set(group.zaloGroupId, { ...existing, ...group, id: existing?.id || group.id });
    const groups = [...known.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
    this.writeGroups(groups);
    return groups;
  }

  async syncGroups() {
    await this.connect();
    if (this.status !== "connected") throw new Error(this.lastError || "Zalo Bot Platform chưa kết nối.");
    const known = new Map(this.readGroups().map((group) => [group.zaloGroupId, group]));
    let offset = this.readOffset();
    for (let page = 0; page < 5; page += 1) {
      const payload = { timeout: 1, limit: 100, ...(offset !== undefined ? { offset } : {}) };
      const updates = await this.call("getUpdates", payload);
      const rows = Array.isArray(updates) ? updates : [];
      let highest = null;
      for (const update of rows) {
        const group = cleanChat(update);
        if (group) {
          const existing = known.get(group.zaloGroupId);
          known.set(group.zaloGroupId, { ...existing, ...group, id: existing?.id || group.id });
        }
        const updateId = Number(update?.update_id);
        if (Number.isSafeInteger(updateId)) highest = highest === null ? updateId : Math.max(highest, updateId);
      }
      if (highest !== null) {
        offset = highest + 1;
        this.writeOffset(offset);
      }
      if (rows.length < 100 || highest === null) break;
    }
    const groups = [...known.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
    this.writeGroups(groups);
    this.log.info("Đã đồng bộ nhóm từ Zalo Bot Platform", { count: groups.length });
    return groups;
  }

  async sendToGroup(zaloGroupId, body) {
    if (String(body || "").length < 1 || String(body).length > 2000) {
      return { status: "failed", error: "Nội dung phải có từ 1 đến 2000 ký tự." };
    }
    try {
      const result = await this.call("sendMessage", { chat_id: String(zaloGroupId), text: String(body) });
      return result?.message_id ? { status: "success" } : { status: "unknown", error: "Zalo không trả về mã tin nhắn." };
    } catch (error) {
      return { status: "failed", error: error.message || "Zalo Bot Platform từ chối gửi tin." };
    }
  }

  publicState() {
    return {
      provider: this.provider,
      status: this.status,
      displayName: this.displayName,
      lastError: this.lastError,
      hasQr: false,
      hasScreen: false,
    };
  }

  qrImage() {
    return null;
  }
}

module.exports = { ZaloPlatformClient, cleanChat };
