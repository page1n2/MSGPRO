import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { nextRunDate, type ReminderInput } from "@/lib/zalo-reminder/schedule";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const REPEATS = new Set(["once", "daily", "weekly", "weekdays", "monthly"]);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function admin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "admin") return null;
  return session;
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

async function bot(path: string, init?: RequestInit) {
  const token = process.env.ZALO_BOT_TOKEN;
  const base = process.env.ZALO_BOT_URL || "http://zalo-bot:3010";
  if (!token) return null;
  return fetch(`${base}${path}`, {
    ...init,
    headers: {
      "x-zalo-internal-token": token,
      ...(init?.body ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
  });
}

async function reportBot(path: string, init?: RequestInit) {
  const apiKey = process.env.REPORT_BOT_API_KEY || "";
  const base = (process.env.REPORT_BOT_URL || "http://meritronics_report_api:8000").replace(/\/$/, "");
  try {
    return await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "x-api-key": apiKey,
        ...(init?.body ? { "content-type": "application/json" } : {}),
      },
      cache: "no-store",
    });
  } catch {
    return null;
  }
}

function cleanText(value: unknown, max: number) {
  return String(value || "").replace(/\s+$/g, "").trim().slice(0, max);
}

function reminderInput(row: {
  id: string;
  startDate: string;
  sendTime: string;
  repeatType: string;
  weekdays: string;
  monthlyLastDay: boolean;
  timezone?: string | null;
}): ReminderInput {
  return row;
}

function validateReminder(body: Record<string, unknown>) {
  const name = cleanText(body.name, 120);
  const message = cleanText(body.body, 2000);
  const startDate = cleanText(body.startDate, 10);
  const sendTime = cleanText(body.sendTime, 5);
  const repeatType = cleanText(body.repeatType, 20);
  const groupId = cleanText(body.groupId, 80);
  const weekdays = Array.isArray(body.weekdays)
    ? [...new Set(body.weekdays.map((item) => Number(item)).filter((n) => n >= 1 && n <= 7))].sort().join(",")
    : "";
  if (!name || !message || !groupId) return { error: "Cần tên lịch, nhóm và nội dung." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !TIME.test(sendTime)) return { error: "Ngày hoặc giờ không hợp lệ." };
  if (!REPEATS.has(repeatType)) return { error: "Chu kỳ lặp không hợp lệ." };
  if (repeatType === "weekdays" && !weekdays) return { error: "Hãy chọn ít nhất một ngày trong tuần." };
  return {
    data: {
      name,
      body: message,
      startDate,
      sendTime,
      repeatType,
      groupId,
      weekdays,
      monthlyLastDay: Boolean(body.monthlyLastDay),
      windowStart: null,
      windowEnd: null,
      enabled: body.enabled !== false,
    },
  };
}

async function overview() {
  const [settings, sessionRow, groups, reminders, logs, liveResp, rbHealthResp, rbSettingsResp, rbReportsResp] =
    await Promise.all([
      prisma.zaloBotSettings.findUnique({ where: { id: "default" } }),
      prisma.zaloSession.findUnique({ where: { id: "default" } }),
      prisma.zaloGroup.findMany({ orderBy: { name: "asc" } }),
      prisma.zaloReminder.findMany({ include: { group: true }, orderBy: { createdAt: "desc" } }),
      prisma.zaloSendLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      bot("/session").catch(() => null),
      reportBot("/health"),
      reportBot("/api/v1/mrp/settings"),
      reportBot("/api/v1/mrp/reports?limit=30"),
    ]);

  const live = liveResp?.ok ? await liveResp.json().catch(() => null) : null;
  const rbHealth = rbHealthResp?.ok ? await rbHealthResp.json().catch(() => null) : null;
  const rbSettingsData = rbSettingsResp?.ok ? await rbSettingsResp.json().catch(() => null) : null;
  const rbReportsData = rbReportsResp?.ok ? await rbReportsResp.json().catch(() => null) : null;

  return {
    settings,
    session: {
      provider: live?.provider || "platform",
      status: live?.status || sessionRow?.status || "disconnected",
      displayName: live?.displayName || sessionRow?.displayName || null,
      lastError: live?.lastError || sessionRow?.lastError || null,
      pausedReason: settings?.pausedReason || null,
    },
    groups: groups.map((group) => ({
      id: group.id,
      zaloGroupId: group.zaloGroupId,
      name: group.name,
      kind: group.kind,
      memberCount: group.memberCount,
      allowed: group.allowed,
      enabled: group.enabled,
      confirmedGroup: group.confirmedGroup,
      present: group.present,
    })),
    reminders: reminders.map((item) => ({
      id: item.id,
      name: item.name,
      groupId: item.groupId,
      groupName: item.group.name,
      groupZaloId: item.group.zaloGroupId,
      body: item.body,
      startDate: item.startDate,
      sendTime: item.sendTime,
      repeatType: item.repeatType,
      weekdays: item.weekdays,
      monthlyLastDay: item.monthlyLastDay,
      enabled: item.enabled,
      nextRunAt: item.nextRunAt,
      lastLog: logs.find((log) => log.reminderId === item.id) || null,
    })),
    reportBot: {
      online: Boolean(rbHealth && rbHealth.status === "ok"),
      health: rbHealth,
      settings: rbSettingsData?.settings || null,
      stats: rbSettingsData?.stats || null,
      reports: rbReportsData?.items || [],
    },
  };
}

async function handle(req: NextRequest, parts: string[]) {
  const session = await admin();
  if (!session) return json({ error: "Chỉ quản trị viên được dùng chức năng này." }, 403);
  const [first, second, third] = parts;

  if (!first && req.method === "GET") return json(await overview());

  // --- Generic proxy for MSG Routing & Workflow API (/api/zalo-reminder/routing/...) ---
  if (first === "routing") {
    const subPath = parts.slice(1).join("/");
    const search = req.nextUrl.search || "";
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const bodyText = hasBody ? await req.text() : undefined;
    const resp = await reportBot(`/api/v1/routing/${subPath}${search}`, {
      method: req.method,
      body: bodyText && bodyText.trim() ? bodyText : undefined,
    });
    if (!resp) return json({ error: "Không kết nối được dịch vụ phân luồng Bot." }, 503);
    const data = await resp.json().catch(() => ({}));
    return json(data, resp.status);
  }

  // --- Synced Report Bot Settings & Operations ---
  if (first === "report-settings" && req.method === "PATCH") {
    const body = await req.json();
    const resp = await reportBot("/api/v1/mrp/settings", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    if (!resp) return json({ error: "Không kết nối được dịch vụ Bot Báo Cáo." }, 503);
    const data = await resp.json().catch(() => ({}));
    return json(data, resp.status);
  }
  if (first === "report-sheets-init" && req.method === "POST") {
    const resp = await reportBot("/api/v1/mrp/sheets/init", { method: "POST" });
    if (!resp) return json({ error: "Không kết nối được dịch vụ Bot Báo Cáo." }, 503);
    const data = await resp.json().catch(() => ({}));
    return json(data, resp.status);
  }
  if (first === "report-retry" && req.method === "POST") {
    const resp = await reportBot("/api/v1/mrp/outbox/retry-failed", { method: "POST" });
    if (!resp) return json({ error: "Không kết nối được dịch vụ Bot Báo Cáo." }, 503);
    const data = await resp.json().catch(() => ({}));
    return json(data, resp.status);
  }
  if (first === "report-csv" && req.method === "GET") {
    const resp = await reportBot(`/api/v1/mrp/reports/export.csv${req.nextUrl.search || ""}`);
    if (!resp || !resp.ok) return json({ error: "Không thể xuất CSV từ Bot Báo Cáo." }, resp?.status || 503);
    const csv = await resp.text();
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="bao_cao_san_xuat.csv"',
        "cache-control": "no-store",
      },
    });
  }
  if (first === "report-xlsx" && req.method === "GET") {
    const resp = await reportBot(`/api/v1/mrp/reports/export.xlsx${req.nextUrl.search || ""}`);
    if (!resp || !resp.ok) return json({ error: "Không thể xuất Excel từ Bot Báo Cáo." }, resp?.status || 503);
    const buf = await resp.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": 'attachment; filename="tong_hop_san_xuat.xlsx"',
        "cache-control": "no-store",
      },
    });
  }

  // --- Zalo Connection & Groups (needed for Employee Reminders) ---
  if (first === "session" && !second && req.method === "POST") {
    const response = await bot("/session/connect", { method: "POST" });
    if (!response) return json({ error: "Dịch vụ Zalo chưa chạy." }, 503);
    const body = await response.json().catch(() => ({}));
    return json(body, response.status);
  }
  if (first === "groups" && second === "sync" && req.method === "POST") {
    const response = await bot("/groups/sync", { method: "POST" });
    if (!response) return json({ error: "Dịch vụ Zalo chưa chạy." }, 503);
    const body = await response.json().catch(() => ({}));
    return json(body, response.status);
  }
  if (first === "groups" && second && !third && req.method === "PATCH") {
    const body = await req.json();
    const group = await prisma.zaloGroup.findUnique({ where: { id: second } });
    const requestedName = body.name === undefined ? group?.name : cleanText(body.name, 200);
    if (group && !requestedName) return json({ error: "Tên nhóm không được để trống." }, 400);
    if (!group) return json({ error: "Không thấy nhóm." }, 404);
    let confirmedGroup = group.confirmedGroup;
    if (body.allowed === true && group.kind !== "group" && !group.confirmedGroup) {
      if (body.confirmGroup !== true) {
        return json({ error: "Hãy xác nhận đây là nhóm trước khi cho phép gửi." }, 409);
      }
      confirmedGroup = true;
    }
    const saved = await prisma.zaloGroup.update({
      where: { id: group.id },
      data: {
        name: requestedName!,
        allowed: typeof body.allowed === "boolean" ? body.allowed : group.allowed,
        enabled: typeof body.enabled === "boolean" ? body.enabled : group.enabled,
        confirmedGroup,
      },
    });
    return json({ id: saved.id, name: saved.name, allowed: saved.allowed, enabled: saved.enabled, confirmedGroup: saved.confirmedGroup });
  }
  if (first === "groups" && second && third === "test" && req.method === "POST") {
    const body = await req.json();
    const group = await prisma.zaloGroup.findUnique({ where: { id: second } });
    if (!group?.allowed || !group.enabled) return json({ error: "Nhóm chưa được phép nhận tin." }, 409);
    const message = cleanText(body.body, 2000);
    if (!message) return json({ error: "Nội dung gửi thử đang trống." }, 400);
    const response = await bot("/send-test", { method: "POST", body: JSON.stringify({ zaloGroupId: group.zaloGroupId, body: message }) });
    if (!response) return json({ error: "Dịch vụ Zalo chưa chạy." }, 503);
    return json(await response.json().catch(() => ({})), response.status);
  }

  // --- Employee Reminders CRUD ---
  if (first === "reminders" && !second && req.method === "POST") {
    const parsed = validateReminder(await req.json());
    if ("error" in parsed && parsed.error) return json({ error: parsed.error }, 400);
    const data = parsed.data!;
    const group = await prisma.zaloGroup.findUnique({ where: { id: data.groupId } });
    if (!group?.allowed || !group.enabled || !group.present) return json({ error: "Chỉ được chọn nhóm đã bật và đang còn trong Zalo." }, 409);
    const id = crypto.randomUUID();
    const saved = await prisma.zaloReminder.create({
      data: {
        ...data,
        id,
        createdBy: session.user.id,
        nextRunAt: nextRunDate({ ...data, id }),
      },
    });
    await bot("/recalculate", { method: "POST" });
    return json({ id: saved.id }, 201);
  }
  if (first === "reminders" && second && !third && req.method === "PATCH") {
    const current = await prisma.zaloReminder.findUnique({ where: { id: second } });
    if (!current) return json({ error: "Không thấy lịch nhắc." }, 404);
    const body = await req.json();
    if (Object.keys(body).length === 1 && typeof body.enabled === "boolean") {
      const next = body.enabled ? nextRunDate(reminderInput(current)) : null;
      await prisma.zaloReminder.update({ where: { id: current.id }, data: { enabled: body.enabled, nextRunAt: next } });
      return json({ ok: true });
    }
    const parsed = validateReminder({ ...current, ...body, weekdays: body.weekdays ?? current.weekdays.split(",").filter(Boolean).map(Number) });
    if ("error" in parsed && parsed.error) return json({ error: parsed.error }, 400);
    const data = parsed.data!;
    const group = await prisma.zaloGroup.findUnique({ where: { id: data.groupId } });
    if (!group?.allowed || !group.enabled) return json({ error: "Nhóm chưa được phép nhận tin." }, 409);
    await prisma.zaloReminder.update({
      where: { id: current.id },
      data: { ...data, nextRunAt: data.enabled ? nextRunDate({ ...data, id: current.id }) : null },
    });
    await bot("/recalculate", { method: "POST" });
    return json({ ok: true });
  }
  if (first === "reminders" && second && !third && req.method === "DELETE") {
    await prisma.zaloSendLog.updateMany({ where: { reminderId: second }, data: { reminderId: null } });
    await prisma.zaloReminder.delete({ where: { id: second } });
    return json({ ok: true });
  }
  if (first === "reminders" && second && third === "copy" && req.method === "POST") {
    const current = await prisma.zaloReminder.findUnique({ where: { id: second } });
    if (!current) return json({ error: "Không thấy lịch nhắc." }, 404);
    const id = crypto.randomUUID();
    const saved = await prisma.zaloReminder.create({
      data: {
        id,
        name: `${current.name} (bản sao)`.slice(0, 120),
        groupId: current.groupId,
        body: current.body,
        startDate: current.startDate,
        sendTime: current.sendTime,
        repeatType: current.repeatType,
        weekdays: current.weekdays,
        monthlyLastDay: current.monthlyLastDay,
        windowStart: null,
        windowEnd: null,
        enabled: false,
        createdBy: session.user.id,
        nextRunAt: null,
      },
    });
    return json({ id: saved.id }, 201);
  }
  if (first === "reminders" && second && third === "test" && req.method === "POST") {
    const current = await prisma.zaloReminder.findUnique({ include: { group: true }, where: { id: second } });
    if (!current) return json({ error: "Không thấy lịch nhắc." }, 404);
    const response = await bot("/send-test", {
      method: "POST",
      body: JSON.stringify({ zaloGroupId: current.group.zaloGroupId, body: current.body }),
    });
    if (!response) return json({ error: "Dịch vụ Zalo chưa chạy." }, 503);
    return json(await response.json().catch(() => ({})), response.status);
  }

  // --- Reminder Bot Pause/Enable toggle ---
  if (first === "settings" && req.method === "PATCH") {
    const body = await req.json();
    const data: Record<string, string | number | boolean | null> = {};
    if (typeof body.botEnabled === "boolean") {
      data.botEnabled = body.botEnabled;
      data.pausedReason = body.botEnabled ? null : (body.pausedReason || "Quản trị viên đã tạm dừng lịch nhắc.");
      if (body.botEnabled) data.consecutiveFailures = 0;
    }
    await prisma.zaloBotSettings.update({ where: { id: "default" }, data });
    return json({ ok: true });
  }

  return json({ error: "Không có đường dẫn này." }, 404);
}

export async function GET(req: NextRequest, context: { params: { parts?: string[] } }) {
  return handle(req, context.params.parts || []);
}
export async function POST(req: NextRequest, context: { params: { parts?: string[] } }) {
  return handle(req, context.params.parts || []);
}
export async function PATCH(req: NextRequest, context: { params: { parts?: string[] } }) {
  return handle(req, context.params.parts || []);
}
export async function DELETE(req: NextRequest, context: { params: { parts?: string[] } }) {
  return handle(req, context.params.parts || []);
}
