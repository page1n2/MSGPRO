"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeNextRun,
  evaluateTick,
  initialNotBefore,
  isQuiet,
  pickConversation,
  zonedToUtc,
  parts,
} = require("./schedule");

const tz = "Asia/Ho_Chi_Minh";

function atIct(ymd, hm) {
  const [y, m, d] = ymd.split("-").map(Number);
  const [hh, mm] = hm.split(":").map(Number);
  return zonedToUtc(y, m, d, hh, mm, tz);
}

test("08:00 ICT is 01:00 UTC", () => {
  const at = atIct("2026-11-30", "08:00");
  assert.equal(at.toISOString(), "2026-11-30T01:00:00.000Z");
  const p = parts(at, tz);
  assert.equal(p.hour, 8);
  assert.equal(p.minute, 0);
  assert.equal(p.isoWeekday, 1);
});

test("once in the future", () => {
  const now = atIct("2026-11-30", "07:00");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-11-30",
    sendTime: "08:00",
    repeatType: "once",
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot.at.toISOString(), "2026-11-30T01:00:00.000Z");
  assert.equal(slot.slotKey, "r1|2026-11-30T08:00");
});

test("once already past the grace window is not returned", () => {
  const now = atIct("2026-11-30", "08:05");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-11-30",
    sendTime: "08:00",
    repeatType: "once",
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot, null);
});

test("daily skips today after grace and uses tomorrow", () => {
  const now = atIct("2026-11-30", "09:00");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-11-01",
    sendTime: "08:00",
    repeatType: "daily",
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot.slotKey, "r1|2026-12-01T08:00");
});

test("weekdays only Monday and Thursday", () => {
  const now = atIct("2026-11-29", "12:00");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-11-01",
    sendTime: "10:00",
    repeatType: "weekdays",
    weekdays: "1,4",
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot.slotKey, "r1|2026-11-30T10:00");
});

test("weekly uses the weekday of the start date", () => {
  const now = atIct("2026-11-25", "09:00");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-11-02",
    sendTime: "16:00",
    repeatType: "weekly",
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot.slotKey, "r1|2026-11-30T16:00");
});

test("monthly last day in February", () => {
  const now = atIct("2026-02-01", "09:00");
  const slot = computeNextRun({
    id: "r1",
    startDate: "2026-01-31",
    sendTime: "10:00",
    repeatType: "monthly",
    monthlyLastDay: true,
    timezone: tz,
  }, initialNotBefore(now));
  assert.equal(slot.slotKey, "r1|2026-02-28T10:00");
});

test("same slot key is stable", () => {
  const now = atIct("2026-11-30", "07:59");
  const a = computeNextRun({
    id: "r1", startDate: "2026-11-30", sendTime: "08:00", repeatType: "once", timezone: tz,
  }, initialNotBefore(now));
  const b = computeNextRun({
    id: "r1", startDate: "2026-11-30", sendTime: "08:00", repeatType: "once", timezone: tz,
  }, initialNotBefore(now));
  assert.equal(a.slotKey, b.slotKey);
});

test("quiet hours cover overnight and leave the morning open", () => {
  const settings = { quietHoursEnabled: true, quietStart: "22:00", quietEnd: "07:00", timezone: tz };
  assert.equal(isQuiet(atIct("2026-11-30", "23:15"), settings), true);
  assert.equal(isQuiet(atIct("2026-11-30", "06:59"), settings), true);
  assert.equal(isQuiet(atIct("2026-11-30", "08:00"), settings), false);
});

test("a due slot sends once, a late slot is missed, an unknown slot is blocked", () => {
  const now = atIct("2026-11-30", "08:00");
  const base = {
    reminder: {
      id: "r1",
      enabled: true,
      sendTime: "08:00",
      nextRunAt: atIct("2026-11-30", "08:00").toISOString(),
      windowStart: "07:00",
      windowEnd: "18:00",
    },
    now,
    settings: {
      botEnabled: true,
      quietHoursEnabled: true,
      quietStart: "22:00",
      quietEnd: "07:00",
      maxSendsPerHour: 12,
      timezone: tz,
    },
    group: { allowed: true, enabled: true, present: true, zaloGroupId: "g-1" },
    sentThisHour: 0,
    openLog: null,
  };
  assert.equal(evaluateTick(base).action, "send");
  assert.equal(evaluateTick({ ...base, now: atIct("2026-11-30", "08:03") }).action, "miss");
  assert.equal(evaluateTick({
    ...base,
    openLog: { slotKey: "r1|2026-11-30T08:00", status: "unknown" },
  }).action, "block");
  assert.equal(evaluateTick({
    ...base,
    group: { allowed: false, enabled: true, present: true, zaloGroupId: "g-1" },
  }).action, "skip");
});

test("duplicate names are ignored and only one exact group id may be chosen", () => {
  const items = [
    { zaloGroupId: "g-1", name: "Tổ sản xuất" },
    { zaloGroupId: "g-2", name: "Tổ sản xuất" },
  ];
  assert.equal(pickConversation(items, "g-2").ok, true);
  assert.equal(pickConversation(items, "missing").ok, false);
  assert.equal(pickConversation([
    { zaloGroupId: "g-1", name: "A" },
    { zaloGroupId: "g-1", name: "A" },
  ], "g-1").ok, false);
});
