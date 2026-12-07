import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api/with-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const REPORT_BASE = (process.env.MES_REPORT_BASE_URL || "https://product.mig.com.vn").replace(/\/$/, "");
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Source = "today" | "7days" | "30days" | "range";

const paths: Record<Exclude<Source, "range">, string> = {
  today: "/api/summary/today",
  "7days": "/api/summary/last7days",
  "30days": "/api/summary/last30days",
};

function localBounds(source: Source, params: URLSearchParams) {
  const end = source === "range" ? new Date(`${params.get("endDate")}T23:59:59.999Z`) : new Date();
  const start = source === "range" ? new Date(`${params.get("startDate")}T00:00:00.000Z`) : new Date(end);
  if (source === "today") start.setHours(0, 0, 0, 0);
  if (source === "7days") start.setDate(start.getDate() - 6);
  if (source === "30days") start.setDate(start.getDate() - 29);
  return { start, end };
}

async function getLocalRecords(source: Source, params: URLSearchParams) {
  const { start, end } = localBounds(source, params);
  const events = await prisma.mes2ProcessEvent.findMany({
    where: { processedAt: { gte: start, lte: end } },
    orderBy: { processedAt: "asc" },
    take: 50000,
  });
  const grouped = new Map<string, { reported: string; productName: string; stage: string; total: number; totalGood: number; totalNg: number }>();
  for (const event of events) {
    const request = event.requestPayload as Record<string, unknown>;
    const parameters = (request.parameters || {}) as Record<string, unknown>;
    const items = Array.isArray(parameters.items) ? parameters.items as Array<Record<string, unknown>> : [];
    const productName = String(parameters.model || parameters.boardType || parameters.partNumber || items[0]?.partNumber || "UNKNOWN");
    const stage = event.line || event.stationId || event.action;
    const date = event.processedAt.toISOString().slice(0, 10);
    const key = `${date}|${productName}|${stage}`;
    const row = grouped.get(key) || { reported: `${date}T00:00:00.000Z`, productName, stage, total: 0, totalGood: 0, totalNg: 0 };
    row.total++;
    if (event.processStatus === "G") row.totalGood++; else row.totalNg++;
    grouped.set(key, row);
  }
  return [...grouped.values()];
}

export const GET = withAuth(async (request: NextRequest) => {
  const params = request.nextUrl.searchParams;
  const source = (params.get("source") || "today") as Source;
  if (!["today", "7days", "30days", "range"].includes(source)) {
    return NextResponse.json({ success: false, error: "Invalid report source" }, { status: 400 });
  }

  let path: string;
  if (source === "range") {
    const startDate = params.get("startDate") || "";
    const endDate = params.get("endDate") || "";
    if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate) || startDate > endDate) {
      return NextResponse.json({ success: false, error: "Invalid date range" }, { status: 400 });
    }
    path = `/api/summary/range?${new URLSearchParams({ startDate, endDate })}`;
  } else {
    path = paths[source];
  }

  try {
    const response = await fetch(`${REPORT_BASE}${path}`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`MES report returned HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error("MES report returned an invalid payload");

    const records = payload.map((row: Record<string, unknown>) => ({
      reported: String(row.reported || ""),
      productName: String(row.productName || "Unknown product"),
      stage: String(row.stage || "Unknown stage"),
      total: Number(row.total || 0),
      totalGood: Number(row.totalGood || 0),
      totalNg: Number(row.totalNg || 0),
    }));
    return NextResponse.json({ success: true, source, records, generatedAt: new Date().toISOString() });
  } catch (error) {
    try {
      const records = await getLocalRecords(source, params);
      return NextResponse.json({ success: true, source, records, dataSource: "MES2", sourceWarning: error instanceof Error ? error.message : "External report unavailable", generatedAt: new Date().toISOString() });
    } catch (localError) {
      return NextResponse.json({ success: false, error: localError instanceof Error ? localError.message : "Unable to load MES report" }, { status: 502 });
    }
  }
});
