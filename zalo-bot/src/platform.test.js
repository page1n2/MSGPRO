"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { cleanChat } = require("./platform");

test("extracts a group from a Zalo Bot Platform update", () => {
  const group = cleanChat({
    update_id: 10,
    message: { chat: { id: "group-123", type: "group", title: "Tổ sản xuất" } },
  });
  assert.equal(group.zaloGroupId, "group-123");
  assert.equal(group.name, "Tổ sản xuất");
  assert.equal(group.kind, "group");
});

test("does not import a private chat without a group title", () => {
  assert.equal(cleanChat({ message: { chat: { id: "user-1", type: "private" } } }), null);
});

test("extracts a group from the production webhook payload shape", () => {
  const group = cleanChat({
    event_name: "message.text.received",
    message: {
      chat: { id: "group-456", chat_type: "GROUP", title: "Production Leaders" },
      text: "@Bot test",
    },
  });
  assert.equal(group.zaloGroupId, "group-456");
  assert.equal(group.name, "Production Leaders");
});

test("extracts alternate group-name fields from a webhook", () => {
  const group = cleanChat({
    message: { chat: { id: "group-789", chat_type: "GROUP", group_name: "Line Leaders" } },
  });
  assert.equal(group.name, "Line Leaders");
});
