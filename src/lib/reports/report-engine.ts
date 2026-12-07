// =============================================================================
// REPORT ENGINE
// Core logic for manufacturing reports and analytics
// =============================================================================

export type ReportType =
  | 'PRODUCTION_SUMMARY'
  | 'OEE_ANALYSIS'
  | 'INVENTORY_STATUS'
  | 'QUALITY_METRICS'
  | 'MAINTENANCE_SUMMARY'
  | 'DOWNTIME_ANALYSIS'
  | 'CAPACITY_UTILIZATION'
  | 'SALES_PERFORMANCE';

export type ReportPeriod =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'LAST_WEEK'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'THIS_QUARTER'
  | 'THIS_YEAR'
  | 'CUSTOM';

export type ReportCategory = 'PRODUCTION' | 'INVENTORY' | 'QUALITY' | 'MAINTENANCE' | 'PLANNING' | 'SALES';

export type ChartType = 'LINE' | 'BAR' | 'PIE' | 'DONUT' | 'AREA' | 'GAUGE' | 'HEATMAP' | 'TABLE';

export type InsightType = 'SUCCESS' | 'WARNING' | 'INFO' | 'RECOMMENDATION';

export type TrendDirection = 'UP' | 'DOWN' | 'STABLE';

export interface ReportMetric {
  id: string;
  name: string;
  nameVi: string;
  value: number;
  previousValue?: number;
  target?: number;
  unit?: string;
  format?: 'number' | 'percent' | 'currency' | 'duration';
  trend?: TrendDirection;
  change?: number;
}

export interface ReportSummaryCard {
  id: string;
  title: string;
  value: string;
  change?: number;
  trend?: TrendDirection;
  icon: string;
  color: string;
}

export interface ReportChartData {
  id: string;
  type: ChartType;
  title: string;
  data: {
    labels: string[];
    datasets: {
      label: string;
      data: number[];
      color?: string;
    }[];
  };
}

export interface ReportTableData {
  id: string;
  title: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface ReportInsight {
  type: InsightType;
  title: string;
  description: string;
  metric?: string;
  value?: number;
  target?: number;
}

export interface ReportTemplate {
  type: ReportType;
  name: string;
  nameVi: string;
  description: string;
  descriptionVi: string;
  category: ReportCategory;
  icon: string;
  metrics: string[];
  charts: ChartType[];
}

export interface ReportData {
  id: string;
  type: ReportType;
  title: string;
  subtitle: string;
  generatedAt: string;
  period: {
    type: ReportPeriod;
    startDate: string;
    endDate: string;
    label: string;
  };
  summary: ReportSummaryCard[];
  charts: ReportChartData[];
  tables?: ReportTableData[];
  insights?: ReportInsight[];
  metadata: {
    generationTime: number;
    dataPoints: number;
  };
}

// =============================================================================
// REPORT TEMPLATES
// =============================================================================

export const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    type: 'PRODUCTION_SUMMARY',
    name: 'Production Summary',
    nameVi: 'Production Summary',
    description: 'Overview of production output, quality, and efficiency',
    descriptionVi: 'Overview of production output, quality, and efficiency',
    category: 'PRODUCTION',
    icon: 'factory',
    metrics: ['output', 'goodUnits', 'defectRate', 'oee'],
    charts: ['BAR', 'LINE', 'PIE'],
  },
  {
    type: 'OEE_ANALYSIS',
    name: 'OEE Analysis',
    nameVi: 'OEE Analysis',
    description: 'Detailed OEE breakdown with availability, performance, quality',
    descriptionVi: 'Detailed OEE breakdown with availability, performance, quality',
    category: 'PRODUCTION',
    icon: 'gauge',
    metrics: ['oee', 'availability', 'performance', 'quality', 'losses'],
    charts: ['GAUGE', 'BAR', 'PIE'],
  },
  {
    type: 'INVENTORY_STATUS',
    name: 'Inventory Status',
    nameVi: 'Inventory Status',
    description: 'Stock levels, value, and reorder alerts',
    descriptionVi: 'Stock levels, value, and reorder alerts',
    category: 'INVENTORY',
    icon: 'package',
    metrics: ['totalSKUs', 'totalValue', 'lowStock', 'stockout'],
    charts: ['BAR', 'PIE', 'TABLE'],
  },
  {
    type: 'QUALITY_METRICS',
    name: 'Quality Metrics',
    nameVi: 'Quality Metrics',
    description: 'First pass yield, defects, NCRs and CAPAs',
    descriptionVi: 'First pass yield, defects, NCRs and CAPAs',
    category: 'QUALITY',
    icon: 'check-circle',
    metrics: ['fpy', 'defectRate', 'ncrCount', 'capaCount'],
    charts: ['LINE', 'BAR', 'PIE'],
  },
  {
    type: 'MAINTENANCE_SUMMARY',
    name: 'Maintenance Summary',
    nameVi: 'Maintenance Summary',
    description: 'Work orders, MTBF, MTTR, PM compliance',
    descriptionVi: 'Work orders, MTBF, MTTR, PM compliance',
    category: 'MAINTENANCE',
    icon: 'wrench',
    metrics: ['workOrders', 'mtbf', 'mttr', 'pmCompliance'],
    charts: ['BAR', 'LINE', 'PIE'],
  },
  {
    type: 'DOWNTIME_ANALYSIS',
    name: 'Downtime Analysis',
    nameVi: 'Downtime Analysis',
    description: 'Planned vs unplanned downtime, root causes',
    descriptionVi: 'Planned vs unplanned downtime, root causes',
    category: 'MAINTENANCE',
    icon: 'clock',
    metrics: ['totalDowntime', 'planned', 'unplanned', 'mttr'],
    charts: ['PIE', 'BAR', 'LINE'],
  },
  {
    type: 'CAPACITY_UTILIZATION',
    name: 'Capacity Utilization',
    nameVi: 'Capacity Utilization',
    description: 'Resource utilization and capacity planning',
    descriptionVi: 'Resource utilization and capacity planning',
    category: 'PLANNING',
    icon: 'trending-up',
    metrics: ['avgUtilization', 'peakUtilization', 'bottleneck', 'availableCapacity'],
    charts: ['GAUGE', 'BAR', 'HEATMAP'],
  },
];

// =============================================================================
// PERIOD OPTIONS
// =============================================================================

export const PERIOD_OPTIONS: { value: ReportPeriod; label: string; labelVi: string }[] = [
  { value: 'TODAY', label: 'Today', labelVi: 'Today' },
  { value: 'YESTERDAY', label: 'Yesterday', labelVi: 'Yesterday' },
  { value: 'THIS_WEEK', label: 'This Week', labelVi: 'This Week' },
  { value: 'LAST_WEEK', label: 'Last Week', labelVi: 'Last Week' },
  { value: 'THIS_MONTH', label: 'This Month', labelVi: 'This Month' },
  { value: 'LAST_MONTH', label: 'Last Month', labelVi: 'Last Month' },
  { value: 'THIS_QUARTER', label: 'This Quarter', labelVi: 'This Quarter' },
  { value: 'THIS_YEAR', label: 'This Year', labelVi: 'This Year' },
  { value: 'CUSTOM', label: 'Custom', labelVi: 'Custom' },
];

// =============================================================================
// CATEGORY CONFIG
// =============================================================================

export const CATEGORY_CONFIG: Record<ReportCategory, {
  label: string;
  labelVi: string;
  color: string;
  bgColor: string;
}> = {
  PRODUCTION: {
    label: 'Production',
    labelVi: 'Production',
    color: 'text-blue-600',
    bgColor: 'bg-blue-100 dark:bg-blue-900/30',
  },
  INVENTORY: {
    label: 'Inventory',
    labelVi: 'Inventory',
    color: 'text-green-600',
    bgColor: 'bg-green-100 dark:bg-green-900/30',
  },
  QUALITY: {
    label: 'Quality',
    labelVi: 'Quality',
    color: 'text-purple-600',
    bgColor: 'bg-purple-100 dark:bg-purple-900/30',
  },
  MAINTENANCE: {
    label: 'Maintenance',
    labelVi: 'Maintenance',
    color: 'text-orange-600',
    bgColor: 'bg-orange-100 dark:bg-orange-900/30',
  },
  PLANNING: {
    label: 'Planning',
    labelVi: 'Planning',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-100 dark:bg-cyan-900/30',
  },
  SALES: {
    label: 'Sales',
    labelVi: 'Sales',
    color: 'text-pink-600',
    bgColor: 'bg-pink-100 dark:bg-pink-900/30',
  },
};

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

export function generateReportId(): string {
  return `RPT-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function getTemplate(type: ReportType): ReportTemplate | undefined {
  return REPORT_TEMPLATES.find((t) => t.type === type);
}

export function getTemplatesByCategory(category: ReportCategory): ReportTemplate[] {
  return REPORT_TEMPLATES.filter((t) => t.category === category);
}

export function getPeriodDates(period: ReportPeriod, customStart?: string, customEnd?: string): {
  startDate: Date;
  endDate: Date;
  label: string;
  labelVi: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let startDate: Date;
  let endDate: Date = now;
  let label: string;
  let labelVi: string;

  switch (period) {
    case 'TODAY':
      startDate = today;
      label = 'Today';
      labelVi = 'Today';
      break;
    case 'YESTERDAY':
      startDate = new Date(today.getTime() - 24 * 60 * 60 * 1000);
      endDate = new Date(today.getTime() - 1);
      label = 'Yesterday';
      labelVi = 'Yesterday';
      break;
    case 'THIS_WEEK':
      const dayOfWeek = today.getDay();
      const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      startDate = new Date(today.getTime() - mondayOffset * 24 * 60 * 60 * 1000);
      label = 'This Week';
      labelVi = 'This Week';
      break;
    case 'LAST_WEEK':
      const lastWeekEnd = new Date(today.getTime() - (today.getDay() === 0 ? 7 : today.getDay()) * 24 * 60 * 60 * 1000);
      startDate = new Date(lastWeekEnd.getTime() - 6 * 24 * 60 * 60 * 1000);
      endDate = lastWeekEnd;
      label = 'Last Week';
      labelVi = 'Last Week';
      break;
    case 'THIS_MONTH':
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      label = 'This Month';
      labelVi = 'This Month';
      break;
    case 'LAST_MONTH':
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      endDate = new Date(now.getFullYear(), now.getMonth(), 0);
      label = 'Last Month';
      labelVi = 'Last Month';
      break;
    case 'THIS_QUARTER':
      const quarter = Math.floor(now.getMonth() / 3);
      startDate = new Date(now.getFullYear(), quarter * 3, 1);
      label = `Q${quarter + 1} ${now.getFullYear()}`;
      labelVi = `Q${quarter + 1} ${now.getFullYear()}`;
      break;
    case 'THIS_YEAR':
      startDate = new Date(now.getFullYear(), 0, 1);
      label = `${now.getFullYear()}`;
      labelVi = `${now.getFullYear()}`;
      break;
    case 'CUSTOM':
      startDate = customStart ? new Date(customStart) : today;
      endDate = customEnd ? new Date(customEnd) : now;
      label = `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`;
      labelVi = `${startDate.toLocaleDateString('en-US')} - ${endDate.toLocaleDateString('en-US')}`;
      break;
    default:
      startDate = today;
      label = 'Today';
      labelVi = 'Today';
  }

  return { startDate, endDate, label, labelVi };
}

export function formatValue(value: number, format?: string, unit?: string): string {
  let formatted: string;

  switch (format) {
    case 'percent':
      formatted = `${value.toFixed(1)}%`;
      break;
    case 'currency':
      formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'VND',
        maximumFractionDigits: 0,
      }).format(value);
      break;
    case 'duration':
      const hours = Math.floor(value / 60);
      const minutes = value % 60;
      formatted = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
      break;
    default:
      formatted = new Intl.NumberFormat('en-US').format(value);
  }

  if (unit && format !== 'percent' && format !== 'currency') {
    formatted += ` ${unit}`;
  }

  return formatted;
}

export function calculateChange(current: number, previous: number): {
  change: number;
  trend: TrendDirection;
} {
  if (previous === 0) {
    return { change: 0, trend: 'STABLE' };
  }

  const change = ((current - previous) / previous) * 100;
  const trend: TrendDirection = change > 1 ? 'UP' : change < -1 ? 'DOWN' : 'STABLE';

  return { change: Math.round(change * 10) / 10, trend };
}

export function generateInsights(
  metrics: ReportMetric[],
  template: ReportTemplate
): ReportInsight[] {
  const insights: ReportInsight[] = [];

  metrics.forEach((metric) => {
    // Check for target achievement
    if (metric.target !== undefined) {
      const achievement = (metric.value / metric.target) * 100;
      if (achievement >= 100) {
        insights.push({
          type: 'SUCCESS',
          title: `${metric.name} met target`,
          description: `${formatValue(metric.value, metric.format, metric.unit)} (target: ${formatValue(metric.target, metric.format, metric.unit)})`,
          metric: metric.name,
          value: metric.value,
          target: metric.target,
        });
      } else if (achievement < 90) {
        insights.push({
          type: 'WARNING',
          title: `${metric.name} below target`,
          description: `Achieved ${achievement.toFixed(0)}% of target`,
          metric: metric.name,
          value: metric.value,
          target: metric.target,
        });
      }
    }

    // Check for significant changes
    if (metric.change !== undefined && Math.abs(metric.change) > 5) {
      insights.push({
        type: metric.change > 0 ? 'SUCCESS' : 'WARNING',
        title: `${metric.name} ${metric.change > 0 ? 'increased' : 'decreased'} ${Math.abs(metric.change).toFixed(1)}%`,
        description: 'Compared with the previous period',
        metric: metric.name,
        value: metric.value,
      });
    }
  });

  // Add recommendations based on template type
  if (template.type === 'OEE_ANALYSIS') {
    const oee = metrics.find((m) => m.name === 'oee');
    if (oee && oee.value < 85) {
      insights.push({
        type: 'RECOMMENDATION',
        title: 'Improve OEE',
        description: 'Focus on reducing setup time and increasing operating speed',
      });
    }
  }

  return insights;
}

// =============================================================================
// MOCK DATA GENERATOR
// =============================================================================

export function generateMockReportData(type: ReportType, period: ReportPeriod): ReportData {
  const template = getTemplate(type);
  if (!template) {
    throw new Error(`Unknown report type: ${type}`);
  }

  const periodDates = getPeriodDates(period);
  const startTime = Date.now();

  // Generate mock data based on template type
  let summary: ReportSummaryCard[] = [];
  let charts: ReportChartData[] = [];
  let insights: ReportInsight[] = [];

  switch (type) {
    case 'PRODUCTION_SUMMARY':
      summary = [
        { id: 'output', title: 'Output', value: '12,450', change: 5.2, trend: 'UP', icon: 'package', color: 'blue' },
        { id: 'good', title: 'Good Units', value: '12,120', change: 3.8, trend: 'UP', icon: 'check', color: 'green' },
        { id: 'defect', title: 'Defect Rate', value: '2.6%', change: -0.4, trend: 'DOWN', icon: 'x', color: 'red' },
        { id: 'oee', title: 'OEE', value: '82.5%', change: 1.5, trend: 'UP', icon: 'gauge', color: 'purple' },
      ];
      charts = [
        {
          id: 'daily-output',
          type: 'BAR',
          title: 'Daily Output',
          data: {
            labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
            datasets: [
              { label: 'Output', data: [1850, 1920, 1780, 1890, 1950, 1600, 1460], color: '#30a46c' },
            ],
          },
        },
        {
          id: 'quality-breakdown',
          type: 'PIE',
          title: 'Quality Distribution',
          data: {
            labels: ['Pass', 'Rework', 'Scrap'],
            datasets: [
              { label: 'Quantity', data: [12120, 280, 50], color: '#10B981' },
            ],
          },
        },
      ];
      insights = [
        { type: 'SUCCESS', title: 'Output increased 5.2%', description: 'Compared with last week' },
        { type: 'INFO', title: 'OEE improved', description: 'Reached 82.5%, close to the 85% target' },
      ];
      break;

    case 'OEE_ANALYSIS':
      summary = [
        { id: 'oee', title: 'OEE', value: '82.5%', change: 1.5, trend: 'UP', icon: 'gauge', color: 'purple' },
        { id: 'availability', title: 'Availability', value: '92.3%', change: 0.8, trend: 'UP', icon: 'clock', color: 'blue' },
        { id: 'performance', title: 'Performance', value: '94.1%', change: -0.5, trend: 'DOWN', icon: 'zap', color: 'orange' },
        { id: 'quality', title: 'Quality', value: '95.2%', change: 1.2, trend: 'UP', icon: 'check', color: 'green' },
      ];
      charts = [
        {
          id: 'oee-trend',
          type: 'LINE',
          title: 'OEE Trend',
          data: {
            labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
            datasets: [
              { label: 'OEE', data: [80.2, 81.5, 82.1, 81.8, 83.5, 82.5, 82.5], color: '#8B5CF6' },
              { label: 'Target', data: [85, 85, 85, 85, 85, 85, 85], color: '#94A3B8' },
            ],
          },
        },
        {
          id: 'losses',
          type: 'PIE',
          title: 'Loss Analysis',
          data: {
            labels: ['Downtime', 'Speed loss', 'Defects'],
            datasets: [
              { label: 'Percentage', data: [7.7, 5.9, 4.8], color: '#EF4444' },
            ],
          },
        },
      ];
      insights = [
        { type: 'WARNING', title: 'OEE below target', description: 'Target is 85%; current result is 82.5%' },
        { type: 'RECOMMENDATION', title: 'Focus on reducing downtime', description: 'Accounts for 7.7% of losses' },
      ];
      break;

    case 'INVENTORY_STATUS':
      summary = [
        { id: 'skus', title: 'Total SKUs', value: '2,847', change: 2.1, trend: 'UP', icon: 'package', color: 'blue' },
        { id: 'value', title: 'Inventory Value', value: '₫12.5B', change: 4.3, trend: 'UP', icon: 'dollar', color: 'green' },
        { id: 'lowstock', title: 'Low Stock', value: '45', change: -5, trend: 'DOWN', icon: 'alert', color: 'orange' },
        { id: 'stockout', title: 'Out of Stock', value: '8', change: 2, trend: 'UP', icon: 'x', color: 'red' },
      ];
      charts = [
        {
          id: 'inventory-by-category',
          type: 'BAR',
          title: 'Inventory by Category',
          data: {
            labels: ['Raw Material', 'Components', 'Finished Goods', 'Packaging'],
            datasets: [
              { label: 'Value (VND billions)', data: [4.2, 3.8, 3.5, 1.0], color: '#10B981' },
            ],
          },
        },
      ];
      insights = [
        { type: 'WARNING', title: '8 SKUs out of stock', description: 'Urgent replenishment required' },
        { type: 'INFO', title: '45 low-stock SKUs', description: 'Review for replenishment' },
      ];
      break;

    case 'MAINTENANCE_SUMMARY':
      summary = [
        { id: 'wo', title: 'Work Orders', value: '156', change: 8.2, trend: 'UP', icon: 'wrench', color: 'blue' },
        { id: 'mtbf', title: 'MTBF', value: '245h', change: 12.5, trend: 'UP', icon: 'clock', color: 'green' },
        { id: 'mttr', title: 'MTTR', value: '2.5h', change: -8.3, trend: 'DOWN', icon: 'timer', color: 'orange' },
        { id: 'pm', title: 'PM Compliance', value: '94%', change: 2.1, trend: 'UP', icon: 'check', color: 'purple' },
      ];
      charts = [
        {
          id: 'wo-by-type',
          type: 'PIE',
          title: 'Work Orders by Type',
          data: {
            labels: ['PM', 'CM', 'Emergency', 'Inspection'],
            datasets: [
              { label: 'Quantity', data: [78, 45, 12, 21], color: '#30a46c' },
            ],
          },
        },
      ];
      insights = [
        { type: 'SUCCESS', title: 'MTBF improved 12.5%', description: 'Equipment reliability increased' },
        { type: 'SUCCESS', title: 'PM Compliance reached 94%', description: 'Close to the 95% target' },
      ];
      break;

    case 'DOWNTIME_ANALYSIS':
      summary = [
        { id: 'total', title: 'Total Downtime', value: '48h', change: -5.2, trend: 'DOWN', icon: 'clock', color: 'red' },
        { id: 'planned', title: 'Planned', value: '32h', change: 0, trend: 'STABLE', icon: 'calendar', color: 'blue' },
        { id: 'unplanned', title: 'Unplanned', value: '16h', change: -12.5, trend: 'DOWN', icon: 'alert', color: 'orange' },
        { id: 'mttr', title: 'MTTR', value: '2.5h', change: -8.3, trend: 'DOWN', icon: 'timer', color: 'green' },
      ];
      charts = [
        {
          id: 'downtime-by-cause',
          type: 'BAR',
          title: 'Downtime by Cause',
          data: {
            labels: ['Electrical', 'Mechanical', 'Software', 'Material', 'Other'],
            datasets: [
              { label: 'Hours', data: [8, 12, 4, 6, 2], color: '#EF4444' },
            ],
          },
        },
      ];
      insights = [
        { type: 'SUCCESS', title: 'Downtime decreased 5.2%', description: 'Compared with last week' },
        { type: 'RECOMMENDATION', title: 'Focus on mechanical failures', description: 'Accounts for 25% of total downtime' },
      ];
      break;

    case 'CAPACITY_UTILIZATION':
      summary = [
        { id: 'avg', title: 'Average', value: '78%', change: 3.2, trend: 'UP', icon: 'gauge', color: 'blue' },
        { id: 'peak', title: 'Peak', value: '95%', change: 0, trend: 'STABLE', icon: 'trending-up', color: 'orange' },
        { id: 'bottleneck', title: 'Bottleneck', value: 'CNC-002', change: 0, trend: 'STABLE', icon: 'alert', color: 'red' },
        { id: 'available', title: 'Available', value: '220h', change: -5, trend: 'DOWN', icon: 'clock', color: 'green' },
      ];
      charts = [
        {
          id: 'utilization-by-wc',
          type: 'BAR',
          title: 'Capacity by Work Center',
          data: {
            labels: ['CNC-001', 'CNC-002', 'Assembly', 'Packaging', 'QC'],
            datasets: [
              { label: '%', data: [82, 95, 75, 68, 72], color: '#30a46c' },
            ],
          },
        },
      ];
      insights = [
        { type: 'WARNING', title: 'CNC-002 overloaded', description: 'Capacity is 95%; consider overtime or outsourcing' },
        { type: 'INFO', title: 'Packaging has 32% spare capacity', description: 'Additional orders can be accepted' },
      ];
      break;

    default:
      summary = [];
      charts = [];
      insights = [];
  }

  const endTime = Date.now();

  return {
    id: generateReportId(),
    type,
    title: template.name,
    subtitle: periodDates.label,
    generatedAt: new Date().toISOString(),
    period: {
      type: period,
      startDate: periodDates.startDate.toISOString(),
      endDate: periodDates.endDate.toISOString(),
      label: periodDates.label,
    },
    summary,
    charts,
    insights,
    metadata: {
      generationTime: endTime - startTime,
      dataPoints: summary.length * 7 + charts.reduce((acc, c) => acc + c.data.labels.length, 0),
    },
  };
}
