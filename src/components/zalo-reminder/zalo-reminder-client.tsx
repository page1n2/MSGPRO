"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, AlertTriangle, BellRing, Bot, CalendarClock, CheckCircle2, Clock3, Copy,
  Download, ExternalLink, Eye, FileSpreadsheet, GitBranch, LoaderCircle, Lock, Pencil,
  Power, RefreshCw, RotateCcw, Save, Send, Settings, Trash2, Unlock, Users, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MsgRoutingPanel } from "./msg-routing-panel";
import { useLanguage } from "@/lib/i18n/language-context";

type Group = {
  id: string; zaloGroupId: string; name: string; kind: string; memberCount: number | null;
  allowed: boolean; enabled: boolean; confirmedGroup: boolean; present: boolean;
};

type Reminder = {
  id: string; name: string; groupId: string; groupName: string; body: string;
  startDate: string; sendTime: string; repeatType: string; weekdays: string;
  monthlyLastDay: boolean; enabled: boolean; nextRunAt: string | null;
  lastLog: { status: string; error: string | null; createdAt: string } | null;
};

type ReportBotSettings = {
  google_sheets_enabled: boolean;
  google_spreadsheet_id: string;
  google_apps_script_url: string;
  google_sync_mode: string;
  default_production_lines: string;
  zalo_manager_group_id: string;
  zalo_admin_user_ids: string;
  shift_summary_times: string;
  mrp_mode: string;
  strict_wo_validation: boolean;
};

type ReportBotStats = {
  total_employees: number;
  total_work_orders: number;
  total_reports: number;
  today_reports: number;
  today_ok: number;
  today_ng: number;
  pending_outbox: number;
  failed_outbox: number;
};

type WorkerReport = {
  id: number;
  report_code: string;
  employee_code: string;
  employee_name: string;
  report_date: string;
  shift: string;
  line_code: string;
  process_name?: string;
  wo_code: string;
  model_code: string;
  qty_ok: number;
  qty_ng: number;
  first_pass_ng?: number;
  ng_rate_percent: number;
  defect_reason: string | null;
  status: string;
  is_locked?: boolean;
  sheets_sync_status: string;
  mrp_sync_status: string;
  mrp_ref_id: string | null;
  created_at: string;
};

type Payload = {
  settings: {
    botEnabled: boolean;
    pausedReason: string | null;
  } | null;
  session: {
    provider: string;
    status: string;
    displayName: string | null;
    lastError: string | null;
  };
  groups: Group[];
  reminders: Reminder[];
  reportBot: {
    online: boolean;
    settings: ReportBotSettings | null;
    stats: ReportBotStats | null;
    reports: WorkerReport[];
  };
};

const REPEAT_LABEL: Record<string, string> = {
  once: "Một lần",
  daily: "Hằng ngày",
  weekdays: "Theo thứ trong tuần",
  weekly: "Hằng tuần",
  monthly: "Hằng tháng",
};

const STATUS_LABEL: Record<string, string> = {
  success: "Đã gửi",
  failed: "Lỗi",
  unknown: "Chưa xác nhận",
  sending: "Đang gửi",
  skipped_missed: "Bỏ lỡ",
  skipped_quiet: "Giờ yên lặng",
  skipped_group: "Nhóm bị khóa",
  disconnected: "Mất kết nối",
  connected: "Đang kết nối",
  SYNCED: "Đã đồng bộ",
  PENDING: "Chờ đồng bộ",
  RETRY: "Đang thử lại",
  FAILED: "Lỗi đồng bộ",
  READY_FOR_PULL: "Sẵn sàng MRP",
  SKIPPED: "Bỏ qua",
};

const DAYS = [
  { id: 1, label: "T2" }, { id: 2, label: "T3" }, { id: 3, label: "T4" },
  { id: 4, label: "T5" }, { id: 5, label: "T6" }, { id: 6, label: "T7" },
  { id: 7, label: "CN" },
];

const emptyReminderForm = {
  name: "",
  groupId: "",
  body: "",
  startDate: "",
  sendTime: "08:00",
  repeatType: "daily",
  weekdays: [1, 2, 3, 4, 5] as number[],
  monthlyLastDay: false,
  enabled: true,
};

const emptyBotSettings: ReportBotSettings = {
  google_sheets_enabled: true,
  google_spreadsheet_id: "",
  google_apps_script_url: "",
  google_sync_mode: "apps_script",
  default_production_lines: "SMT,Lắp ráp,Hàn DIP,Potting,Test – Đóng gói,QC",
  zalo_manager_group_id: "",
  zalo_admin_user_ids: "",
  shift_summary_times: "17:30,06:00",
  mrp_mode: "pull_only",
  strict_wo_validation: false,
};

const fieldClass =
  "mt-1 h-8 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";
const labelClass = "block text-xs font-medium text-slate-700 dark:text-slate-300";
const tableHeadClass =
  "h-9 border-y border-slate-300 bg-slate-100 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";

async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(data.error || data.detail || "Không thể thực hiện thao tác.");
  return data;
}

function when(value: string | null) {
  if (!value) return "Chưa đặt lịch";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function vietnamDate(value = new Date()) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(value);
}

function vietnamDateInput(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(value);
  const bag = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${bag.year}-${bag.month}-${bag.day}`;
}

function renderPreview(body: string) {
  return body.replaceAll("{date}", vietnamDate());
}

function reportReminderBody(person: string, salutation: string, task: string) {
  const cleanTask = task.trim().replace(/[.\s]+$/g, "");
  return [
    "🔔 NHẮC NHỞ GỬI BÁO CÁO",
    "",
    `Người thực hiện: ${person.trim()}`,
    `Nội dung: ${cleanTask} ngày {date}.`,
    "",
    `${salutation.trim()} vui lòng nhắn /mau cho Bot và gửi báo cáo đúng thời hạn nhé!`,
  ].join("\n");
}

function StatusBadge({ status, test }: { status: string; test?: boolean }) {
  const good = status === "success" || status === "connected" || status === "SYNCED" || status === "READY_FOR_PULL";
  const bad = status === "failed" || status === "disconnected" || status === "FAILED";
  const tone = good
    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
    : bad
      ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tone}`}>
      {good ? <CheckCircle2 className="h-3 w-3" /> : bad ? <AlertCircle className="h-3 w-3" /> : <Clock3 className="h-3 w-3" />}
      {STATUS_LABEL[status] || status}{test ? " · Thử" : ""}
    </span>
  );
}

function SectionHeader({
  icon: Icon,
  title,
  meta,
  action,
}: {
  icon: typeof Users;
  title: string;
  meta?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 bg-emerald-800 px-3 py-1.5 text-white dark:bg-emerald-900">
      <div className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        <h2 className="text-xs font-semibold uppercase tracking-wide text-white">{title}</h2>
        {meta && <span className="text-[11px] text-emerald-100">{meta}</span>}
      </div>
      {action}
    </div>
  );
}

type ActiveTab = "routes" | "contacts" | "ops" | "settings" | "reminders";

export function ZaloReminderClient() {
  const { language } = useLanguage();
  const isVi = language === "vi";
  const L = (vi: string, en: string) => (isVi ? vi : en);
  const [tab, setTab] = useState<ActiveTab>("routes");
  const [data, setData] = useState<Payload | null>(null);
  const [botForm, setBotForm] = useState<ReportBotSettings>(emptyBotSettings);
  const [botDirty, setBotDirty] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Employee Reminder state
  const [form, setForm] = useState(emptyReminderForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [managerTemplate, setManagerTemplate] = useState({
    person: "Ngô Hoàng Chương",
    salutation: "Anh Chương",
    task: "Gửi báo cáo sản lượng",
  });

  async function load(syncSettingsForm = false) {
    const res: Payload = await api("/api/zalo-reminder");
    setData(res);
    if (res.reportBot?.settings && (syncSettingsForm || !botDirty)) {
      setBotForm(res.reportBot.settings);
    }
  }

  useEffect(() => {
    load(true).catch((reason) => setError(reason.message));
  }, []);

  useEffect(() => {
    if (!data) return undefined;
    const timer = setInterval(() => load(false).catch(() => {}), 15000);
    return () => clearInterval(timer);
  }, [Boolean(data), botDirty]);

  const allowedGroups = useMemo(
    () => (data?.groups || []).filter((group) => group.allowed && group.enabled && group.present),
    [data],
  );

  async function run(work: () => Promise<void>, refreshForm = false) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      await load(refreshForm);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Đã xảy ra lỗi không mong muốn.");
    } finally {
      setBusy(false);
    }
  }

  function applyTemplate() {
    const body = reportReminderBody(managerTemplate.person, managerTemplate.salutation, managerTemplate.task);
    setForm({
      ...form,
      name: form.name || `Nhắc báo cáo · ${managerTemplate.person.trim()}`,
      body,
      startDate: form.startDate || vietnamDateInput(),
    });
    setPreview(renderPreview(body));
  }

  const stats = data?.reportBot?.stats;
  const sheetUrl = botForm.google_spreadsheet_id
    ? `https://docs.google.com/spreadsheets/d/${botForm.google_spreadsheet_id}/edit`
    : "";

  return (
    <div className="space-y-3 text-sm text-slate-900 dark:text-slate-100">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h1 className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">
              {L("Phân luồng Báo cáo & Zalo Bot · Nhà máy MSG", "Production Routing & Zalo Bot · MSG Factory")}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {L(
              "Cấu hình tuyến báo cáo, đầu mối phụ trách, cảnh báo chất lượng NG, bảo trì thiết bị, Google Sheets & nhắc nhở nhân viên.",
              "Configure report routing, responsible leads, NG quality alerts, equipment maintenance, Google Sheets & employee reminders.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              run(() =>
                api("/api/zalo-reminder/session", { method: "POST" }).then(() =>
                  setNotice("Đã kiểm tra kết nối Zalo Bot Platform."),
                ),
              )
            }
          >
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            {L("Kiểm tra kết nối", "Check connection")}
          </Button>
          <Button
            variant={data?.settings?.botEnabled ? "outline" : "default"}
            size="sm"
            disabled={busy}
            onClick={() =>
              run(() =>
                api("/api/zalo-reminder/settings", {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ botEnabled: !data?.settings?.botEnabled }),
                }).then(() =>
                  setNotice(
                    data?.settings?.botEnabled
                      ? "Đã tạm dừng lịch nhắc tự động."
                      : "Đã bật lại lịch nhắc tự động.",
                  ),
                ),
              )
            }
          >
            <Power className="mr-1.5 h-3.5 w-3.5" />
            {data?.settings?.botEnabled ? L("Tạm dừng nhắc", "Pause reminders") : L("Bật lịch nhắc", "Enable reminders")}
          </Button>
        </div>
      </header>

      {/* Alerts */}
      {(error || notice) && (
        <div
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            error
              ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
          }`}
          role={error ? "alert" : "status"}
        >
          <div className="flex items-center gap-2">
            {error ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            <span>{error || notice}</span>
          </div>
          <button
            type="button"
            className="rounded p-1 hover:bg-black/5"
            aria-label="Đóng thông báo"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Status & KPI Strip */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="grid divide-y divide-slate-200 lg:grid-cols-[1.4fr_repeat(4,minmax(120px,0.5fr))] lg:divide-x lg:divide-y-0 dark:divide-slate-800">
          <div className="flex min-h-[72px] items-center gap-3 p-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                data?.reportBot?.online
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
              }`}
            >
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{data?.session.displayName || "Zalo Bot Platform"}</p>
                <StatusBadge status={data?.reportBot?.online ? "connected" : "disconnected"} />
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Bot Báo Cáo: {data?.reportBot?.online ? "Hoạt động" : "Ngoại tuyến"} · Lệnh SX MRP: {stats?.total_work_orders ?? 0}
              </p>
            </div>
          </div>
          {[
            { label: L("Phiếu hôm nay", "Today's reports"), value: stats?.today_reports ?? 0, sub: `OK ${stats?.today_ok ?? 0} · NG ${stats?.today_ng ?? 0}` },
            { label: L("Nhân viên đã ĐK", "Registered staff"), value: stats?.total_employees ?? 0, sub: L(`Tổng ${stats?.total_reports ?? 0} phiếu`, `${stats?.total_reports ?? 0} total reports`) },
            { label: L("Lịch nhắc đang bật", "Active reminders"), value: (data?.reminders || []).filter((r) => r.enabled).length, sub: L(`${allowedGroups.length} nhóm Zalo`, `${allowedGroups.length} Zalo groups`) },
            { label: L("Lỗi đồng bộ", "Sync errors"), value: stats?.failed_outbox ?? 0, sub: L(`${stats?.pending_outbox ?? 0} đang chờ`, `${stats?.pending_outbox ?? 0} pending`) },
          ].map((item) => (
            <div key={item.label} className="flex min-h-[72px] flex-col justify-center px-4 py-2.5">
              <p className="font-mono text-lg font-semibold tabular-nums">{item.value}</p>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{item.label}</p>
              <p className="text-[10px] text-slate-400">{item.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Main 5-Tab Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
        {(
          [
            { id: "routes", label: L("Phân luồng báo cáo", "Report Routing"), icon: GitBranch },
            { id: "contacts", label: L("Đầu mối & Phân ca", "Leads & Shifts"), icon: Users },
            { id: "ops", label: L("QC, Bảo trì & Nhật ký", "QC, Maintenance & Logs"), icon: AlertTriangle },
            { id: "settings", label: L("Google Sheets & Báo cáo", "Google Sheets & Reports"), icon: Settings },
            { id: "reminders", label: `${L("Nhắc nhở nhân viên", "Employee Reminders")} (${data?.reminders?.length || 0})`, icon: BellRing },
          ] as const
        ).map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? "default" : "outline"}
            className={tab === item.id ? "bg-emerald-800 text-white hover:bg-emerald-900" : ""}
            onClick={() => setTab(item.id)}
          >
            <item.icon className="mr-1.5 h-3.5 w-3.5" />
            {item.label}
          </Button>
        ))}
      </div>

      {/* ================= TABS 1-3: MSG ROUTING & WORKFLOWS ================= */}
      {(tab === "routes" || tab === "contacts" || tab === "ops") && (
        <MsgRoutingPanel mode={tab} onNotify={setNotice} onError={setError} />
      )}

      {/* ================= TAB 4: GOOGLE SHEETS & LIVE REPORTS ================= */}
      {tab === "settings" && (
        <div className="space-y-3">
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <SectionHeader
              icon={Settings}
              title="Cấu hình đồng bộ Google Sheets & MRP"
              meta={botDirty ? "Có thay đổi chưa lưu" : "Đã đồng bộ với VM"}
              action={
                <div className="flex flex-wrap items-center gap-1.5">
                  {sheetUrl && (
                    <a
                      href={sheetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-6 items-center gap-1 rounded bg-white px-2 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50"
                    >
                      <ExternalLink className="h-3 w-3" /> Mở Google Sheet
                    </a>
                  )}
                  <a
                    href="/api/zalo-reminder/report-xlsx"
                    className="inline-flex h-6 items-center gap-1 rounded bg-white px-2 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50"
                  >
                    <FileSpreadsheet className="h-3 w-3" /> Xuất Excel (.xlsx)
                  </a>
                  <a
                    href="/api/zalo-reminder/report-csv"
                    className="inline-flex h-6 items-center gap-1 rounded bg-emerald-700 px-2 text-[11px] font-medium text-white hover:bg-emerald-600"
                  >
                    <Download className="h-3 w-3" /> Xuất CSV
                  </a>
                </div>
              }
            />

            <div className="p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-800 dark:bg-slate-900">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-emerald-700"
                    checked={botForm.google_sheets_enabled}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, google_sheets_enabled: e.target.checked });
                    }}
                  />
                  Bật tự động đồng bộ báo cáo ra Google Sheets
                </label>

                <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium dark:border-slate-800 dark:bg-slate-900">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-emerald-700"
                    checked={botForm.strict_wo_validation}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, strict_wo_validation: e.target.checked });
                    }}
                  />
                  Bắt buộc Mã lệnh (WO) tồn tại trên MRP mới cho gửi
                </label>

                <label className={labelClass}>
                  Google Spreadsheet ID
                  <Input
                    className="mt-1 font-mono text-xs"
                    value={botForm.google_spreadsheet_id}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, google_spreadsheet_id: e.target.value });
                    }}
                  />
                </label>

                <label className={labelClass}>
                  Danh sách Nhóm sản xuất (cách dấu phẩy)
                  <Input
                    className="mt-1"
                    value={botForm.default_production_lines}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, default_production_lines: e.target.value });
                    }}
                  />
                </label>

                <label className={`${labelClass} md:col-span-2`}>
                  Google Apps Script Web App URL
                  <Input
                    className="mt-1 font-mono text-xs"
                    value={botForm.google_apps_script_url}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, google_apps_script_url: e.target.value });
                    }}
                  />
                </label>

                <label className={labelClass}>
                  Nhóm Zalo Quản lý nhận tổng kết (Chat ID)
                  <div className="mt-1 flex gap-2">
                    <Input
                      className="font-mono text-xs"
                      value={botForm.zalo_manager_group_id}
                      onChange={(e) => {
                        setBotDirty(true);
                        setBotForm({ ...botForm, zalo_manager_group_id: e.target.value });
                      }}
                    />
                    {(data?.groups?.length || 0) > 0 && (
                      <select
                        className="h-8 max-w-[180px] rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          setBotDirty(true);
                          setBotForm({ ...botForm, zalo_manager_group_id: e.target.value });
                        }}
                      >
                        <option value="">Chọn nhóm...</option>
                        {(data?.groups || []).map((g) => (
                          <option key={g.id} value={g.zaloGroupId}>{g.name}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </label>

                <label className={labelClass}>
                  Chế độ tích hợp MRP
                  <select
                    className={fieldClass}
                    value={botForm.mrp_mode}
                    onChange={(e) => {
                      setBotDirty(true);
                      setBotForm({ ...botForm, mrp_mode: e.target.value });
                    }}
                  >
                    <option value="pull_only">Pull API (MRP kéo báo cáo & đọc Lệnh SX)</option>
                    <option value="rest_api">Push REST API (Bot tự đẩy sang MRP)</option>
                    <option value="disabled">Tạm tắt đồng bộ MRP</option>
                  </select>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <Button
                  disabled={busy}
                  className="bg-emerald-800 text-white hover:bg-emerald-900"
                  onClick={() =>
                    run(async () => {
                      await api("/api/zalo-reminder/report-settings", {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify(botForm),
                      });
                      setBotDirty(false);
                      setNotice("Đã lưu và đồng bộ cấu hình trực tiếp sang Bot Zalo!");
                    }, true)
                  }
                >
                  {busy ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                  Lưu & Đồng bộ cấu hình
                </Button>

                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("/api/zalo-reminder/report-sheets-init", { method: "POST" });
                      setNotice("Đã làm mới cấu trúc toàn bộ các sheet chuẩn trên Google Sheet.");
                    })
                  }
                >
                  <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                  Làm mới cấu trúc Google Sheet
                </Button>

                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const res = await api("/api/zalo-reminder/report-retry", { method: "POST" });
                      setNotice(`Đã đưa ${res.requeued ?? 0} phiếu lỗi vào hàng đợi đồng bộ lại.`);
                    })
                  }
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Đồng bộ lại phiếu lỗi
                </Button>
              </div>
            </div>
          </section>

          {/* Live Worker Reports Table with Lock/Unlock */}
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <SectionHeader
              icon={FileSpreadsheet}
              title="Báo cáo công nhân gần đây"
              meta={`${data?.reportBot?.reports?.length || 0} phiếu mới nhất`}
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left">
                <thead className={tableHeadClass}>
                  <tr>
                    <th className="px-3">Mã phiếu</th>
                    <th className="px-3">Ngày / Ca</th>
                    <th className="px-3">Nhân viên</th>
                    <th className="px-3">Nhóm / Công đoạn</th>
                    <th className="px-3">Mã lệnh / Model</th>
                    <th className="px-3 text-right">OK</th>
                    <th className="px-3 text-right">NG</th>
                    <th className="px-3">Sheet</th>
                    <th className="px-3 text-right">Khóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.reportBot?.reports || []).map((rep) => (
                    <tr key={rep.id} className="h-11 hover:bg-slate-50 dark:hover:bg-slate-900/70">
                      <td className="px-3 font-mono text-xs font-semibold">{rep.report_code}</td>
                      <td className="px-3 text-xs">{rep.report_date} · {rep.shift}</td>
                      <td className="px-3 text-xs">
                        <p className="font-medium">{rep.employee_name}</p>
                        <p className="text-[10px] text-slate-500">{rep.employee_code}</p>
                      </td>
                      <td className="px-3 text-xs font-medium">
                        {rep.line_code} {rep.process_name && rep.process_name !== rep.line_code ? `(${rep.process_name})` : ""}
                      </td>
                      <td className="px-3 text-xs">
                        <p className="font-mono font-medium">{rep.wo_code}</p>
                        {rep.model_code && <p className="text-[10px] text-slate-500">{rep.model_code}</p>}
                      </td>
                      <td className="px-3 text-right font-mono text-xs font-semibold text-emerald-700">{rep.qty_ok}</td>
                      <td className="px-3 text-right font-mono text-xs font-semibold text-red-600">{rep.qty_ng}</td>
                      <td className="px-3"><StatusBadge status={rep.sheets_sync_status} /></td>
                      <td className="px-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              api(`/api/zalo-reminder/routing/reports/${rep.report_code}/lock`, {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ is_locked: !rep.is_locked }),
                              }).then(() =>
                                setNotice(
                                  rep.is_locked
                                    ? `Đã mở khóa phiếu ${rep.report_code}.`
                                    : `Đã khóa phiếu ${rep.report_code} (sửa sẽ cần Quản lý duyệt).`,
                                ),
                              ),
                            )
                          }
                        >
                          {rep.is_locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5 text-slate-400" />}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {!(data?.reportBot?.reports?.length) && (
                    <tr>
                      <td colSpan={9} className="h-20 px-3 text-center text-xs text-slate-500">
                        Chưa có phiếu báo cáo nào.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 5: EMPLOYEE REMINDERS (KEPT) ================= */}
      {tab === "reminders" && (
        <div className="space-y-3">
          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <SectionHeader
              icon={CalendarClock}
              title={editing ? "Chỉnh sửa lịch nhắc nhân viên" : "Tạo lịch nhắc nhở nhân viên"}
            />
            <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="p-4 lg:border-r lg:border-slate-200 dark:lg:border-slate-800">
                <div className="grid gap-3 md:grid-cols-2">
                  <label className={labelClass}>
                    Tên lịch nhắc
                    <Input
                      className="mt-1"
                      value={form.name}
                      placeholder="VD: Nhắc báo cáo sản lượng cuối ca"
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </label>
                  <label className={labelClass}>
                    Nhóm Zalo nhận nhắc nhở
                    <select
                      className={fieldClass}
                      value={form.groupId}
                      onChange={(e) => setForm({ ...form, groupId: e.target.value })}
                    >
                      <option value="">Chọn nhóm Zalo đã duyệt</option>
                      {allowedGroups.map((group) => (
                        <option key={group.id} value={group.id}>{group.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className={`${labelClass} md:col-span-2`}>
                    Nội dung tin nhắn nhắc nhở
                    <textarea
                      className={`${fieldClass} min-h-32 resize-y py-2 leading-5`}
                      value={form.body}
                      placeholder="Nhập nội dung nhắc nhở nhân viên..."
                      onChange={(e) => setForm({ ...form, body: e.target.value })}
                    />
                  </label>
                  <label className={labelClass}>
                    Ngày bắt đầu
                    <Input type="date" className="mt-1" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                  </label>
                  <label className={labelClass}>
                    Giờ gửi
                    <Input type="time" className="mt-1" value={form.sendTime} onChange={(e) => setForm({ ...form, sendTime: e.target.value })} />
                  </label>
                  <label className={labelClass}>
                    Chu kỳ lặp lại
                    <select className={fieldClass} value={form.repeatType} onChange={(e) => setForm({ ...form, repeatType: e.target.value })}>
                      {Object.entries(REPEAT_LABEL).map(([id, label]) => (
                        <option key={id} value={id}>{label}</option>
                      ))}
                    </select>
                  </label>
                  {form.repeatType === "weekdays" && (
                    <fieldset className="md:col-span-2">
                      <legend className={labelClass}>Chọn các thứ gửi</legend>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {DAYS.map((day) => {
                          const selected = form.weekdays.includes(day.id);
                          return (
                            <label
                              key={day.id}
                              className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs ${
                                selected ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-600"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={selected}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    weekdays: e.target.checked
                                      ? [...form.weekdays, day.id]
                                      : form.weekdays.filter((item) => item !== day.id),
                                  })
                                }
                              />
                              {day.label}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  <Button
                    disabled={busy || !form.name.trim() || !form.groupId || !form.body.trim() || !form.startDate}
                    className="bg-emerald-800 text-white hover:bg-emerald-900"
                    onClick={() =>
                      run(async () => {
                        const path = editing ? `/api/zalo-reminder/reminders/${editing}` : "/api/zalo-reminder/reminders";
                        await api(path, {
                          method: editing ? "PATCH" : "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify(form),
                        });
                        setEditing(null);
                        setForm(emptyReminderForm);
                        setPreview("");
                        setNotice("Đã lưu lịch nhắc nhở nhân viên.");
                      })
                    }
                  >
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                    {editing ? "Lưu thay đổi" : "Tạo lịch nhắc"}
                  </Button>
                  <Button variant="outline" type="button" onClick={() => setPreview(renderPreview(form.body))} disabled={!form.body.trim()}>
                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Xem trước
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy || !editing}
                    onClick={() =>
                      run(() =>
                        api(`/api/zalo-reminder/reminders/${editing}/test`, { method: "POST" }).then(() =>
                          setNotice("Đã gửi tin nhắn nhắc thử."),
                        ),
                      )
                    }
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" /> Gửi thử
                  </Button>
                </div>
              </div>

              <aside className="bg-slate-50 p-4 dark:bg-slate-900/40">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide">Mẫu nhắc nhân viên nhanh</h3>
                  </div>
                  <Button size="sm" onClick={applyTemplate}>Áp dụng</Button>
                </div>
                <div className="mt-3 space-y-2.5">
                  <label className={labelClass}>Tên nhân viên<Input className="mt-1 bg-white" value={managerTemplate.person} onChange={(e) => setManagerTemplate({ ...managerTemplate, person: e.target.value })} /></label>
                  <label className={labelClass}>Cách xưng hô<Input className="mt-1 bg-white" value={managerTemplate.salutation} onChange={(e) => setManagerTemplate({ ...managerTemplate, salutation: e.target.value })} /></label>
                  <label className={labelClass}>Nội dung nhắc<Input className="mt-1 bg-white" value={managerTemplate.task} onChange={(e) => setManagerTemplate({ ...managerTemplate, task: e.target.value })} /></label>
                </div>
                <div className="mt-3 min-h-32 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-700">
                  {preview || renderPreview(form.body) || "Bấm Áp dụng hoặc nhập nội dung để xem trước."}
                </div>
              </aside>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <SectionHeader icon={BellRing} title="Danh sách lịch nhắc nhở nhân viên" meta={`${data?.reminders?.length || 0} lịch`} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left">
                <thead className={tableHeadClass}>
                  <tr>
                    <th className="px-3">Tên lịch</th>
                    <th className="px-3">Nhóm Zalo</th>
                    <th className="px-3">Nội dung</th>
                    <th className="px-3">Lần gửi kế tiếp</th>
                    <th className="px-3">Chu kỳ</th>
                    <th className="px-3">Lần gửi cuối</th>
                    <th className="px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.reminders || []).map((item) => (
                    <tr key={item.id} className="h-12">
                      <td className="px-3"><p className="font-medium">{item.name}</p><p className="text-[11px] text-slate-500">{item.enabled ? "Đang bật" : "Tạm dừng"}</p></td>
                      <td className="px-3 text-xs">{item.groupName}</td>
                      <td className="max-w-xs px-3"><p className="truncate text-xs text-slate-600" title={item.body}>{item.body}</p></td>
                      <td className="px-3 text-xs tabular-nums">{when(item.nextRunAt)}</td>
                      <td className="px-3 text-xs">{REPEAT_LABEL[item.repeatType] || item.repeatType}</td>
                      <td className="px-3">{item.lastLog ? <StatusBadge status={item.lastLog.status} /> : <span className="text-xs text-slate-400">Chưa gửi</span>}</td>
                      <td className="px-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => {
                            setEditing(item.id);
                            setForm({
                              name: item.name, groupId: item.groupId, body: item.body,
                              startDate: item.startDate, sendTime: item.sendTime, repeatType: item.repeatType,
                              weekdays: item.weekdays.split(",").filter(Boolean).map(Number),
                              monthlyLastDay: item.monthlyLastDay, enabled: item.enabled,
                            });
                            setPreview(renderPreview(item.body));
                          }}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => run(() => api(`/api/zalo-reminder/reminders/${item.id}/copy`, { method: "POST" }).then(() => setNotice("Đã nhân bản lịch nhắc.")))}><Copy className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => run(() => api(`/api/zalo-reminder/reminders/${item.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: !item.enabled }) }).then(() => undefined))}><Power className={`h-3.5 w-3.5 ${item.enabled ? "text-emerald-700" : "text-slate-400"}`} /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600" onClick={() => { if (window.confirm(`Xóa lịch nhắc “${item.name}”?`)) run(() => api(`/api/zalo-reminder/reminders/${item.id}`, { method: "DELETE" }).then(() => undefined)); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!(data?.reminders?.length) && (
                    <tr><td colSpan={7} className="h-16 px-3 text-center text-xs text-slate-500">Chưa có lịch nhắc nhở nhân viên nào.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
            <SectionHeader
              icon={Users}
              title="Nhóm Zalo nhận nhắc nhở"
              meta={`${data?.groups?.length || 0} nhóm`}
              action={
                <Button size="sm" variant="secondary" className="h-6 bg-white px-2 text-[11px] text-emerald-900" disabled={busy}
                  onClick={() => run(() => api("/api/zalo-reminder/groups/sync", { method: "POST" }).then(() => setNotice("Đã cập nhật danh sách nhóm Zalo.")))}>
                  <RefreshCw className="mr-1 h-3 w-3" /> Làm mới nhóm
                </Button>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className={tableHeadClass}>
                  <tr>
                    <th className="px-3">Tên nhóm</th>
                    <th className="px-3">Chat ID</th>
                    <th className="px-3 text-center">Cho phép</th>
                    <th className="px-3 text-center">Đang bật</th>
                    <th className="px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(data?.groups || []).map((group) => (
                    <tr key={group.id} className="h-11">
                      <td className="px-3 font-medium">
                        {renamingGroup === group.id ? (
                          <div className="flex items-center gap-1.5">
                            <Input value={groupName} className="h-7 max-w-xs" onChange={(e) => setGroupName(e.target.value)} />
                            <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => run(() => api(`/api/zalo-reminder/groups/${group.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: groupName.trim() }) }).then(() => setRenamingGroup(null)))}><Save className="h-3.5 w-3.5" /></Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setRenamingGroup(null)}><X className="h-3.5 w-3.5" /></Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <span>{group.name}</span>
                            <button type="button" className="p-1 text-slate-400 hover:text-emerald-700" onClick={() => { setRenamingGroup(group.id); setGroupName(group.name); }}><Pencil className="h-3.5 w-3.5" /></button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 font-mono text-xs text-slate-500">{group.zaloGroupId}</td>
                      <td className="px-3 text-center"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={group.allowed} onChange={(e) => run(() => api(`/api/zalo-reminder/groups/${group.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ allowed: e.target.checked, confirmGroup: true }) }).then(() => undefined))} /></td>
                      <td className="px-3 text-center"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={group.enabled} onChange={(e) => run(() => api(`/api/zalo-reminder/groups/${group.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: e.target.checked }) }).then(() => undefined))} /></td>
                      <td className="px-3 text-right">
                        <Button variant="outline" size="sm" disabled={busy || !group.allowed || !group.enabled}
                          onClick={() => run(() => api(`/api/zalo-reminder/groups/${group.id}/test`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: form.body.trim() || reportReminderBody(managerTemplate.person, managerTemplate.salutation, managerTemplate.task) }) }).then(() => setNotice(`Đã gửi tin thử vào ${group.name}.`)))}>
                          <Send className="mr-1 h-3 w-3" /> Gửi thử
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
