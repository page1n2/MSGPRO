"use strict";

const GRACE_MS = 90 * 1000;
const DEFAULT_TZ = "Asia/Ho_Chi_Minh";

const WEEKDAY = { Sun: 7, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function pad(n) {
  return String(n).padStart(2, "0");
}

function parts(date, tz) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz || DEFAULT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const bag = {};
  for (const part of dtf.formatToParts(date)) bag[part.type] = part.value;
  let hour = Number(bag.hour);
  let day = Number(bag.day);
  let month = Number(bag.month);
  let year = Number(bag.year);
  if (hour === 24) {
    hour = 0;
    const rolled = addCalendarDays(year, month, day, 1);
    year = rolled.y;
    month = rolled.m;
    day = rolled.d;
  }
  return {
    year,
    month,
    day,
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
    isoWeekday: WEEKDAY[bag.weekday] || 0,
  };
}

function addCalendarDays(y, m, d, days) {
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function lastDayOfMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function parseHm(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function ymdKey(day) {
  return `${day.y}-${pad(day.month || day.m)}-${pad(day.day || day.d)}`;
}

function dayKey(day) {
  return `${day.y}-${pad(day.m)}-${pad(day.d)}`;
}

function compareDays(a, b) {
  if (a.y !== b.y) return a.y - b.y;
  if (a.m !== b.m) return a.m - b.m;
  return a.d - b.d;
}

function parseWeekdays(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map(Number).filter((n) => n >= 1 && n <= 7))].sort();
  }
  return [...new Set(String(value || "").split(",").map((s) => Number(s.trim())).filter((n) => n >= 1 && n <= 7))].sort();
}

function zonedToUtc(y, m, d, hour, minute, tz) {
  let utc = Date.UTC(y, m - 1, d, hour, minute, 0);
  for (let i = 0; i < 4; i += 1) {
    const got = parts(new Date(utc), tz);
    const gotUtc = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, 0);
    const wantUtc = Date.UTC(y, m - 1, d, hour, minute, 0);
    const diff = gotUtc - wantUtc;
    if (diff === 0) return new Date(utc);
    utc -= diff;
  }
  return new Date(utc);
}

function slotKey(reminderId, day, hour, minute) {
  return `${reminderId}|${dayKey(day)}T${pad(hour)}:${pad(minute)}`;
}

function matchesDay(reminder, day, start) {
  if (compareDays(day, start) < 0) return false;
  const repeat = reminder.repeatType;
  if (repeat === "once") return compareDays(day, start) === 0;
  if (repeat === "daily") return true;
  const weekday = parts(zonedToUtc(day.y, day.m, day.d, 12, 0, reminder.timezone || DEFAULT_TZ), reminder.timezone || DEFAULT_TZ).isoWeekday;
  if (repeat === "weekly") {
    const startWeekday = parts(zonedToUtc(start.y, start.m, start.d, 12, 0, reminder.timezone || DEFAULT_TZ), reminder.timezone || DEFAULT_TZ).isoWeekday;
    return weekday === startWeekday;
  }
  if (repeat === "weekdays") return parseWeekdays(reminder.weekdays).includes(weekday);
  if (repeat === "monthly") {
    if (reminder.monthlyLastDay) return day.d === lastDayOfMonth(day.y, day.m);
    const wanted = Math.min(start.d, lastDayOfMonth(day.y, day.m));
    return day.d === wanted;
  }
  return false;
}

function computeNextRun(reminder, notBefore) {
  const tz = reminder.timezone || DEFAULT_TZ;
  const hm = parseHm(reminder.sendTime);
  const start = parseYmd(reminder.startDate);
  if (!hm || !start || !reminder.id) return null;
  const origin = parts(notBefore, tz);
  let cursor = compareDays(start, origin) > 0 ? start : { y: origin.year, m: origin.month, d: origin.day };
  cursor = addCalendarDays(cursor.y, cursor.m, cursor.d, -1);
  if (compareDays(cursor, start) < 0) cursor = { ...start };
  for (let i = 0; i < 400; i += 1) {
    if (matchesDay(reminder, cursor, start)) {
      const at = zonedToUtc(cursor.y, cursor.m, cursor.d, hm.hour, hm.minute, tz);
      if (at.getTime() >= notBefore.getTime()) {
        return { at, slotKey: slotKey(reminder.id, cursor, hm.hour, hm.minute) };
      }
    }
    cursor = addCalendarDays(cursor.y, cursor.m, cursor.d, 1);
  }
  return null;
}

function initialNotBefore(now) {
  return new Date(now.getTime() - GRACE_MS);
}

function minutesOf(hm) {
  return hm.hour * 60 + hm.minute;
}

function inClockRange(minute, startMin, endMin) {
  if (startMin === endMin) return true;
  if (startMin < endMin) return minute >= startMin && minute < endMin;
  return minute >= startMin || minute < endMin;
}

function isQuiet(now, settings) {
  if (!settings || settings.quietHoursEnabled === false) return false;
  const start = parseHm(settings.quietStart || "22:00");
  const end = parseHm(settings.quietEnd || "07:00");
  if (!start || !end) return false;
  const p = parts(now, settings.timezone || DEFAULT_TZ);
  return inClockRange(p.hour * 60 + p.minute, minutesOf(start), minutesOf(end));
}

function inOperatingWindow(reminder, slotDate) {
  if (!reminder.windowStart || !reminder.windowEnd) return true;
  const start = parseHm(reminder.windowStart);
  const end = parseHm(reminder.windowEnd);
  const send = parseHm(reminder.sendTime);
  if (!start || !end || !send) return true;
  return inClockRange(minutesOf(send), minutesOf(start), minutesOf(end));
}

function evaluateTick({ reminder, now, settings, group, sentThisHour, openLog }) {
  if (!settings?.botEnabled) return { action: "idle", reason: "bot_off" };
  if (!reminder?.enabled) return { action: "idle", reason: "disabled" };
  if (!reminder.nextRunAt) return { action: "idle", reason: "no_slot" };
  const slot = new Date(reminder.nextRunAt);
  const key = (() => {
    const tz = settings.timezone || reminder.timezone || DEFAULT_TZ;
    const p = parts(slot, tz);
    const hm = parseHm(reminder.sendTime);
    if (!hm) return `${reminder.id}|invalid`;
    return slotKey(reminder.id, { y: p.year, m: p.month, d: p.day }, hm.hour, hm.minute);
  })();
  if (openLog && openLog.slotKey === key && (openLog.status === "sending" || openLog.status === "unknown")) {
    return { action: "block", reason: "unknown_previous", slotKey: key };
  }
  if (slot.getTime() > now.getTime()) return { action: "wait", slotKey: key };
  if (!group || !group.allowed || !group.enabled || !group.present || !group.zaloGroupId) {
    return { action: "skip", status: "skipped_group", slotKey: key, error: "Nhóm chưa được phép hoặc không còn trong danh sách." };
  }
  if (now.getTime() - slot.getTime() > GRACE_MS) return { action: "miss", slotKey: key };
  if (isQuiet(slot, settings)) return { action: "skip", status: "skipped_quiet", slotKey: key };
  if (!inOperatingWindow(reminder, slot)) return { action: "skip", status: "skipped_window", slotKey: key };
  if (sentThisHour >= Number(settings.maxSendsPerHour || 0)) return { action: "wait_rate", slotKey: key };
  return { action: "send", slotKey: key };
}

function pickConversation(items, zaloGroupId) {
  const matches = (items || []).filter((item) => item && item.zaloGroupId === zaloGroupId);
  if (matches.length !== 1) {
    return {
      ok: false,
      error: matches.length === 0
        ? "Không thấy đúng mã nhóm trong Zalo. Không gửi theo tên."
        : "Có nhiều hội thoại cùng một mã nhóm. Đã dừng, không gửi.",
    };
  }
  return { ok: true, item: matches[0] };
}

module.exports = {
  GRACE_MS,
  DEFAULT_TZ,
  parts,
  parseHm,
  parseYmd,
  parseWeekdays,
  computeNextRun,
  initialNotBefore,
  isQuiet,
  inOperatingWindow,
  evaluateTick,
  pickConversation,
  slotKey,
  zonedToUtc,
  ymdKey,
};
