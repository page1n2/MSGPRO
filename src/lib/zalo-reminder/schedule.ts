export const GRACE_MS = 90 * 1000;
const DEFAULT_TZ = "Asia/Ho_Chi_Minh";
const WEEKDAY: Record<string, number> = { Sun: 7, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export type Day = { y: number; m: number; d: number };
export type ReminderInput = {
  id: string;
  startDate: string;
  sendTime: string;
  repeatType: string;
  weekdays?: string | number[] | null;
  monthlyLastDay?: boolean | null;
  timezone?: string | null;
  windowStart?: string | null;
  windowEnd?: string | null;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parts(date: Date, tz?: string | null) {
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
  const bag: Record<string, string> = {};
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
  return { year, month, day, hour, minute: Number(bag.minute), isoWeekday: WEEKDAY[bag.weekday] || 0 };
}

function addCalendarDays(y: number, m: number, d: number, days: number): Day {
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function lastDayOfMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function parseYmd(value: string): Day | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function parseHm(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function compareDays(a: Day, b: Day) {
  if (a.y !== b.y) return a.y - b.y;
  if (a.m !== b.m) return a.m - b.m;
  return a.d - b.d;
}

function parseWeekdays(value?: string | number[] | null) {
  const source = Array.isArray(value) ? value : String(value || "").split(",");
  return [...new Set(source.map((item) => Number(String(item).trim())).filter((n) => n >= 1 && n <= 7))].sort();
}

function zonedToUtc(y: number, m: number, d: number, hour: number, minute: number, tz: string) {
  let utc = Date.UTC(y, m - 1, d, hour, minute, 0);
  for (let i = 0; i < 4; i += 1) {
    const got = parts(new Date(utc), tz);
    const diff = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, 0) - Date.UTC(y, m - 1, d, hour, minute, 0);
    if (diff === 0) return new Date(utc);
    utc -= diff;
  }
  return new Date(utc);
}

function dayKey(day: Day) {
  return `${day.y}-${pad(day.m)}-${pad(day.d)}`;
}

function matchesDay(reminder: ReminderInput, day: Day, start: Day) {
  if (compareDays(day, start) < 0) return false;
  const zone = reminder.timezone || DEFAULT_TZ;
  if (reminder.repeatType === "once") return compareDays(day, start) === 0;
  if (reminder.repeatType === "daily") return true;
  const weekday = parts(zonedToUtc(day.y, day.m, day.d, 12, 0, zone), zone).isoWeekday;
  if (reminder.repeatType === "weekly") {
    return weekday === parts(zonedToUtc(start.y, start.m, start.d, 12, 0, zone), zone).isoWeekday;
  }
  if (reminder.repeatType === "weekdays") return parseWeekdays(reminder.weekdays).includes(weekday);
  if (reminder.repeatType === "monthly") {
    if (reminder.monthlyLastDay) return day.d === lastDayOfMonth(day.y, day.m);
    return day.d === Math.min(start.d, lastDayOfMonth(day.y, day.m));
  }
  return false;
}

export function computeNextRun(reminder: ReminderInput, notBefore: Date) {
  const tz = reminder.timezone || DEFAULT_TZ;
  const hm = parseHm(reminder.sendTime);
  const start = parseYmd(reminder.startDate);
  if (!hm || !start || !reminder.id) return null;
  const origin = parts(notBefore, tz);
  let cursor = compareDays(start, { y: origin.year, m: origin.month, d: origin.day }) > 0
    ? start
    : { y: origin.year, m: origin.month, d: origin.day };
  cursor = addCalendarDays(cursor.y, cursor.m, cursor.d, -1);
  if (compareDays(cursor, start) < 0) cursor = { ...start };
  for (let i = 0; i < 400; i += 1) {
    if (matchesDay(reminder, cursor, start)) {
      const at = zonedToUtc(cursor.y, cursor.m, cursor.d, hm.hour, hm.minute, tz);
      if (at.getTime() >= notBefore.getTime()) {
        return { at, slotKey: `${reminder.id}|${dayKey(cursor)}T${pad(hm.hour)}:${pad(hm.minute)}` };
      }
    }
    cursor = addCalendarDays(cursor.y, cursor.m, cursor.d, 1);
  }
  return null;
}

export function initialNotBefore(now: Date) {
  return new Date(now.getTime() - GRACE_MS);
}

export function nextRunDate(reminder: ReminderInput, now = new Date()) {
  return computeNextRun(reminder, initialNotBefore(now))?.at ?? null;
}
