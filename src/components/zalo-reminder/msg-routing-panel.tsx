"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Clock3, Edit3, GitBranch, History,
  Play, Plus, Power, RefreshCw, Save, Send, ShieldCheck, Trash2, Users, Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Contact = {
  id: number;
  code: string;
  full_name: string;
  position: string;
  role_scope: string;
  managed_groups: string[];
  data_scope: string[];
  zalo_user_id: string;
  zalo_group_id: string;
  receive_mode: string;
  is_active: boolean;
};

type RoutingRule = {
  id: number;
  rule_name: string;
  report_type: string;
  sender_group: string;
  sender_role_or_code: string;
  product_filter: string;
  process_filter: string;
  primary_recipient_codes: string[];
  cc_recipient_codes: string[];
  alert_recipient_codes: string[];
  access_scope: string;
  send_condition: string;
  send_mode: string;
  delivery_channel: string;
  target_zalo_group_id: string;
  priority: number;
  is_active: boolean;
};

type ShiftItem = {
  id: number;
  shift_date: string;
  shift_name: string;
  group_code: string;
  employee_code: string;
  employee_name: string;
  zalo_user_id: string;
  shift_end_time: string;
  remind_after_minutes: number;
  escalate_after_minutes: number;
  is_off: boolean;
  is_active: boolean;
};

type ConfigItem = { config_key: string; config_value: string; description: string };

type QualityAlert = {
  id: number;
  alert_code: string;
  report_code: string;
  group_code: string;
  product_code: string;
  wo_code: string;
  process_name: string;
  qty_ok: number;
  qty_ng: number;
  ng_rate_pct: number;
  threshold_pct: number;
  note: string;
  status: string;
  qc_verified_by: string | null;
  approved_by: string | null;
  created_at: string | null;
};

type MaintRequest = {
  id: number;
  request_code: string;
  requester_name: string;
  group_code: string;
  machine_code: string;
  description: string;
  impact_tech: boolean;
  impact_quality: boolean;
  impact_line_stop: boolean;
  status: string;
  repaired_by: string | null;
  verified_by: string | null;
  created_at: string | null;
};

type EditHistory = {
  id: number;
  report_code: string;
  edited_by_employee_code: string;
  edited_by_name: string;
  reason: string;
  old_data: Record<string, unknown>;
  new_data: Record<string, unknown>;
  approval_status: string;
  approved_by: string | null;
  created_at: string | null;
};

type NotifLog = {
  id: number;
  event_type: string;
  ref_code: string;
  recipient_code: string;
  recipient_name: string;
  target_chat_id: string;
  delivery_channel: string;
  send_status: string;
  error_message: string;
  created_at: string | null;
};

type EmployeeItem = {
  id: number;
  employee_code: string;
  full_name: string;
  default_line: string;
  position: string;
  role: string;
  managed_groups: string[];
  approval_status: string;
  is_active: boolean;
  zalo_user_id: string;
  created_at: string | null;
};

type SystemLog = {
  id: number;
  action: string;
  actor_code: string;
  actor_name: string;
  entity_type: string;
  entity_code: string;
  details: Record<string, unknown>;
  created_at: string | null;
};

type MaintHistory = {
  id: number;
  request_code: string;
  actor_name: string;
  old_status: string;
  new_status: string;
  root_cause: string;
  corrective_action: string;
  note: string;
  created_at: string | null;
};

type RoutingOverview = {
  contacts: Contact[];
  rules: RoutingRule[];
  shifts: ShiftItem[];
  configs: ConfigItem[];
  quality_alerts: QualityAlert[];
  maintenance_requests: MaintRequest[];
  edit_histories: EditHistory[];
  notification_logs: NotifLog[];
  employees?: EmployeeItem[];
  system_logs?: SystemLog[];
  maintenance_histories?: MaintHistory[];
};

const PERMISSION_ROLES: Record<string, string> = {
  NHAN_VIEN: "Nhân viên (NHAN_VIEN)",
  TO_TRUONG: "Tổ trưởng (TO_TRUONG)",
  BAO_TRI: "Bảo trì (BAO_TRI)",
  QUAN_LY: "Quản lý (QUAN_LY)",
  ADMIN: "Quản trị viên (ADMIN)",
};

const APPROVAL_BADGE: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Chờ phê duyệt", cls: "bg-amber-100 text-amber-800 border-amber-300" },
  APPROVED: { label: "Đã duyệt", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  REJECTED: { label: "Từ chối", cls: "bg-red-100 text-red-800 border-red-300" },
};

const REPORT_TYPES: Record<string, string> = {
  PRODUCTION: "Báo cáo sản xuất",
  QUALITY_ALERT: "Cảnh báo chất lượng (NG)",
  MAINTENANCE: "Yêu cầu bảo trì",
  REPORT_EDIT: "Sửa báo cáo",
  SHIFT_REMINDER: "Nhắc báo cáo / Quá hạn ca",
  DAILY_SUMMARY: "Tổng hợp cuối ngày",
  WEEKLY_SUMMARY: "Tổng hợp cuối tuần",
};

const CONDITIONS: Record<string, string> = {
  ALWAYS: "Luôn gửi",
  ABNORMAL_ONLY: "Chỉ khi có bất thường",
  NG_OVER_THRESHOLD: "NG >= ngưỡng cảnh báo",
  TECH_IMPACT: "Ảnh hưởng kỹ thuật SX",
  QUALITY_IMPACT: "Ảnh hưởng chất lượng",
  LINE_STOP: "Dừng dây chuyền / An toàn / Giao hàng",
  OVERDUE: "Quá hạn báo cáo ca",
};

const SEND_MODES: Record<string, string> = {
  IMMEDIATE: "Gửi ngay",
  ABNORMAL_ONLY: "Chỉ gửi khi bất thường",
  END_OF_SHIFT: "Tổng hợp cuối ca",
  END_OF_DAY: "Tổng hợp cuối ngày",
  END_OF_WEEK: "Tổng hợp cuối tuần",
};

const MAINT_LABEL: Record<string, string> = {
  CHO_TIEP_NHAN: "Chờ tiếp nhận",
  DA_TIEP_NHAN: "Đã tiếp nhận",
  DANG_XU_LY: "Đang xử lý",
  CHO_XAC_NHAN: "Chờ xác nhận bàn giao",
  HOAN_THANH: "Hoàn thành",
};

const fieldClass =
  "mt-1 h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";
const labelClass = "block text-xs font-medium text-slate-700 dark:text-slate-300";
const thClass =
  "h-9 border-y border-slate-300 bg-slate-100 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";

async function routingApi(path: string, init?: RequestInit) {
  const res = await fetch(`/api/zalo-reminder/routing/${path}`, { ...init, cache: "no-store" });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new Error(data.error || data.detail || "Thao tác thất bại.");
  return data;
}

function MultiContactPicker({
  label,
  contacts,
  selected,
  onChange,
}: {
  label: string;
  contacts: Contact[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {contacts.map((c) => {
          const active = selected.includes(c.code);
          return (
            <button
              key={c.code}
              type="button"
              onClick={() =>
                onChange(active ? selected.filter((x) => x !== c.code) : [...selected, c.code])
              }
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              }`}
            >
              {c.full_name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const emptyRule = {
  rule_name: "",
  report_type: "PRODUCTION",
  sender_group: "*",
  sender_role_or_code: "*",
  product_filter: "*",
  process_filter: "*",
  primary_recipient_codes: [] as string[],
  cc_recipient_codes: [] as string[],
  alert_recipient_codes: [] as string[],
  access_scope: "STANDARD",
  send_condition: "ALWAYS",
  send_mode: "IMMEDIATE",
  delivery_channel: "PRIVATE",
  target_zalo_group_id: "",
  priority: 50,
  is_active: true,
};

const emptyContact = {
  code: "",
  full_name: "",
  position: "",
  role_scope: "TEAM_LEAD",
  managed_groups: "",
  data_scope: "GROUP",
  zalo_user_id: "",
  zalo_group_id: "",
  receive_mode: "PRIVATE",
};

const emptyShift = {
  shift_date: "",
  shift_name: "Hành chính",
  group_code: "SMT",
  employee_code: "",
  employee_name: "",
  zalo_user_id: "",
  shift_end_time: "17:30",
  remind_after_minutes: 5,
  escalate_after_minutes: 30,
  is_off: false,
};

export function MsgRoutingPanel({
  mode,
  onNotify,
  onError,
}: {
  mode: "routes" | "contacts" | "ops";
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [data, setData] = useState<RoutingOverview | null>(null);
  const [busy, setBusy] = useState(false);

  // Rule form
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleForm, setRuleForm] = useState(emptyRule);

  // Contact form
  const [editingContactId, setEditingContactId] = useState<number | null>(null);
  const [contactForm, setContactForm] = useState(emptyContact);

  // Shift form
  const [shiftForm, setShiftForm] = useState(emptyShift);

  // Config form map
  const [configMap, setConfigMap] = useState<Record<string, string>>({});

  // Employee inline edits (role & managed_groups keyed by emp.id)
  const [empDrafts, setEmpDrafts] = useState<Record<number, { role: string; managed_groups: string }>>({});

  async function load() {
    const res: RoutingOverview = await routingApi("overview");
    setData(res);
    const map: Record<string, string> = {};
    for (const c of res.configs || []) map[c.config_key] = c.config_value;
    setConfigMap(map);
    const drafts: Record<number, { role: string; managed_groups: string }> = {};
    for (const emp of res.employees || []) {
      drafts[emp.id] = {
        role: emp.role || "NHAN_VIEN",
        managed_groups: (emp.managed_groups || []).join(", "),
      };
    }
    setEmpDrafts(drafts);
  }

  useEffect(() => {
    load().catch((err) => onError(err.message));
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    onError("");
    onNotify("");
    try {
      await work();
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Đã có lỗi xảy ra.");
    } finally {
      setBusy(false);
    }
  }

  const contacts = data?.contacts || [];

  // ================= MODE 1: PHÂN LUỒNG BÁO CÁO =================
  if (mode === "routes") {
    return (
      <div className="space-y-3">
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
            <div className="flex items-center gap-2">
              <GitBranch className="h-3.5 w-3.5" />
              <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
                {editingRuleId ? `Chỉnh sửa tuyến #${editingRuleId}` : "Cấu hình tuyến phân luồng báo cáo"}
              </h2>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="h-6 bg-white px-2 text-[11px] text-emerald-900"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const res = await routingApi("seed", { method: "POST" });
                  onNotify(`Đã kiểm tra/khởi tạo danh mục mẫu MSG (${JSON.stringify(res.seeded)}).`);
                })
              }
            >
              <RefreshCw className="mr-1 h-3 w-3" /> Khởi tạo mẫu MSG
            </Button>
          </div>

          <div className="space-y-3 p-4">
            <div className="grid gap-3 md:grid-cols-3">
              <label className={labelClass}>
                Tên tuyến phân luồng
                <Input
                  className="mt-1 h-8 text-xs"
                  value={ruleForm.rule_name}
                  placeholder="VD: Báo cáo SMT -> Chương, Phong"
                  onChange={(e) => setRuleForm({ ...ruleForm, rule_name: e.target.value })}
                />
              </label>

              <label className={labelClass}>
                Loại báo cáo
                <select
                  className={fieldClass}
                  value={ruleForm.report_type}
                  onChange={(e) => setRuleForm({ ...ruleForm, report_type: e.target.value })}
                >
                  {Object.entries(REPORT_TYPES).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>

              <label className={labelClass}>
                Nhóm gửi (* = tất cả)
                <Input
                  className="mt-1 h-8 text-xs"
                  value={ruleForm.sender_group}
                  placeholder="SMT / Lắp ráp / Hàn DIP / Potting / Test – Đóng gói / QC / *"
                  onChange={(e) => setRuleForm({ ...ruleForm, sender_group: e.target.value })}
                />
              </label>

              <label className={labelClass}>
                Người gửi / Chức vụ (* = tất cả)
                <Input
                  className="mt-1 h-8 text-xs"
                  value={ruleForm.sender_role_or_code}
                  placeholder="* hoặc mã NV"
                  onChange={(e) => setRuleForm({ ...ruleForm, sender_role_or_code: e.target.value })}
                />
              </label>

              <label className={labelClass}>
                Sản phẩm áp dụng (* = tất cả)
                <Input
                  className="mt-1 h-8 text-xs"
                  value={ruleForm.product_filter}
                  placeholder="* hoặc MMO, KED..."
                  onChange={(e) => setRuleForm({ ...ruleForm, product_filter: e.target.value })}
                />
              </label>

              <label className={labelClass}>
                Công đoạn áp dụng (* = tất cả)
                <Input
                  className="mt-1 h-8 text-xs"
                  value={ruleForm.process_filter}
                  placeholder="* hoặc SMT, DIP, Potting..."
                  onChange={(e) => setRuleForm({ ...ruleForm, process_filter: e.target.value })}
                />
              </label>

              <label className={labelClass}>
                Điều kiện gửi
                <select
                  className={fieldClass}
                  value={ruleForm.send_condition}
                  onChange={(e) => setRuleForm({ ...ruleForm, send_condition: e.target.value })}
                >
                  {Object.entries(CONDITIONS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>

              <label className={labelClass}>
                Chế độ & Thời điểm gửi
                <select
                  className={fieldClass}
                  value={ruleForm.send_mode}
                  onChange={(e) => setRuleForm({ ...ruleForm, send_mode: e.target.value })}
                >
                  {Object.entries(SEND_MODES).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>

              <label className={labelClass}>
                Kênh gửi Zalo
                <select
                  className={fieldClass}
                  value={ruleForm.delivery_channel}
                  onChange={(e) => setRuleForm({ ...ruleForm, delivery_channel: e.target.value })}
                >
                  <option value="PRIVATE">Gửi cá nhân Zalo</option>
                  <option value="GROUP">Gửi nhóm Zalo</option>
                  <option value="BOTH">Cả cá nhân & nhóm Zalo</option>
                </select>
              </label>
            </div>

            {ruleForm.delivery_channel !== "PRIVATE" && (
              <label className={labelClass}>
                Chat ID Nhóm Zalo nhận (nếu gửi vào nhóm cụ thể)
                <Input
                  className="mt-1 h-8 font-mono text-xs"
                  value={ruleForm.target_zalo_group_id}
                  placeholder="Nhập Chat ID nhóm Zalo"
                  onChange={(e) => setRuleForm({ ...ruleForm, target_zalo_group_id: e.target.value })}
                />
              </label>
            )}

            <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
              <MultiContactPicker
                label="Người nhận chính (chọn nhiều)"
                contacts={contacts}
                selected={ruleForm.primary_recipient_codes}
                onChange={(v) => setRuleForm({ ...ruleForm, primary_recipient_codes: v })}
              />
              <MultiContactPicker
                label="Người nhận phối hợp (CC)"
                contacts={contacts}
                selected={ruleForm.cc_recipient_codes}
                onChange={(v) => setRuleForm({ ...ruleForm, cc_recipient_codes: v })}
              />
              <MultiContactPicker
                label="Người nhận cảnh báo"
                contacts={contacts}
                selected={ruleForm.alert_recipient_codes}
                onChange={(v) => setRuleForm({ ...ruleForm, alert_recipient_codes: v })}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="bg-emerald-800 text-white hover:bg-emerald-900"
                disabled={busy || !ruleForm.rule_name.trim()}
                onClick={() =>
                  run(async () => {
                    const path = editingRuleId ? `rules/${editingRuleId}` : "rules";
                    await routingApi(path, {
                      method: editingRuleId ? "PATCH" : "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify(ruleForm),
                    });
                    setEditingRuleId(null);
                    setRuleForm(emptyRule);
                    onNotify("Đã lưu tuyến phân luồng báo cáo.");
                  })
                }
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {editingRuleId ? "Cập nhật tuyến" : "Thêm tuyến phân luồng"}
              </Button>
              {editingRuleId && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingRuleId(null);
                    setRuleForm(emptyRule);
                  }}
                >
                  Hủy sửa
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* Rules Table */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between bg-emerald-800 px-3 py-2 text-white">
            <span className="text-xs font-semibold uppercase tracking-wide text-white">
              Danh sách tuyến phân luồng ({data?.rules?.length || 0})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left">
              <thead>
                <tr>
                  <th className={thClass}>Tuyến & Loại</th>
                  <th className={thClass}>Phạm vi (Nhóm / SP / CĐ)</th>
                  <th className={thClass}>Người nhận chính</th>
                  <th className={thClass}>Phối hợp / Cảnh báo</th>
                  <th className={thClass}>Điều kiện & Chế độ</th>
                  <th className={`${thClass} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data?.rules || []).map((r) => (
                  <tr key={r.id} className={`h-12 ${!r.is_active ? "opacity-50" : ""}`}>
                    <td className="px-3 py-2 text-xs">
                      <p className="font-semibold">{r.rule_name}</p>
                      <p className="text-[11px] text-emerald-700">{REPORT_TYPES[r.report_type] || r.report_type}</p>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      Nhóm: <b>{r.sender_group}</b> · SP: {r.product_filter} · CĐ: {r.process_filter}
                    </td>
                    <td className="px-3 py-2 text-xs font-medium">{(r.primary_recipient_codes || []).join(", ") || "—"}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      CC: {(r.cc_recipient_codes || []).join(", ") || "—"}
                      {r.alert_recipient_codes?.length ? ` · CB: ${r.alert_recipient_codes.join(", ")}` : ""}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <p>{CONDITIONS[r.send_condition] || r.send_condition}</p>
                      <p className="text-[10px] text-slate-500">
                        {SEND_MODES[r.send_mode] || r.send_mode} · {r.delivery_channel}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const res = await routingApi(`rules/${r.id}/test`, {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ send_real: true }),
                              });
                              const names = (res.matched_recipients || [])
                                .map((x: { recipient_name: string; target_chat_id: string }) =>
                                  `${x.recipient_name}${x.target_chat_id ? " (có Zalo ID)" : " (chưa gắn Zalo ID)"}`,
                                )
                                .join(", ");
                              onNotify(`Chạy thử tuyến "${r.rule_name}": [${names || "Chưa có người nhận"}] · Đã xếp gửi ${res.queued_for_delivery} tin.`);
                            })
                          }
                        >
                          <Play className="mr-1 h-3 w-3" /> Thử
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => {
                            setEditingRuleId(r.id);
                            setRuleForm({
                              rule_name: r.rule_name,
                              report_type: r.report_type,
                              sender_group: r.sender_group,
                              sender_role_or_code: r.sender_role_or_code,
                              product_filter: r.product_filter,
                              process_filter: r.process_filter,
                              primary_recipient_codes: r.primary_recipient_codes || [],
                              cc_recipient_codes: r.cc_recipient_codes || [],
                              alert_recipient_codes: r.alert_recipient_codes || [],
                              access_scope: r.access_scope,
                              send_condition: r.send_condition,
                              send_mode: r.send_mode,
                              delivery_channel: r.delivery_channel,
                              target_zalo_group_id: r.target_zalo_group_id || "",
                              priority: r.priority,
                              is_active: r.is_active,
                            });
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() =>
                            run(() =>
                              routingApi(`rules/${r.id}`, {
                                method: "PATCH",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ is_active: !r.is_active }),
                              }).then(() => onNotify("Đã đổi trạng thái tuyến.")),
                            )
                          }
                        >
                          <Power className={`h-3.5 w-3.5 ${r.is_active ? "text-emerald-700" : "text-slate-400"}`} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-red-600"
                          onClick={() => {
                            if (window.confirm(`Xóa tuyến "${r.rule_name}"?`)) {
                              run(() => routingApi(`rules/${r.id}`, { method: "DELETE" }).then(() => onNotify("Đã xóa tuyến.")));
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ================= MODE 2: ĐẦU MỐI, NGƯỠNG NG & LỊCH PHÂN CA =================
  if (mode === "contacts") {
    return (
      <div className="space-y-3">
        {/* Global Notification Thresholds (CAU_HINH_THONG_BAO) */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
            <span className="text-xs font-semibold uppercase tracking-wide text-white">Cấu hình ngưỡng cảnh báo chất lượng, khóa báo cáo & tổng hợp cuối ngày</span>
            <Button
              size="sm"
              variant="secondary"
              className="h-6 bg-white px-2 text-[11px] text-emerald-900"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const res = await routingApi("daily-summary/send", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({}),
                  });
                  onNotify(`Đã tạo tổng hợp cuối ngày theo phạm vi quyền (${res.recipients} đầu mối, ${res.queued} tin đang gửi).`);
                })
              }
            >
              <Send className="mr-1 h-3 w-3" /> Gửi tổng hợp cuối ngày ngay
            </Button>
          </div>
          <div className="grid gap-3 p-4 md:grid-cols-3">
            <label className={labelClass}>
              Ngưỡng cảnh báo chất lượng NG (%)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.ng_alert_threshold_pct ?? "1.0"}
                onChange={(e) => setConfigMap({ ...configMap, ng_alert_threshold_pct: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Giờ gửi tổng hợp cuối ngày (HH:MM)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.daily_summary_time ?? "17:45"}
                onChange={(e) => setConfigMap({ ...configMap, daily_summary_time: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Khóa báo cáo sau (giờ — sửa cần duyệt)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.report_lock_hours ?? "24"}
                onChange={(e) => setConfigMap({ ...configMap, report_lock_hours: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Cửa sổ chống trùng báo cáo (phút)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.duplicate_window_minutes ?? "10"}
                onChange={(e) => setConfigMap({ ...configMap, duplicate_window_minutes: e.target.value })}
              />
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              Giờ kết thúc từng ca (JSON)
              <Input
                className="mt-1 h-8 font-mono text-xs"
                value={configMap.shift_end_times ?? '{"Ca 1":"14:00","Ca 2":"22:00","Ca 3":"06:00","Hành chính":"17:30"}'}
                onChange={(e) => setConfigMap({ ...configMap, shift_end_times: e.target.value })}
              />
            </label>
            <label className={`${labelClass} md:col-span-2`}>
              Danh mục Nhóm hợp lệ (cách dấu phẩy)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.valid_groups ?? "SMT,Lắp ráp,Hàn DIP,Potting,Test – Đóng gói,QC,Bảo trì,Kho,Kỹ thuật,Quản lý"}
                onChange={(e) => setConfigMap({ ...configMap, valid_groups: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Công đoạn tính thành phẩm (không cộng dồn)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.finished_process_name ?? "Test – Đóng gói"}
                onChange={(e) => setConfigMap({ ...configMap, finished_process_name: e.target.value })}
              />
            </label>
            <label className={`${labelClass} md:col-span-3`}>
              Danh mục Chức vụ hợp lệ khi ĐĂNG KÝ (cách dấu phẩy)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.valid_positions ?? "Nhân viên,Công nhân,Kỹ thuật viên,Tổ trưởng,Bảo trì,QC,Quản lý,Quản lý nhà máy"}
                onChange={(e) => setConfigMap({ ...configMap, valid_positions: e.target.value })}
              />
            </label>
            <label className={`${labelClass} md:col-span-3`}>
              Danh mục Công đoạn hợp lệ khi BÁO CÁO (cách dấu phẩy)
              <Input
                className="mt-1 h-8 text-xs"
                value={configMap.valid_processes ?? "SMT,Hàn DIP,Lắp ráp,Potting,Test,Đóng gói,Test – Đóng gói,QC,Sửa lỗi"}
                onChange={(e) => setConfigMap({ ...configMap, valid_processes: e.target.value })}
              />
            </label>
          </div>
          <div className="border-t border-slate-200 px-4 py-2.5">
            <Button
              size="sm"
              className="bg-emerald-800 text-white hover:bg-emerald-900"
              disabled={busy}
              onClick={() =>
                run(() =>
                  routingApi("configs", {
                    method: "PATCH",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify(configMap),
                  }).then(() => onNotify("Đã lưu cấu hình ngưỡng cảnh báo, thời gian ca & danh mục hợp lệ.")),
                )
              }
            >
              <Save className="mr-1.5 h-3.5 w-3.5" /> Lưu cấu hình & Danh mục
            </Button>
          </div>
        </section>

        {/* Employee Registration Approval & Independent Permissions (NHAN_VIEN) */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
                Nhân viên đăng ký qua Zalo & Phân quyền độc lập ({data?.employees?.length || 0})
              </h2>
            </div>
            <span className="text-[11px] text-slate-300">
              Quyền hạn độc lập với chức vụ · Duyệt mới được gửi báo cáo
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left">
              <thead>
                <tr>
                  <th className={thClass}>Mã NV / Họ tên</th>
                  <th className={thClass}>Nhóm / Chức vụ</th>
                  <th className={thClass}>Trạng thái duyệt</th>
                  <th className={thClass}>Quyền hạn (Role)</th>
                  <th className={thClass}>Nhóm quản lý (Tổ trưởng)</th>
                  <th className={`${thClass} text-right`}>Phê duyệt & Lưu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data?.employees || []).map((emp) => {
                  const draft = empDrafts[emp.id] || {
                    role: emp.role || "NHAN_VIEN",
                    managed_groups: (emp.managed_groups || []).join(", "),
                  };
                  const badge = APPROVAL_BADGE[emp.approval_status] || {
                    label: emp.approval_status,
                    cls: "bg-slate-100 text-slate-700 border-slate-300",
                  };
                  return (
                    <tr key={emp.id} className="h-12">
                      <td className="px-3 text-xs">
                        <p className="font-semibold">
                          <span className="font-mono text-emerald-800">{emp.employee_code}</span> · {emp.full_name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">{emp.zalo_user_id}</p>
                      </td>
                      <td className="px-3 text-xs">
                        <p className="font-medium">{emp.default_line || "—"}</p>
                        <p className="text-[11px] text-slate-500">{emp.position || "Nhân viên"}</p>
                      </td>
                      <td className="px-3">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3">
                        <select
                          className="h-7 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                          value={draft.role}
                          onChange={(e) =>
                            setEmpDrafts({
                              ...empDrafts,
                              [emp.id]: { ...draft, role: e.target.value },
                            })
                          }
                        >
                          {Object.entries(PERMISSION_ROLES).map(([k, v]) => (
                            <option key={k} value={k}>{v}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3">
                        <Input
                          className="h-7 text-xs"
                          placeholder="VD: SMT, Hàn DIP"
                          value={draft.managed_groups}
                          onChange={(e) =>
                            setEmpDrafts({
                              ...empDrafts,
                              [emp.id]: { ...draft, managed_groups: e.target.value },
                            })
                          }
                        />
                      </td>
                      <td className="px-3 text-right">
                        <div className="flex justify-end gap-1">
                          {emp.approval_status !== "APPROVED" && (
                            <Button
                              size="sm"
                              className="h-7 bg-emerald-800 px-2 text-[11px] text-white"
                              disabled={busy}
                              onClick={() =>
                                run(() =>
                                  routingApi(`employees/${emp.id}`, {
                                    method: "PATCH",
                                    headers: { "content-type": "application/json" },
                                    body: JSON.stringify({
                                      approval_status: "APPROVED",
                                      role: draft.role,
                                      managed_groups: draft.managed_groups,
                                    }),
                                  }).then(() => onNotify(`Đã phê duyệt nhân viên ${emp.full_name}.`)),
                                )
                              }
                            >
                              Phê duyệt
                            </Button>
                          )}
                          {emp.approval_status === "PENDING" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px] text-red-600"
                              disabled={busy}
                              onClick={() =>
                                run(() =>
                                  routingApi(`employees/${emp.id}`, {
                                    method: "PATCH",
                                    headers: { "content-type": "application/json" },
                                    body: JSON.stringify({ approval_status: "REJECTED" }),
                                  }).then(() => onNotify(`Đã từ chối đăng ký của ${emp.full_name}.`)),
                                )
                              }
                            >
                              Từ chối
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            disabled={busy}
                            onClick={() =>
                              run(() =>
                                routingApi(`employees/${emp.id}`, {
                                  method: "PATCH",
                                  headers: { "content-type": "application/json" },
                                  body: JSON.stringify({
                                    role: draft.role,
                                    managed_groups: draft.managed_groups,
                                  }),
                                }).then(() => onNotify(`Đã lưu phân quyền cho ${emp.full_name}.`)),
                              )
                            }
                          >
                            <Save className="mr-1 h-3 w-3" /> Lưu quyền
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!(data?.employees?.length) && (
                  <tr>
                    <td colSpan={6} className="h-14 text-center text-xs text-slate-500">
                      Chưa có nhân viên nào đăng ký qua Zalo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Contacts Directory (DM_NGUOI_PHU_TRACH) */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 bg-emerald-800 px-3 py-2 text-white">
            <Users className="h-3.5 w-3.5" />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white">Danh mục Đầu mối phụ trách (DM_NGUOI_PHU_TRACH)</h2>
          </div>
          <div className="grid gap-3 border-b border-slate-200 bg-slate-50 p-4 md:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/50">
            <label className={labelClass}>
              Mã đầu mối
              <Input
                className="mt-1 h-8 font-mono text-xs"
                disabled={editingContactId !== null}
                value={contactForm.code}
                placeholder="PHONG / CHUONG / QC..."
                onChange={(e) => setContactForm({ ...contactForm, code: e.target.value.toUpperCase() })}
              />
            </label>
            <label className={labelClass}>
              Họ và tên
              <Input
                className="mt-1 h-8 text-xs"
                value={contactForm.full_name}
                placeholder="Mai Thanh Phong"
                onChange={(e) => setContactForm({ ...contactForm, full_name: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Chức vụ / Vai trò
              <Input
                className="mt-1 h-8 text-xs"
                value={contactForm.position}
                placeholder="Quản lý nhà máy"
                onChange={(e) => setContactForm({ ...contactForm, position: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Zalo User ID (nhắn /id để lấy)
              <Input
                className="mt-1 h-8 font-mono text-xs"
                value={contactForm.zalo_user_id}
                placeholder="Nhập Zalo User ID"
                onChange={(e) => setContactForm({ ...contactForm, zalo_user_id: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Các nhóm phụ trách (cách dấu phẩy)
              <Input
                className="mt-1 h-8 text-xs"
                value={contactForm.managed_groups}
                placeholder="SMT, Lắp ráp"
                onChange={(e) => setContactForm({ ...contactForm, managed_groups: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Phạm vi dữ liệu tổng hợp
              <Input
                className="mt-1 h-8 font-mono text-xs"
                value={contactForm.data_scope}
                placeholder="ALL | MATERIAL_COST | TECH_SMT | QUALITY | MAINTENANCE | GROUP"
                onChange={(e) => setContactForm({ ...contactForm, data_scope: e.target.value })}
              />
            </label>
            <label className={labelClass}>
              Zalo Group ID (nếu nhận qua nhóm)
              <Input
                className="mt-1 h-8 font-mono text-xs"
                value={contactForm.zalo_group_id}
                onChange={(e) => setContactForm({ ...contactForm, zalo_group_id: e.target.value })}
              />
            </label>
            <div className="flex items-end gap-1.5">
              <Button
                size="sm"
                className="h-8 bg-emerald-800 text-white hover:bg-emerald-900"
                disabled={busy || !contactForm.code.trim() || !contactForm.full_name.trim()}
                onClick={() =>
                  run(async () => {
                    const path = editingContactId ? `contacts/${editingContactId}` : "contacts";
                    await routingApi(path, {
                      method: editingContactId ? "PATCH" : "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify(contactForm),
                    });
                    setEditingContactId(null);
                    setContactForm(emptyContact);
                    onNotify("Đã lưu thông tin đầu mối.");
                  })
                }
              >
                <Save className="mr-1 h-3.5 w-3.5" /> {editingContactId ? "Cập nhật" : "Thêm"}
              </Button>
              {editingContactId && (
                <Button size="sm" variant="ghost" className="h-8" onClick={() => { setEditingContactId(null); setContactForm(emptyContact); }}>
                  Hủy
                </Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead>
                <tr>
                  <th className={thClass}>Mã / Họ tên</th>
                  <th className={thClass}>Chức vụ</th>
                  <th className={thClass}>Nhóm phụ trách</th>
                  <th className={thClass}>Phạm vi dữ liệu</th>
                  <th className={thClass}>Zalo User ID</th>
                  <th className={`${thClass} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {contacts.map((c) => (
                  <tr key={c.id} className="h-11">
                    <td className="px-3 text-xs">
                      <span className="font-mono font-semibold text-emerald-800">{c.code}</span> · {c.full_name}
                    </td>
                    <td className="px-3 text-xs text-slate-600">{c.position}</td>
                    <td className="px-3 text-xs">{(c.managed_groups || []).join(", ") || "—"}</td>
                    <td className="px-3 font-mono text-[11px]">{(c.data_scope || []).join(", ")}</td>
                    <td className="px-3 font-mono text-xs">
                      {c.zalo_user_id ? (
                        <span className="text-emerald-700">{c.zalo_user_id}</span>
                      ) : (
                        <span className="text-amber-600">Chưa gắn Zalo ID</span>
                      )}
                    </td>
                    <td className="px-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          setEditingContactId(c.id);
                          setContactForm({
                            code: c.code,
                            full_name: c.full_name,
                            position: c.position,
                            role_scope: c.role_scope,
                            managed_groups: (c.managed_groups || []).join(", "),
                            data_scope: (c.data_scope || []).join(", "),
                            zalo_user_id: c.zalo_user_id || "",
                            zalo_group_id: c.zalo_group_id || "",
                            receive_mode: c.receive_mode,
                          });
                        }}
                      >
                        <Edit3 className="mr-1 h-3 w-3" /> Gắn ID / Sửa
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Shift Roster (LICH_PHAN_CA) */}
        <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 bg-emerald-800 px-3 py-2 text-white">
            <Clock3 className="h-3.5 w-3.5" />
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white">Lịch phân ca & Nhắc báo cáo tự động (LICH_PHAN_CA)</h2>
          </div>
          <div className="grid gap-3 border-b border-slate-200 bg-slate-50 p-4 md:grid-cols-6 dark:border-slate-800 dark:bg-slate-900/50">
            <label className={labelClass}>
              Ca
              <select className={fieldClass} value={shiftForm.shift_name} onChange={(e) => setShiftForm({ ...shiftForm, shift_name: e.target.value })}>
                <option value="Hành chính">Hành chính</option>
                <option value="Ca 1">Ca 1</option>
                <option value="Ca 2">Ca 2</option>
                <option value="Ca 3">Ca 3</option>
              </select>
            </label>
            <label className={labelClass}>
              Nhóm
              <Input className="mt-1 h-8 text-xs" value={shiftForm.group_code} onChange={(e) => setShiftForm({ ...shiftForm, group_code: e.target.value })} />
            </label>
            <label className={labelClass}>
              Người chịu trách nhiệm
              <Input className="mt-1 h-8 text-xs" value={shiftForm.employee_name} onChange={(e) => setShiftForm({ ...shiftForm, employee_name: e.target.value })} />
            </label>
            <label className={labelClass}>
              Zalo ID nhắc
              <Input className="mt-1 h-8 font-mono text-xs" value={shiftForm.zalo_user_id} onChange={(e) => setShiftForm({ ...shiftForm, zalo_user_id: e.target.value })} />
            </label>
            <label className={labelClass}>
              Giờ hết ca
              <Input type="time" className="mt-1 h-8 text-xs" value={shiftForm.shift_end_time} onChange={(e) => setShiftForm({ ...shiftForm, shift_end_time: e.target.value })} />
            </label>
            <div className="flex items-end">
              <Button
                size="sm"
                className="h-8 w-full bg-emerald-800 text-white"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    routingApi("shifts", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify(shiftForm),
                    }).then(() => {
                      setShiftForm(emptyShift);
                      onNotify("Đã thêm lịch phân ca.");
                    }),
                  )
                }
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Thêm ca
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr>
                  <th className={thClass}>Ca / Giờ hết ca</th>
                  <th className={thClass}>Nhóm</th>
                  <th className={thClass}>Người báo cáo</th>
                  <th className={thClass}>Zalo ID</th>
                  <th className={`${thClass} text-center`}>Nghỉ (Không nhắc)</th>
                  <th className={`${thClass} text-right`}>Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data?.shifts || []).map((s) => (
                  <tr key={s.id} className="h-10">
                    <td className="px-3 text-xs font-medium">{s.shift_name} ({s.shift_end_time})</td>
                    <td className="px-3 text-xs">{s.group_code}</td>
                    <td className="px-3 text-xs">{s.employee_name || "—"}</td>
                    <td className="px-3 font-mono text-xs text-slate-500">{s.zalo_user_id || "Chưa gắn"}</td>
                    <td className="px-3 text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-amber-600"
                        checked={s.is_off}
                        onChange={(e) =>
                          run(() =>
                            routingApi(`shifts/${s.id}`, {
                              method: "PATCH",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ is_off: e.target.checked }),
                            }).then(() => onNotify("Đã cập nhật trạng thái nghỉ ca.")),
                          )
                        }
                      />
                    </td>
                    <td className="px-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-red-600"
                        onClick={() => run(() => routingApi(`shifts/${s.id}`, { method: "DELETE" }).then(() => onNotify("Đã xóa phân ca.")))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // ================= MODE 3: CẢNH BÁO QC, BẢO TRÌ, DUYỆT SỬA & NHẬT KÝ =================
  return (
    <div className="space-y-3">
      {/* Quality Alerts (CANH_BAO_CHAT_LUONG) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
          <AlertTriangle className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            Cảnh báo chất lượng NG ({data?.quality_alerts?.length || 0}) — QC xác nhận độc lập, Quản lý duyệt chạy lại
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Mã CB / Báo cáo</th>
                <th className={thClass}>Nhóm / Lệnh / SP</th>
                <th className={thClass}>OK / NG (%)</th>
                <th className={thClass}>Trạng thái</th>
                <th className={thClass}>QC & Duyệt chạy lại</th>
                <th className={`${thClass} text-right`}>Xử lý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.quality_alerts || []).map((a) => (
                <tr key={a.id} className="h-12">
                  <td className="px-3 text-xs">
                    <p className="font-mono font-semibold text-red-700">{a.alert_code}</p>
                    <p className="text-[11px] text-slate-500">{a.report_code}</p>
                  </td>
                  <td className="px-3 text-xs">
                    <b>{a.group_code}</b> · {a.wo_code} ({a.product_code || "-"})
                  </td>
                  <td className="px-3 font-mono text-xs">
                    OK:{a.qty_ok} | <b className="text-red-600">NG:{a.qty_ng} ({a.ng_rate_pct}%)</b>
                  </td>
                  <td className="px-3 text-xs font-semibold">{a.status}</td>
                  <td className="px-3 text-xs text-slate-600">
                    QC: {a.qc_verified_by || "Chờ"} · Duyệt: {a.approved_by || "Chờ"}
                  </td>
                  <td className="px-3 text-right">
                    <div className="flex justify-end gap-1">
                      {a.status === "OPEN" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              routingApi(`quality-alerts/${a.id}/qc-verify`, {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ verified_by: "QC Độc lập" }),
                              }).then(() => onNotify(`QC đã xác nhận cảnh báo ${a.alert_code}.`)),
                            )
                          }
                        >
                          <ShieldCheck className="mr-1 h-3 w-3" /> QC Xác nhận
                        </Button>
                      )}
                      {a.status === "QC_VERIFIED" && (
                        <Button
                          size="sm"
                          className="h-7 bg-emerald-800 px-2 text-[11px] text-white"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              routingApi(`quality-alerts/${a.id}/approve-restart`, {
                                method: "POST",
                                headers: { "content-type": "application/json" },
                                body: JSON.stringify({ approved_by: "Quản lý nhà máy" }),
                              }).then(() => onNotify(`Đã duyệt chạy lại cho ${a.alert_code}.`)),
                            )
                          }
                        >
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Duyệt chạy lại
                        </Button>
                      )}
                      {a.status === "APPROVED_RESTART" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              routingApi(`quality-alerts/${a.id}/close`, { method: "POST" }).then(() =>
                                onNotify(`Đã đóng cảnh báo ${a.alert_code}.`),
                              ),
                            )
                          }
                        >
                          Đóng
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!(data?.quality_alerts?.length) && (
                <tr><td colSpan={6} className="h-14 text-center text-xs text-slate-500">Chưa có cảnh báo chất lượng nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Maintenance Requests (YEU_CAU_BAO_TRI) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
          <Wrench className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            Yêu cầu bảo trì thiết bị ({data?.maintenance_requests?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Mã BT</th>
                <th className={thClass}>Nhóm / Thiết bị</th>
                <th className={thClass}>Mô tả & Ảnh hưởng</th>
                <th className={thClass}>Trạng thái</th>
                <th className={`${thClass} text-right`}>Chuyển trạng thái / Bàn giao</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.maintenance_requests || []).map((m) => (
                <tr key={m.id} className="h-12">
                  <td className="px-3 font-mono text-xs font-semibold">{m.request_code}</td>
                  <td className="px-3 text-xs">
                    <b>{m.group_code}</b> · {m.machine_code}
                    <p className="text-[10px] text-slate-500">Báo bởi: {m.requester_name}</p>
                  </td>
                  <td className="px-3 text-xs">
                    <p>{m.description}</p>
                    <p className="text-[10px] text-amber-700">
                      {[m.impact_tech && "Kỹ thuật", m.impact_quality && "Chất lượng", m.impact_line_stop && "DỪNG LINE"].filter(Boolean).join(" · ") || "Bình thường"}
                    </p>
                  </td>
                  <td className="px-3 text-xs font-semibold">{MAINT_LABEL[m.status] || m.status}</td>
                  <td className="px-3 text-right">
                    <div className="flex justify-end gap-1">
                      {m.status === "CHO_TIEP_NHAN" && (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busy}
                          onClick={() => run(() => routingApi(`maintenance/${m.id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "DA_TIEP_NHAN" }) }).then(() => onNotify("Đã tiếp nhận.")))}>
                          Tiếp nhận
                        </Button>
                      )}
                      {m.status === "DA_TIEP_NHAN" && (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busy}
                          onClick={() => run(() => routingApi(`maintenance/${m.id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "DANG_XU_LY" }) }).then(() => onNotify("Đang xử lý.")))}>
                          Đang xử lý
                        </Button>
                      )}
                      {(m.status === "DANG_XU_LY" || m.status === "DA_TIEP_NHAN") && (
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" disabled={busy}
                          onClick={() => run(() => routingApi(`maintenance/${m.id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "CHO_XAC_NHAN" }) }).then(() => onNotify("Đã chuyển Chờ xác nhận bàn giao.")))}>
                          Sửa xong → Chờ xác nhận
                        </Button>
                      )}
                      {m.status === "CHO_XAC_NHAN" && (
                        <Button size="sm" className="h-7 bg-emerald-800 px-2 text-[11px] text-white" disabled={busy}
                          onClick={() => run(() => routingApi(`maintenance/${m.id}/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ verified_by: "Quản lý / Tổ SX" }) }).then(() => onNotify("Đã xác nhận bàn giao hoàn thành!")))}>
                          Xác nhận bàn giao
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!(data?.maintenance_requests?.length) && (
                <tr><td colSpan={5} className="h-14 text-center text-xs text-slate-500">Chưa có yêu cầu bảo trì nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Report Edit Histories & Locked Approvals (LICH_SU_SUA_BAO_CAO) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
          <Edit3 className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            Lịch sử sửa báo cáo & Phê duyệt sửa báo cáo đã khóa ({data?.edit_histories?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Mã báo cáo</th>
                <th className={thClass}>Người sửa & Lý do</th>
                <th className={thClass}>Trước sửa → Sau sửa</th>
                <th className={thClass}>Trạng thái</th>
                <th className={`${thClass} text-right`}>Duyệt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.edit_histories || []).map((h) => (
                <tr key={h.id} className="h-11">
                  <td className="px-3 font-mono text-xs font-semibold">{h.report_code}</td>
                  <td className="px-3 text-xs">
                    <b>{h.edited_by_name}</b>: {h.reason}
                  </td>
                  <td className="px-3 font-mono text-xs">
                    OK:{String(h.old_data?.qty_ok)}/NG:{String(h.old_data?.qty_ng)} → OK:{String(h.new_data?.qty_ok)}/NG:{String(h.new_data?.qty_ng)}
                  </td>
                  <td className="px-3 text-xs font-semibold">{h.approval_status}</td>
                  <td className="px-3 text-right">
                    {h.approval_status === "PENDING_APPROVAL" ? (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" className="h-7 bg-emerald-800 px-2 text-[11px] text-white" disabled={busy}
                          onClick={() => run(() => routingApi(`edit-histories/${h.id}/approve`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approved_by: "Quản lý" }) }).then(() => onNotify("Đã phê duyệt & cập nhật báo cáo.")))}>
                          Duyệt
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] text-red-600" disabled={busy}
                          onClick={() => run(() => routingApi(`edit-histories/${h.id}/reject`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ approved_by: "Quản lý" }) }).then(() => onNotify("Đã từ chối yêu cầu sửa.")))}>
                          Từ chối
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">{h.approved_by || "Tự áp dụng"}</span>
                    )}
                  </td>
                </tr>
              ))}
              {!(data?.edit_histories?.length) && (
                <tr><td colSpan={5} className="h-14 text-center text-xs text-slate-500">Chưa có lịch sử chỉnh sửa nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Notification Delivery Log (NHAT_KY_THONG_BAO) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 px-3 py-2 text-white">
          <History className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">Nhật ký gửi thông báo phân luồng (NHAT_KY_THONG_BAO)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Sự kiện / Mã</th>
                <th className={thClass}>Người nhận</th>
                <th className={thClass}>Chat ID / Kênh</th>
                <th className={thClass}>Trạng thái</th>
                <th className={thClass}>Ghi chú / Lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.notification_logs || []).map((n) => (
                <tr key={n.id} className="h-10">
                  <td className="px-3 text-xs">
                    <b>{n.event_type}</b> · <span className="font-mono">{n.ref_code}</span>
                  </td>
                  <td className="px-3 text-xs">{n.recipient_name} ({n.recipient_code})</td>
                  <td className="px-3 font-mono text-xs text-slate-500">{n.target_chat_id || "—"} ({n.delivery_channel})</td>
                  <td className="px-3 text-xs font-semibold">{n.send_status}</td>
                  <td className="px-3 text-xs text-amber-700">{n.error_message || "—"}</td>
                </tr>
              ))}
              {!(data?.notification_logs?.length) && (
                <tr><td colSpan={5} className="h-14 text-center text-xs text-slate-500">Chưa có nhật ký gửi thông báo.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Maintenance History (LICH_SU_BAO_TRI) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
          <Wrench className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            Lịch sử xử lý bảo trì (LICH_SU_BAO_TRI · {data?.maintenance_histories?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Mã yêu cầu</th>
                <th className={thClass}>Người thực hiện</th>
                <th className={thClass}>Chuyển trạng thái</th>
                <th className={thClass}>Nguyên nhân / Khắc phục / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.maintenance_histories || []).map((mh) => (
                <tr key={mh.id} className="h-10">
                  <td className="px-3 font-mono text-xs font-semibold">{mh.request_code}</td>
                  <td className="px-3 text-xs">{mh.actor_name}</td>
                  <td className="px-3 text-xs">
                    {MAINT_LABEL[mh.old_status] || mh.old_status || "—"} → <b>{MAINT_LABEL[mh.new_status] || mh.new_status}</b>
                  </td>
                  <td className="px-3 text-xs text-slate-600">
                    {[mh.root_cause && `NN: ${mh.root_cause}`, mh.corrective_action && `KP: ${mh.corrective_action}`, mh.note].filter(Boolean).join(" · ") || "—"}
                  </td>
                </tr>
              ))}
              {!(data?.maintenance_histories?.length) && (
                <tr><td colSpan={4} className="h-14 text-center text-xs text-slate-500">Chưa có lịch sử bảo trì.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* System Audit Log (NHAT_KY_HE_THONG) */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-2 bg-emerald-800 dark:bg-emerald-900 px-3 py-2 text-white">
          <History className="h-3.5 w-3.5" />
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            Nhật ký hệ thống (NHAT_KY_HE_THONG · {data?.system_logs?.length || 0})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr>
                <th className={thClass}>Hành động</th>
                <th className={thClass}>Người thực hiện</th>
                <th className={thClass}>Đối tượng / Mã</th>
                <th className={thClass}>Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.system_logs || []).map((sl) => (
                <tr key={sl.id} className="h-10">
                  <td className="px-3 font-mono text-xs font-semibold">{sl.action}</td>
                  <td className="px-3 text-xs">{sl.actor_name} ({sl.actor_code})</td>
                  <td className="px-3 font-mono text-xs">{sl.entity_type} · {sl.entity_code}</td>
                  <td className="px-3 font-mono text-[11px] text-slate-500">{JSON.stringify(sl.details || {})}</td>
                </tr>
              ))}
              {!(data?.system_logs?.length) && (
                <tr><td colSpan={4} className="h-14 text-center text-xs text-slate-500">Chưa có nhật ký hệ thống.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
