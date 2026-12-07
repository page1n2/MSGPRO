import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api/with-auth';
import { logger } from '@/lib/logger';

type ReportLine = {
  productId: string;
  productSku: string;
  productName: string;
  team: string;
  process: string;
  quantity: number;
};

type ReportRow = {
  id: string;
  report_date: Date | string;
  leader: string;
  line_count: number;
  product_count: number;
  total_quantity: bigint | number;
  lines: ReportLine[];
  created_at: Date | string;
};

async function ensureTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS manual_production_reports (
      id TEXT PRIMARY KEY,
      report_date DATE NOT NULL,
      leader VARCHAR(200) NOT NULL,
      line_count INTEGER NOT NULL,
      product_count INTEGER NOT NULL,
      total_quantity BIGINT NOT NULL,
      lines JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS idx_manual_production_reports_date
    ON manual_production_reports (report_date DESC, created_at DESC)
  `);
}

export const GET = withAuth(async (request: NextRequest) => {
  try {
    await ensureTable();
    const date = request.nextUrl.searchParams.get('date');
    const [products, rows] = await Promise.all([prisma.product.findMany({
      where: { status: 'active' },
      orderBy: { sku: 'asc' },
      select: { id: true, sku: true, name: true },
    }), date
      ? await prisma.$queryRawUnsafe<ReportRow[]>(
          `SELECT * FROM manual_production_reports WHERE report_date = $1::date ORDER BY created_at DESC LIMIT 100`,
          date
        )
      : await prisma.$queryRawUnsafe<ReportRow[]>(
          `SELECT * FROM manual_production_reports ORDER BY report_date DESC, created_at DESC LIMIT 100`
        )]);
    return NextResponse.json({
      success: true,
      products,
      reports: rows.map((row) => ({
        id: row.id,
        reportDate: row.report_date,
        leader: row.leader,
        lineCount: row.line_count,
        productCount: row.product_count,
        totalQuantity: Number(row.total_quantity),
        lines: row.lines,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    logger.logError(error, 'Manual production report GET failed');
    return NextResponse.json({ success: false, error: 'Unable to load production reports.' }, { status: 500 });
  }
});

export const POST = withAuth(async (request: NextRequest) => {
  try {
    await ensureTable();
    const body = await request.json() as { id?: string; reportDate?: string; leader?: string; lines?: ReportLine[] };
    const leader = String(body.leader || '').trim();
    const reportDate = String(body.reportDate || '').trim();
    const lines = Array.isArray(body.lines) ? body.lines : [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || !leader || leader.length > 200 || lines.length < 1 || lines.length > 1000) {
      return NextResponse.json({ success: false, error: 'Invalid report header or report lines.' }, { status: 400 });
    }
    const normalized = lines.map((line) => ({
      productId: String(line.productId || '').trim(),
      productSku: String(line.productSku || '').trim(),
      productName: String(line.productName || '').trim(),
      team: String(line.team || '').trim(),
      process: String(line.process || '').trim(),
      quantity: Number(line.quantity),
    }));
    if (normalized.some((line) => !line.productId || !line.productSku || !line.team || !line.process || !Number.isSafeInteger(line.quantity) || line.quantity < 0)) {
      return NextResponse.json({ success: false, error: 'Complete every product, team, process and quantity field.' }, { status: 400 });
    }
    const duplicate = new Set<string>();
    for (const line of normalized) {
      const key = `${line.productId}|${line.team}|${line.process}`.toLowerCase();
      if (duplicate.has(key)) return NextResponse.json({ success: false, error: 'Duplicate process found in the same product and team.' }, { status: 400 });
      duplicate.add(key);
    }
    const id = String(body.id || randomUUID()).slice(0, 80);
    const productCount = new Set(normalized.map((line) => line.productId)).size;
    const totalQuantity = normalized.reduce((sum, line) => sum + line.quantity, 0);
    await prisma.$executeRawUnsafe(
      `INSERT INTO manual_production_reports (id, report_date, leader, line_count, product_count, total_quantity, lines)
       VALUES ($1, $2::date, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      id, reportDate, leader, normalized.length, productCount, totalQuantity, JSON.stringify(normalized)
    );
    return NextResponse.json({ success: true, id, lineCount: normalized.length, productCount, totalQuantity });
  } catch (error) {
    logger.logError(error, 'Manual production report POST failed');
    return NextResponse.json({ success: false, error: 'Unable to save production report.' }, { status: 500 });
  }
});
