'use client';

import { useState, useEffect } from 'react';
import {
  FileText,
  Package,
  Factory,
  Gauge,
  Wrench,
  Clock,
  TrendingUp,
  CheckCircle,
  Download,
  Calendar,
  Loader2,
  RefreshCw,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Minus,
  AlertTriangle,
  Info,
  Lightbulb,
  BarChart3,
  PieChart,
  LineChart,
  FileSpreadsheet,
  ShoppingCart,
  Star,
  Users,
  Layers,
  ExternalLink,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ReportType,
  ReportPeriod,
  ReportData,
  ReportTemplate,
  ReportCategory,
  PERIOD_OPTIONS,
  CATEGORY_CONFIG,
} from '@/lib/reports/report-engine';
import { SCHEDULED_REPORT_TEMPLATES } from '@/lib/reports/report-templates';
import { clientLogger } from '@/lib/client-logger';

// =============================================================================
// REPORTS DASHBOARD PAGE
// Advanced reporting and analytics interface
// =============================================================================

interface MesReportData {
  generatedAt: string;
  kpis: { totalEvents: number; passEvents: number; failEvents: number; passRate: number; serialCount: number };
  traceabilityStats: {
    workers: Array<{ worker: string; units: number; events: number; stations: string[] }>;
    stages: Array<{ stage: string; units: number; pass: number; fail: number; workers: string[] }>;
    lots: Array<{ lot: string; scans: number; products: number; partNumbers: string[] }>;
    shiftLeaders: Array<{ leader: string; events: number; workers: string[] }>;
  };
}

interface MesExportOptions {
  pos: string[];
  boms: Array<{ id: string; version: string; sku: string; productName: string; label: string }>;
}

interface TemplateGroup {
  category: ReportCategory;
  label: string;
  labelVi: string;
  color: string;
  bgColor: string;
  templates: {
    type: ReportType;
    name: string;
    nameVi: string;
    description: string;
    descriptionVi: string;
    icon: string;
  }[];
}

function MesMiniTable({ icon, title, headers, rows }: { icon: React.ReactNode; title: string; headers: string[]; rows: Array<Array<string | number>> }) {
  return <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700"><div className="flex items-center gap-2 border-b bg-gray-50 px-3 py-2 text-sm font-semibold dark:bg-gray-900">{icon}{title}</div><div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-gray-50/60 text-left text-gray-500 dark:bg-gray-900/60"><tr>{headers.map((header) => <th key={header} className="px-3 py-2 font-medium">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t border-gray-100 dark:border-gray-700">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2">{cell}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="p-5 text-center text-xs text-gray-400">No data is available for this period.</p>}</div></div>;
}

export default function ReportsPage() {
  const [templates, setTemplates] = useState<TemplateGroup[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<ReportPeriod>('THIS_WEEK');
  const [selectedReport, setSelectedReport] = useState<ReportType | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [mesData, setMesData] = useState<MesReportData | null>(null);
  const [mesLoading, setMesLoading] = useState(true);
  const [mesError, setMesError] = useState('');
  const [mesExportOpen, setMesExportOpen] = useState(false);
  const [mesExportFormat, setMesExportFormat] = useState<'PDF' | 'EXCEL'>('EXCEL');
  const [mesExportOptions, setMesExportOptions] = useState<MesExportOptions>({ pos: [], boms: [] });
  const [mesExportOptionsLoading, setMesExportOptionsLoading] = useState(false);
  const [mesExportError, setMesExportError] = useState('');
  const [mesExportPeriodType, setMesExportPeriodType] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('DAILY');
  const [mesExportPeriodValue, setMesExportPeriodValue] = useState('');
  const [mesExportFilters, setMesExportFilters] = useState({ startAt: '', endAt: '', poNumber: '', bomId: '' });

  // Fetch templates on mount
  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    void fetchMesReport(selectedPeriod);
  }, [selectedPeriod]);

  const fetchMesReport = async (period: ReportPeriod) => {
    setMesLoading(true);
    setMesError('');
    try {
      const range = period === 'TODAY' || period === 'YESTERDAY' ? 'day' : period === 'THIS_WEEK' || period === 'LAST_WEEK' ? 'week' : 'month';
      const res = await fetch(`/api/mes2/monitor/dashboard?range=${range}`, { cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Unable to load MES data');
      setMesData(payload);
    } catch (error) {
      setMesError(error instanceof Error ? error.message : 'Unable to load MES data');
    } finally {
      setMesLoading(false);
    }
  };

  const refreshAll = () => {
    void fetchTemplates();
    void fetchMesReport(selectedPeriod);
  };

  const fetchTemplates = async () => {
    try {
      const res = await fetch('/api/v2/reports?view=templates');
      const data = await res.json();
      if (data.success) {
        setTemplates(data.data.templates);
      }
    } catch (error) {
      clientLogger.error('Failed to fetch templates:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateReport = async (type: ReportType) => {
    setGenerating(true);
    setSelectedReport(type);
    try {
      const res = await fetch('/api/v2/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, period: selectedPeriod }),
      });
      const data = await res.json();
      if (data.success) {
        setReportData(data.data);
      }
    } catch (error) {
      clientLogger.error('Failed to generate report:', error);
    } finally {
      setGenerating(false);
    }
  };

  const getIcon = (iconName: string) => {
    const icons: Record<string, React.ReactNode> = {
      factory: <Factory className="w-5 h-5" />,
      gauge: <Gauge className="w-5 h-5" />,
      package: <Package className="w-5 h-5" />,
      'check-circle': <CheckCircle className="w-5 h-5" />,
      wrench: <Wrench className="w-5 h-5" />,
      clock: <Clock className="w-5 h-5" />,
      'trending-up': <TrendingUp className="w-5 h-5" />,
    };
    return icons[iconName] || <FileText className="w-5 h-5" />;
  };

  const getTrendIcon = (trend?: string) => {
    if (trend === 'UP') return <ArrowUp className="w-4 h-4 text-success-500" />;
    if (trend === 'DOWN') return <ArrowDown className="w-4 h-4 text-danger-500" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  const getInsightIcon = (type: string) => {
    switch (type) {
      case 'SUCCESS':
        return <CheckCircle className="w-5 h-5 text-success-500" />;
      case 'WARNING':
        return <AlertTriangle className="w-5 h-5 text-orange-500" />;
      case 'RECOMMENDATION':
        return <Lightbulb className="w-5 h-5 text-primary-500" />;
      default:
        return <Info className="w-5 h-5 text-gray-500" />;
    }
  };

  const getSummaryCardColor = (color: string) => {
    const colors: Record<string, string> = {
      blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600',
      green: 'bg-green-100 dark:bg-green-900/30 text-green-600',
      red: 'bg-red-100 dark:bg-red-900/30 text-red-600',
      orange: 'bg-orange-100 dark:bg-orange-900/30 text-orange-600',
      purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600',
    };
    return colors[color] || colors.blue;
  };

  const [downloading, setDownloading] = useState<string | null>(null);

  const downloadReport = async (templateId: string, format: 'PDF' | 'EXCEL') => {
    const key = `${templateId}-${format}`;
    setDownloading(key);
    try {
      const res = await fetch('/api/reports/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId, format }),
      });
      if (!res.ok) throw new Error('Generation failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const disposition = res.headers.get('Content-Disposition');
      a.download = disposition?.split('filename=')[1]?.replace(/"/g, '') || `report.${format === 'PDF' ? 'pdf' : 'xlsx'}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      clientLogger.error('Download failed:', error);
    } finally {
      setDownloading(null);
    }
  };

  const loadMesExportOptions = async () => {
    if (mesExportOptions.pos.length || mesExportOptions.boms.length) return;
    setMesExportOptionsLoading(true);
    try {
      const res = await fetch('/api/reports/mes-production', { cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok || !payload.success) throw new Error(payload.error || 'Unable to load report filters.');
      setMesExportOptions(payload.data);
    } catch (error) {
      setMesExportError(error instanceof Error ? error.message : 'Unable to load report filters.');
    } finally {
      setMesExportOptionsLoading(false);
    }
  };

  const toLocalInput = (date: Date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };

  const currentPeriodValue = (type: 'DAILY' | 'WEEKLY' | 'MONTHLY') => {
    const now = new Date();
    if (type === 'DAILY') return toLocalInput(now).slice(0, 10);
    if (type === 'MONTHLY') return toLocalInput(now).slice(0, 7);
    const target = new Date(now);
    target.setHours(0, 0, 0, 0);
    target.setDate(target.getDate() + 3 - ((target.getDay() + 6) % 7));
    const weekOne = new Date(target.getFullYear(), 0, 4);
    const week = 1 + Math.round(((target.getTime() - weekOne.getTime()) / 86400000 - 3 + ((weekOne.getDay() + 6) % 7)) / 7);
    return `${target.getFullYear()}-W${String(week).padStart(2, '0')}`;
  };

  const applyMesExportPeriod = (type: 'DAILY' | 'WEEKLY' | 'MONTHLY', value: string) => {
    if (!value) return;
    let start: Date;
    let end: Date;
    if (type === 'DAILY') {
      start = new Date(`${value}T00:00:00`);
      end = new Date(`${value}T23:59:00`);
    } else if (type === 'MONTHLY') {
      const [year, month] = value.split('-').map(Number);
      start = new Date(year, month - 1, 1, 0, 0, 0);
      end = new Date(year, month, 0, 23, 59, 0);
    } else {
      const [yearText, weekText] = value.split('-W');
      const year = Number(yearText);
      const week = Number(weekText);
      const januaryFourth = new Date(year, 0, 4);
      start = new Date(januaryFourth);
      start.setDate(januaryFourth.getDate() - ((januaryFourth.getDay() + 6) % 7) + (week - 1) * 7);
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 0, 0);
    }
    setMesExportPeriodType(type);
    setMesExportPeriodValue(value);
    setMesExportFilters((current) => ({ ...current, startAt: toLocalInput(start), endAt: toLocalInput(end) }));
    setMesExportError('');
  };

  const openMesExport = (format: 'PDF' | 'EXCEL') => {
    const value = currentPeriodValue('DAILY');
    setMesExportFormat(format);
    setMesExportError('');
    applyMesExportPeriod('DAILY', value);
    setMesExportOpen(true);
    void loadMesExportOptions();
  };

  const exportMesProduction = async () => {
    if (!mesExportFilters.startAt || !mesExportFilters.endAt) {
      setMesExportError('Select both the start time and end time.');
      return;
    }
    if (mesExportFilters.startAt > mesExportFilters.endAt) {
      setMesExportError('The start time must be before the end time.');
      return;
    }
    const key = `mes-production-${mesExportFormat}`;
    setDownloading(key);
    setMesExportError('');
    try {
      const res = await fetch('/api/reports/mes-production', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: mesExportFormat, ...mesExportFilters }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || 'Report generation failed.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";]+)"?/i);
      anchor.href = url;
      anchor.download = match?.[1] || `MES_Production.${mesExportFormat === 'PDF' ? 'pdf' : 'xlsx'}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setMesExportOpen(false);
    } catch (error) {
      setMesExportError(error instanceof Error ? error.message : 'Report generation failed.');
    } finally {
      setDownloading(null);
    }
  };

  const exportToPDF = () => {
    // Use server-side PDF generation for inventory report
    downloadReport('inventory-summary', 'PDF');
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <BarChart3 className="w-6 h-6" />
                Reports & Analytics
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                Create and view production, inventory, and maintenance reports
              </p>
            </div>
            <div className="flex items-center gap-3">
              {/* Period Selector */}
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value as ReportPeriod)}
                aria-label="Select report period"
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 border-0 rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary-500"
              >
                {PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                onClick={() => window.location.href = '/reports/scheduled'}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 flex items-center gap-2"
              >
                <Calendar className="w-4 h-4" />
                Schedules
              </button>
              <button
                onClick={refreshAll}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 flex items-center gap-2"
              >
                <RefreshCw className={cn('w-4 h-4', (loading || mesLoading) && 'animate-spin')} />
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* MES2 synchronized report */}
        {!reportData && (
          <section className="mb-8 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm dark:border-blue-900 dark:bg-gray-800">
            <div className="flex flex-col gap-3 bg-gradient-to-r from-slate-950 via-blue-950 to-blue-800 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2"><Factory className="h-5 w-5" /><h2 className="font-semibold">MES Live Report</h2><span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-200">● SYNCHRONIZED</span></div>
                <p className="mt-1 text-xs text-blue-100">Production, process, worker, and LOT data is synchronized directly from MES2.</p>
              </div>
              <button onClick={() => window.location.href = '/mes2/monitor'} className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm hover:bg-white/20">View MES details <ExternalLink className="h-4 w-4" /></button>
            </div>
            <div className="p-5">
              {mesLoading ? <div className="flex items-center justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-blue-600" /></div> : mesError ? <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{mesError}</div> : mesData && <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                  {[
                    { label: 'Total Output', value: mesData.kpis.totalEvents, color: 'text-blue-700 bg-blue-50' },
                    { label: 'PASS', value: mesData.kpis.passEvents, color: 'text-emerald-700 bg-emerald-50' },
                    { label: 'FAIL', value: mesData.kpis.failEvents, color: 'text-red-700 bg-red-50' },
                    { label: 'PASS Rate', value: `${mesData.kpis.passRate}%`, color: 'text-amber-700 bg-amber-50' },
                    { label: 'Workers', value: mesData.traceabilityStats.workers.length, color: 'text-violet-700 bg-violet-50' },
                    { label: 'Material LOT', value: mesData.traceabilityStats.lots.length, color: 'text-cyan-700 bg-cyan-50' },
                  ].map((item) => <div key={item.label} className={`rounded-xl p-4 ${item.color}`}><p className="text-xs font-medium opacity-75">{item.label}</p><p className="mt-1 text-2xl font-bold">{item.value}</p></div>)}
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-3">
                  <MesMiniTable icon={<Factory className="h-4 w-4" />} title="Output by Process" headers={['Process', 'Output', 'PASS', 'FAIL']} rows={mesData.traceabilityStats.stages.slice(0, 6).map((row) => [row.stage, row.units, row.pass, row.fail])} />
                  <MesMiniTable icon={<Users className="h-4 w-4" />} title="Output by Worker" headers={['Workers', 'Output', 'Events']} rows={mesData.traceabilityStats.workers.slice(0, 6).map((row) => [row.worker, row.units, row.events])} />
                  <MesMiniTable icon={<Layers className="h-4 w-4" />} title="Material LOT" headers={['LOT', 'Part', 'Products']} rows={mesData.traceabilityStats.lots.slice(0, 6).map((row) => [row.lot, row.partNumbers.join(', ') || '-', row.products])} />
                </div>
                <p className="mt-4 text-right text-xs text-gray-400">MES updated at {new Date(mesData.generatedAt).toLocaleString('en-US')}</p>
              </>}
            </div>
          </section>
        )}

        {/* Download Reports Section */}
        {!reportData && (
          <div className="mb-8">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 mb-4">
              Download Reports (PDF / Excel)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {SCHEDULED_REPORT_TEMPLATES.map((template) => {
                const isMesProduction = template.id === 'production-status';
                const excelKey = isMesProduction ? 'mes-production-EXCEL' : `${template.id}-EXCEL`;
                const pdfKey = isMesProduction ? 'mes-production-PDF' : `${template.id}-PDF`;
                const iconMap: Record<string, React.ReactNode> = {
                  Package: <Package className="w-4 h-4" />,
                  ShoppingCart: <ShoppingCart className="w-4 h-4" />,
                  Factory: <Factory className="w-4 h-4" />,
                  Star: <Star className="w-4 h-4" />,
                  AlertTriangle: <AlertTriangle className="w-4 h-4" />,
                  CheckCircle: <CheckCircle className="w-4 h-4" />,
                };
                return (
                  <div
                    key={template.id}
                    className="bg-white dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 flex items-center gap-3"
                  >
                    <div className="p-2 bg-blue-100 dark:bg-blue-900/30 rounded-lg text-blue-600">
                      {iconMap[template.icon] || <FileText className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{template.name}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => isMesProduction ? openMesExport('EXCEL') : downloadReport(template.id, 'EXCEL')}
                        disabled={downloading === excelKey}
                        className="px-2.5 py-1.5 text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300 rounded hover:bg-green-200 dark:hover:bg-green-900/50 disabled:opacity-50"
                      >
                        {downloading === excelKey ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <span className="flex items-center gap-1">
                            <FileSpreadsheet className="w-3 h-3" /> Excel
                          </span>
                        )}
                      </button>
                      <button
                        onClick={() => isMesProduction ? openMesExport('PDF') : downloadReport(template.id, 'PDF')}
                        disabled={downloading === pdfKey}
                        className="px-2.5 py-1.5 text-xs bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 rounded hover:bg-red-200 dark:hover:bg-red-900/50 disabled:opacity-50"
                      >
                        {downloading === pdfKey ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <span className="flex items-center gap-1">
                            <FileText className="w-3 h-3" /> PDF
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Report Templates */}
        {!reportData ? (
          <div className="space-y-8">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
              </div>
            ) : (
              templates.map((group) => (
                <div key={group.category}>
                  <h2 className={cn('text-sm font-semibold uppercase tracking-wider mb-4', group.color)}>
                    {group.label}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {group.templates.map((template) => (
                      <button
                        key={template.type}
                        onClick={() => generateReport(template.type)}
                        disabled={generating}
                        className={cn(
                          'bg-white dark:bg-gray-800 rounded-xl p-5 text-left',
                          'border border-gray-200 dark:border-gray-700',
                          'hover:border-primary-500 dark:hover:border-primary-500',
                          'hover:shadow-lg transition-all duration-200',
                          'group'
                        )}
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className={cn('p-2.5 rounded-lg', group.bgColor)}>
                            {getIcon(template.icon)}
                          </div>
                          {generating && selectedReport === template.type ? (
                            <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
                          ) : (
                            <ChevronRight className="w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" />
                          )}
                        </div>
                        <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                          {template.name}
                        </h3>
                        <p className="text-sm text-gray-500 line-clamp-2">
                          {template.description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* Report View */
          <div id="report-content" className="space-y-6">
            {/* Back Button & Title */}
            <div className="flex items-center justify-between">
              <div>
                <button
                  onClick={() => setReportData(null)}
                  className="text-sm text-primary-600 hover:text-primary-700 mb-2 flex items-center gap-1 no-print"
                >
                  <ChevronRight className="w-4 h-4 rotate-180" />
                  Back to reports
                </button>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {reportData.title}
                </h2>
                <p className="text-sm text-gray-500">{reportData.subtitle}</p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  onClick={() => downloadReport('inventory-summary', 'EXCEL')}
                  disabled={!!downloading}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2 disabled:opacity-50"
                >
                  {downloading?.endsWith('EXCEL') ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                  Excel
                </button>
                <button
                  onClick={exportToPDF}
                  disabled={!!downloading}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 flex items-center gap-2 disabled:opacity-50"
                >
                  {downloading?.endsWith('PDF') ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  PDF
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {reportData.summary.map((card) => (
                <div
                  key={card.id}
                  className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-500">{card.title}</span>
                    <div className={cn('p-1.5 rounded-lg', getSummaryCardColor(card.color))}>
                      {getIcon(card.icon)}
                    </div>
                  </div>
                  <div className="flex items-end justify-between">
                    <span className="text-2xl font-bold text-gray-900 dark:text-white">
                      {card.value}
                    </span>
                    {card.change !== undefined && (
                      <div className="flex items-center gap-1 text-sm">
                        {getTrendIcon(card.trend)}
                        <span className={cn(
                          card.trend === 'UP' ? 'text-success-600' :
                          card.trend === 'DOWN' ? 'text-danger-600' : 'text-gray-500'
                        )}>
                          {card.change > 0 ? '+' : ''}{card.change}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {reportData.charts.map((chart) => (
                <div
                  key={chart.id}
                  className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold text-gray-900 dark:text-white">{chart.title}</h3>
                    <div className="flex items-center gap-2">
                      {chart.type === 'BAR' && <BarChart3 className="w-4 h-4 text-gray-400" />}
                      {chart.type === 'PIE' && <PieChart className="w-4 h-4 text-gray-400" />}
                      {chart.type === 'LINE' && <LineChart className="w-4 h-4 text-gray-400" />}
                    </div>
                  </div>

                  {/* Simple Chart Visualization */}
                  {chart.type === 'BAR' && (
                    <div className="space-y-3">
                      {chart?.data?.labels?.map((label, idx) => {
                        const value = chart.data.datasets[0].data[idx];
                        const maxValue = Math.max(...chart.data.datasets[0].data);
                        const percentage = (value / maxValue) * 100;
                        return (
                          <div key={label} className="flex items-center gap-3">
                            <span className="w-12 text-xs text-gray-500 text-right">{label}</span>
                            <div className="flex-1 h-6 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary-500 rounded-full transition-all duration-500"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                            <span className="w-16 text-sm font-medium text-gray-700 dark:text-gray-300">
                              {value.toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {chart.type === 'PIE' && (
                    <div className="flex items-center justify-center">
                      <div className="relative w-48 h-48">
                        {/* Simple pie representation */}
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="text-center">
                            <p className="text-2xl font-bold text-gray-900 dark:text-white">
                              {chart.data.datasets[0].data.reduce((a, b) => a + b, 0).toLocaleString()}
                            </p>
                            <p className="text-xs text-gray-500">Total</p>
                          </div>
                        </div>
                        <svg viewBox="0 0 100 100" className="transform -rotate-90">
                          {chart.data.datasets[0].data.map((value, idx) => {
                            const total = chart.data.datasets[0].data.reduce((a, b) => a + b, 0);
                            const percentage = (value / total) * 100;
                            const colors = ['#30a46c', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];
                            const offset = chart.data.datasets[0].data
                              .slice(0, idx)
                              .reduce((a, b) => a + (b / total) * 100, 0);
                            return (
                              <circle
                                key={idx}
                                cx="50"
                                cy="50"
                                r="40"
                                fill="transparent"
                                stroke={colors[idx % colors.length]}
                                strokeWidth="20"
                                strokeDasharray={`${percentage * 2.51} 251`}
                                strokeDashoffset={-offset * 2.51}
                              />
                            );
                          })}
                        </svg>
                      </div>
                      <div className="ml-6 space-y-2">
                        {chart?.data?.labels?.map((label, idx) => {
                          const colors = ['bg-blue-500', 'bg-green-500', 'bg-yellow-500', 'bg-red-500', 'bg-purple-500'];
                          return (
                            <div key={label} className="flex items-center gap-2">
                              <div className={cn('w-3 h-3 rounded-full', colors[idx % colors.length])} />
                              <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
                              <span className="text-sm font-medium text-gray-900 dark:text-white">
                                {chart.data.datasets[0].data[idx].toLocaleString()}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {chart.type === 'LINE' && (
                    <div className="h-48 flex items-end gap-1">
                      {chart.data.datasets[0].data.map((value, idx) => {
                        const maxValue = Math.max(...chart.data.datasets[0].data);
                        const height = (value / maxValue) * 100;
                        return (
                          <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                            <div
                              className="w-full bg-gradient-to-t from-primary-500 to-primary-400 rounded-t transition-all duration-500"
                              style={{ height: `${height}%` }}
                            />
                            <span className="text-xs text-gray-500">{chart.data.labels[idx]}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Insights */}
            {reportData.insights && reportData.insights.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                  <Lightbulb className="w-5 h-5 text-warning-500" />
                  Analysis & Recommendations
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reportData.insights.map((insight, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'flex items-start gap-3 p-4 rounded-lg',
                        insight.type === 'SUCCESS' && 'bg-success-50 dark:bg-success-900/20',
                        insight.type === 'WARNING' && 'bg-orange-50 dark:bg-orange-900/20',
                        insight.type === 'RECOMMENDATION' && 'bg-primary-50 dark:bg-primary-900/20',
                        insight.type === 'INFO' && 'bg-gray-50 dark:bg-gray-700/50'
                      )}
                    >
                      {getInsightIcon(insight.type)}
                      <div>
                        <p className="font-medium text-gray-900 dark:text-white">{insight.title}</p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{insight.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Metadata */}
            <div className="text-center text-xs text-gray-400">
              Report generated at {new Date(reportData.generatedAt).toLocaleString('en-US')} •
              Processing time: {reportData.metadata.generationTime}ms •
              {reportData.metadata.dataPoints} data points
            </div>
          </div>
        )}
      </div>

      {mesExportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800">
            <div className="flex items-start justify-between border-b border-gray-200 px-6 py-5 dark:border-gray-700">
              <div>
                <div className="flex items-center gap-2">
                  <div className="rounded-lg bg-blue-100 p-2 text-blue-600 dark:bg-blue-900/30">
                    <Factory className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">MES Production Report</h3>
                    <p className="text-sm text-gray-500">Select the production period, PO and BOM before export.</p>
                  </div>
                </div>
              </div>
              <button onClick={() => setMesExportOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">Close</button>
            </div>

            <div className="space-y-5 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Report period</span>
                  <select
                    value={mesExportPeriodType}
                    onChange={(event) => {
                      const type = event.target.value as 'DAILY' | 'WEEKLY' | 'MONTHLY';
                      applyMesExportPeriod(type, currentPeriodValue(type));
                    }}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900"
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">
                    {mesExportPeriodType === 'DAILY' ? 'Select date' : mesExportPeriodType === 'WEEKLY' ? 'Select week' : 'Select month'}
                  </span>
                  <input
                    type={mesExportPeriodType === 'DAILY' ? 'date' : mesExportPeriodType === 'WEEKLY' ? 'week' : 'month'}
                    value={mesExportPeriodValue}
                    onChange={(event) => applyMesExportPeriod(mesExportPeriodType, event.target.value)}
                    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-900"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                <Calendar className="h-4 w-4 text-blue-600" />
                <span>
                  Data range: <strong>{mesExportFilters.startAt.replace('T', ' ')}</strong> to <strong>{mesExportFilters.endAt.replace('T', ' ')}</strong>
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Purchase Order</span>
                  <select value={mesExportFilters.poNumber} onChange={(event) => setMesExportFilters((current) => ({ ...current, poNumber: event.target.value }))} disabled={mesExportOptionsLoading} className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900">
                    <option value="">All POs</option>
                    {mesExportOptions.pos.map((po) => <option key={po} value={po}>{po}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-500">BOM / Model</span>
                  <select value={mesExportFilters.bomId} onChange={(event) => setMesExportFilters((current) => ({ ...current, bomId: event.target.value }))} disabled={mesExportOptionsLoading} className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900">
                    <option value="">All BOMs</option>
                    {mesExportOptions.boms.map((bom) => <option key={bom.id} value={bom.id}>{bom.label}</option>)}
                  </select>
                </label>
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-200">
                The report contains unique Serial QR records and component traceability. The selected BOM filters MES data by its configured model code.
              </div>
              {mesExportError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">{mesExportError}</div>}
            </div>

            <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-900/50">
              <div className="flex rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-600 dark:bg-gray-800">
                <button onClick={() => setMesExportFormat('EXCEL')} className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold', mesExportFormat === 'EXCEL' ? 'bg-green-100 text-green-700' : 'text-gray-500')}><FileSpreadsheet className="h-3.5 w-3.5" />Excel</button>
                <button onClick={() => setMesExportFormat('PDF')} className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold', mesExportFormat === 'PDF' ? 'bg-red-100 text-red-700' : 'text-gray-500')}><FileText className="h-3.5 w-3.5" />PDF</button>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setMesExportOpen(false)} className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700">Cancel</button>
                <button onClick={exportMesProduction} disabled={downloading === `mes-production-${mesExportFormat}` || mesExportOptionsLoading} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {downloading === `mes-production-${mesExportFormat}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Export {mesExportFormat === 'EXCEL' ? 'Excel' : 'PDF'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
