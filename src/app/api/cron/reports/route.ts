import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { getDueSchedules, markScheduleAsRun } from '@/lib/reports/report-scheduler';
import { generateReportData } from '@/lib/reports/report-generator';
import { renderToPDF } from '@/lib/reports/pdf-renderer';
import { renderToExcel } from '@/lib/reports/excel-renderer';
import { sendReportEmail } from '@/lib/reports/email-sender';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

type Recipient = { email?: string; type?: string };
type SavedFilters = { templateId?: string };

async function executeSchedule(schedule: Awaited<ReturnType<typeof getDueSchedules>>[number]) {
  const filters = (schedule.report.filters || {}) as SavedFilters;
  const templateId = filters.templateId;
  if (!templateId) throw new Error('Scheduled report has no templateId.');
  const recipients = Array.isArray(schedule.recipients)
    ? (schedule.recipients as Recipient[]).map((item) => item.email || '').filter(Boolean)
    : [];
  if (!recipients.length) throw new Error('Scheduled report has no valid recipient.');

  const data = await generateReportData(templateId, (schedule.parameters || {}) as Record<string, unknown>);
  const timestamp = new Date().toISOString().slice(0, 10);
  const safeName = data.template.nameVi.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF ]/g, '').trim() || 'report';
  const format = schedule.outputFormat.toUpperCase();
  const attachments: { filename: string; content: Buffer; contentType: string }[] = [];
  if (format === 'PDF' || format === 'BOTH') attachments.push({ filename: `${safeName}-${timestamp}.pdf`, content: await renderToPDF(data), contentType: 'application/pdf' });
  if (format === 'EXCEL' || format === 'BOTH') attachments.push({ filename: `${safeName}-${timestamp}.xlsx`, content: renderToExcel(data), contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const summary = data.summary.highlights.map((item) => `<strong>${item.label}:</strong> ${item.value}`).join('<br>');
  const result = await sendReportEmail({ to: recipients, reportName: data.template.name, reportNameVi: data.template.nameVi, summary, attachments, mrpUrl: 'https://mrp.meritronics.vn' });
  if (!result.success) throw new Error(result.error || 'Email delivery failed.');

  await prisma.reportHistory.create({ data: { scheduleId: schedule.id, templateId, generatedBy: schedule.createdBy, format, fileSize: attachments.reduce((sum, item) => sum + item.content.length, 0), recipients, status: 'SENT', sentAt: new Date() } });
  await markScheduleAsRun(schedule.id, true);
  return { id: schedule.id, name: schedule.name, status: 'sent', messageId: result.messageId };
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const due = await getDueSchedules();
  const results: Array<Record<string, unknown>> = [];
  for (const schedule of due) {
    try {
      results.push(await executeSchedule(schedule));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const filters = (schedule.report.filters || {}) as SavedFilters;
      await prisma.reportHistory.create({ data: { scheduleId: schedule.id, templateId: filters.templateId || schedule.reportId, generatedBy: schedule.createdBy, format: schedule.outputFormat.toUpperCase(), recipients: schedule.recipients as object[], status: 'FAILED', error: message } }).catch(() => undefined);
      await markScheduleAsRun(schedule.id, false, message);
      logger.error('[ScheduledReports] Delivery failed', { scheduleId: schedule.id, error: message });
      results.push({ id: schedule.id, name: schedule.name, status: 'failed', error: message });
    }
  }
  return NextResponse.json({ success: true, checkedAt: new Date().toISOString(), due: due.length, results });
}

export async function POST(request: NextRequest) { return GET(request); }
