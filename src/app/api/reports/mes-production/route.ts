import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { withAuth } from '@/lib/api/with-auth';
import { prisma } from '@/lib/prisma';
import { checkReadEndpointLimit, checkWriteEndpointLimit } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type JsonMap = Record<string, unknown>;
type ProductionRow = {
  productionTime: string;
  poNumber: string;
  productName: string;
  sku: string;
  bomVersion: string;
  partNumber: string;
  serialQr: string;
  slot: string;
  result: string;
  worker: string;
  line: string;
  station: string;
  eventStatus: string;
  eventMessage: string;
  componentCount: number;
  components: Array<{ partNumber: string; serial: string; lot: string; result: string }>;
};

const exportSchema = z.object({
  format: z.enum(['EXCEL', 'PDF']),
  startAt: z.string().min(16),
  endAt: z.string().min(16),
  poNumber: z.string().optional().default(''),
  bomId: z.string().optional().default(''),
});

function parseLocalDateTime(value: string) {
  const normalized = value.length === 16 ? `${value}:00` : value;
  return new Date(`${normalized}+07:00`);
}

function getParameters(payload: unknown): JsonMap {
  const root = (payload || {}) as JsonMap;
  return ((root.parameters || {}) as JsonMap);
}

function modelForPart(partNumber: string, models: Array<{ code: string; sku: string; name: string }>) {
  return models.find((model) => partNumber.startsWith(model.code));
}

function buildExcel(rows: ProductionRow[], filters: { startAt: string; endAt: string; poNumber: string; bomLabel: string }) {
  const workbook = XLSX.utils.book_new();
  const pass = rows.filter((row) => row.result.toUpperCase() === 'PASS').length;
  const summaryRows: Array<Array<string | number>> = [
    ['MES Production Report', ''],
    ['From', filters.startAt.replace('T', ' ')],
    ['To', filters.endAt.replace('T', ' ')],
    ['PO', filters.poNumber || 'All POs'],
    ['BOM', filters.bomLabel || 'All BOMs'],
    ['Unique units', rows.length],
    ['Pass', pass],
    ['Fail', rows.length - pass],
    ['Yield', rows.length ? pass / rows.length : 0],
  ];
  const summary = XLSX.utils.aoa_to_sheet(summaryRows);
  summary['!cols'] = [{ wch: 18 }, { wch: 48 }];
  summary.B9.z = '0.0%';
  XLSX.utils.book_append_sheet(workbook, summary, 'Summary');

  const headers = ['Production Time', 'PO Number', 'Product', 'SKU', 'BOM Version', 'Part Number', 'Serial QR', 'Slot', 'Result', 'Worker', 'Line', 'Station', 'Event Status', 'Event Message', 'Component Count'];
  const data = rows.map((row) => [row.productionTime, row.poNumber, row.productName, row.sku, row.bomVersion, row.partNumber, row.serialQr, row.slot, row.result, row.worker, row.line, row.station, row.eventStatus, row.eventMessage, row.componentCount]);
  const production = XLSX.utils.aoa_to_sheet([headers, ...data]);
  production['!cols'] = [{ wch: 21 }, { wch: 13 }, { wch: 25 }, { wch: 10 }, { wch: 14 }, { wch: 24 }, { wch: 46 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 20 }, { wch: 14 }, { wch: 30 }, { wch: 16 }];
  production['!autofilter'] = { ref: `A1:O${data.length + 1}` };
  XLSX.utils.book_append_sheet(workbook, production, 'Production Data');

  const componentHeaders = ['Production Time', 'PO Number', 'Product', 'Product Serial QR', 'Slot', 'Component Part', 'Component Serial', 'Component LOT', 'Component Result', 'Worker', 'Station'];
  const componentRows = rows.flatMap((row) => row.components.map((component) => [row.productionTime, row.poNumber, row.productName, row.serialQr, row.slot, component.partNumber, component.serial, component.lot, component.result, row.worker, row.station]));
  const trace = XLSX.utils.aoa_to_sheet([componentHeaders, ...componentRows]);
  trace['!cols'] = [{ wch: 21 }, { wch: 13 }, { wch: 25 }, { wch: 46 }, { wch: 8 }, { wch: 24 }, { wch: 24 }, { wch: 18 }, { wch: 18 }, { wch: 12 }, { wch: 20 }];
  trace['!autofilter'] = { ref: `A1:K${componentRows.length + 1}` };
  XLSX.utils.book_append_sheet(workbook, trace, 'Component Trace');
  return Buffer.from(XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx', cellDates: true }));
}

function buildPdf(rows: ProductionRow[], filters: { startAt: string; endAt: string; poNumber: string; bomLabel: string }) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, bufferPages: true });
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const pass = rows.filter((row) => row.result.toUpperCase() === 'PASS').length;
    doc.font('Helvetica-Bold').fontSize(17).fillColor('#185C37').text('MES Production Report');
    doc.moveDown(0.3).font('Helvetica').fontSize(9).fillColor('#374151');
    doc.text(`Period: ${filters.startAt.replace('T', ' ')} - ${filters.endAt.replace('T', ' ')}   |   PO: ${filters.poNumber || 'All'}   |   BOM: ${filters.bomLabel || 'All'}`);
    doc.text(`Units: ${rows.length}   |   Pass: ${pass}   |   Fail: ${rows.length - pass}   |   Yield: ${rows.length ? ((pass / rows.length) * 100).toFixed(1) : '0.0'}%`);
    doc.moveDown(0.8);
    const columns = [
      { label: 'Time', width: 100, value: (row: ProductionRow) => row.productionTime },
      { label: 'PO', width: 58, value: (row: ProductionRow) => row.poNumber },
      { label: 'Product', width: 108, value: (row: ProductionRow) => row.productName },
      { label: 'Part Number', width: 105, value: (row: ProductionRow) => row.partNumber },
      { label: 'Serial QR', width: 225, value: (row: ProductionRow) => row.serialQr },
      { label: 'Result', width: 45, value: (row: ProductionRow) => row.result },
      { label: 'Worker', width: 50, value: (row: ProductionRow) => row.worker },
    ];
    const drawHeader = () => {
      const y = doc.y;
      let x = 32;
      doc.rect(32, y, 691, 18).fill('#185C37');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7);
      columns.forEach((column) => { doc.text(column.label, x + 3, y + 5, { width: column.width - 6 }); x += column.width; });
      doc.y = y + 20;
    };
    drawHeader();
    rows.forEach((row, index) => {
      if (doc.y > 540) { doc.addPage(); drawHeader(); }
      const y = doc.y;
      let x = 32;
      if (index % 2 === 0) doc.rect(32, y, 691, 16).fill('#F3F4F6');
      doc.fillColor('#111827').font('Helvetica').fontSize(6.5);
      columns.forEach((column) => { doc.text(String(column.value(row) || '-'), x + 3, y + 4, { width: column.width - 6, ellipsis: true, lineBreak: false }); x += column.width; });
      doc.y = y + 16;
    });
    const pageRange = doc.bufferedPageRange();
    for (let i = pageRange.start; i < pageRange.start + pageRange.count; i += 1) {
      doc.switchToPage(i).fontSize(7).fillColor('#6B7280').text(`MSG MRP | MES Production Report | Page ${i + 1}/${pageRange.count}`, 32, 562, { width: 691, align: 'center' });
    }
    doc.end();
  });
}

export const GET = withAuth(async (request: NextRequest) => {
  const limited = await checkReadEndpointLimit(request);
  if (limited) return limited;
  const [salesOrders, boms] = await Promise.all([
    prisma.salesOrder.findMany({ select: { orderNumber: true }, orderBy: { orderNumber: 'asc' }, take: 1000 }),
    prisma.bomHeader.findMany({
      where: { status: 'active' },
      select: { id: true, version: true, product: { select: { sku: true, name: true } } },
      orderBy: [{ product: { name: 'asc' } }, { version: 'desc' }],
      take: 1000,
    }),
  ]);
  return NextResponse.json({
    success: true,
    data: {
      pos: salesOrders.map((order) => order.orderNumber),
      boms: boms.map((bom) => ({ id: bom.id, version: bom.version, sku: bom.product.sku, productName: bom.product.name, label: `${bom.product.sku} - ${bom.product.name} | BOM ${bom.version}` })),
    },
  });
});

export const POST = withAuth(async (request: NextRequest) => {
  const limited = await checkWriteEndpointLimit(request);
  if (limited) return limited;
  const parsed = exportSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Invalid report filters' }, { status: 400 });
  const filters = parsed.data;
  const start = parseLocalDateTime(filters.startAt);
  const end = parseLocalDateTime(filters.endAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) {
    return NextResponse.json({ success: false, error: 'The selected time range is invalid.' }, { status: 400 });
  }
  try {
    const selectedBom = filters.bomId ? await prisma.bomHeader.findUnique({ where: { id: filters.bomId }, include: { product: true } }) : null;
    if (filters.bomId && !selectedBom) return NextResponse.json({ success: false, error: 'BOM not found.' }, { status: 404 });
    const settings = await prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.model.' } }, select: { key: true, value: true } });
    const products = await prisma.product.findMany({ select: { sku: true, name: true } });
    const productMap = new Map(products.map((product) => [product.sku, product.name]));
    const models = settings.flatMap((setting) => {
      try {
        const value = JSON.parse(setting.value) as { modelCode?: string };
        const sku = setting.key.replace('mes2.model.', '');
        return value.modelCode ? [{ code: value.modelCode, sku, name: productMap.get(sku) || sku }] : [];
      } catch { return []; }
    }).sort((a, b) => b.code.length - a.code.length);
    const selectedModel = selectedBom ? models.find((model) => model.sku === selectedBom.product.sku) : undefined;
    if (selectedBom && !selectedModel) return NextResponse.json({ success: false, error: 'The selected BOM has no MES model code configured.' }, { status: 400 });
    const events = await prisma.mes2ProcessEvent.findMany({ where: { processedAt: { gte: start, lte: end } }, orderBy: { processedAt: 'desc' }, take: 50000 });
    const unique = new Map<string, ProductionRow>();
    for (const event of events) {
      const parameters = getParameters(event.requestPayload);
      const items = Array.isArray(parameters.items) ? parameters.items as JsonMap[] : [];
      for (const item of items) {
        const serialQr = String(item.scanResult || item.productSn || '').trim();
        const poNumber = String(item.orderNumber || parameters.orderNumber || '').trim();
        const partNumber = String(item.partNumber || '').trim();
        if (!serialQr || unique.has(serialQr)) continue;
        if (filters.poNumber && poNumber !== filters.poNumber) continue;
        if (selectedModel && !partNumber.startsWith(selectedModel.code)) continue;
        const model = selectedModel || modelForPart(partNumber, models);
        const components = Array.isArray(item.components) ? item.components as JsonMap[] : [];
        unique.set(serialQr, {
          productionTime: String(parameters.timestamp || event.processedAt.toISOString()),
          poNumber,
          productName: model?.name || partNumber || 'Unknown product',
          sku: model?.sku || '',
          bomVersion: selectedBom?.version || '',
          partNumber,
          serialQr,
          slot: String(item.slot || ''),
          result: String(item.processResult || event.processStatus) === 'G' ? 'Pass' : String(item.processResult || event.processStatus),
          worker: String(parameters.worker || parameters.operator || ''),
          line: event.line,
          station: event.stationId,
          eventStatus: event.processStatus,
          eventMessage: event.processMessage,
          componentCount: components.length,
          components: components.map((component) => ({ partNumber: String(component.partNumber || ''), serial: String(component.scanResult || ''), lot: String(component.lotSn || ''), result: String(component.processResult || '') })),
        });
      }
    }
    const rows = [...unique.values()].sort((a, b) => a.productionTime.localeCompare(b.productionTime));
    const bomLabel = selectedBom ? `${selectedBom.product.sku} - ${selectedBom.product.name} | BOM ${selectedBom.version}` : '';
    const reportFilters = { startAt: filters.startAt, endAt: filters.endAt, poNumber: filters.poNumber, bomLabel };
    const file = filters.format === 'PDF' ? await buildPdf(rows, reportFilters) : buildExcel(rows, reportFilters);
    const extension = filters.format === 'PDF' ? 'pdf' : 'xlsx';
    const safePo = filters.poNumber ? `_${filters.poNumber.replace(/[^A-Za-z0-9-]/g, '')}` : '';
    const filename = `MES_Production${safePo}_${filters.startAt.slice(0, 10)}_${filters.endAt.slice(0, 10)}.${extension}`;
    return new NextResponse(new Uint8Array(file), {
      headers: {
        'Content-Type': filters.format === 'PDF' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Report-Records': String(rows.length),
      },
    });
  } catch (error) {
    logger.error('MES production report generation failed', { error: String(error) });
    return NextResponse.json({ success: false, error: 'Unable to generate the MES production report.' }, { status: 500 });
  }
});
