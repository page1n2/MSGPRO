"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { renderMessageTemplate } = require("./template");

test("renders report date using Vietnam time", () => {
  const at = new Date("2026-12-02T01:30:00.000Z");
  const message = renderMessageTemplate("Báo cáo ngày {date} lúc {time}", at, "Asia/Ho_Chi_Minh");
  assert.equal(message, "Báo cáo ngày 02/12/2026 lúc 08:30");
});

test("renders every repeated token and keeps ordinary text", () => {
  const at = new Date("2026-12-31T18:00:00.000Z");
  const message = renderMessageTemplate("{date}|{date}|{date_iso}|{weekday}", at, "Asia/Ho_Chi_Minh");
  assert.equal(message, "01/01/2027|01/01/2027|2027-01-01|Friday");
});

test("leaves unknown tokens unchanged", () => {
  assert.equal(renderMessageTemplate("Xin chào {employee}", new Date("2026-12-02T00:00:00Z")), "Xin chào {employee}");
});
