// src/lib/reports/report-templates.ts
// Sprint 3 Report Templates - Pre-built templates for scheduled reports

export interface ReportTemplateConfig {
  id: string;
  name: string;
  nameVi: string;
  description: string;
  descriptionVi: string;
  icon: string;
  category: 'inventory' | 'purchasing' | 'production' | 'quality' | 'financial' | 'supplier';
  columns: { key: string; label: string; labelVi: string; type: 'string' | 'number' | 'date' | 'currency' | 'percent' }[];
  defaultFrequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  defaultTime: string;
  query: string;
  filters?: { key: string; label: string; type: 'select' | 'date' | 'number' }[];
}

export const SCHEDULED_REPORT_TEMPLATES: ReportTemplateConfig[] = [
  {
    id: 'inventory-summary',
    name: 'Inventory Summary',
    nameVi: 'Inventory Summary',
    description: 'Current stock levels, value, and reorder alerts',
    descriptionVi: 'Current stock levels, value, and reorder alerts',
    icon: 'Package',
    category: 'inventory',
    columns: [
      { key: 'partNumber', label: 'Part Number', labelVi: 'Part Number', type: 'string' },
      { key: 'name', label: 'Name', labelVi: 'Name', type: 'string' },
      { key: 'category', label: 'Category', labelVi: 'Category', type: 'string' },
      { key: 'quantityOnHand', label: 'On Hand', labelVi: 'On Hand', type: 'number' },
      { key: 'unit', label: 'Unit', labelVi: 'Unit', type: 'string' },
      { key: 'unitCost', label: 'Unit Cost', labelVi: 'Unit Cost', type: 'currency' },
      { key: 'totalValue', label: 'Value', labelVi: 'Value', type: 'currency' },
      { key: 'reorderPoint', label: 'ROP', labelVi: 'ROP', type: 'number' },
      { key: 'status', label: 'Status', labelVi: 'Status', type: 'string' },
    ],
    defaultFrequency: 'DAILY',
    defaultTime: '07:00',
    query: 'inventory-summary',
    filters: [
      { key: 'category', label: 'Category', type: 'select' },
      { key: 'status', label: 'Status', type: 'select' },
    ],
  },
  {
    id: 'po-summary',
    name: 'Purchase Order Summary',
    nameVi: 'Purchase Order Summary',
    description: 'PO summary by status, supplier, and value',
    descriptionVi: 'PO summary by status, supplier, and value',
    icon: 'ShoppingCart',
    category: 'purchasing',
    columns: [
      { key: 'poNumber', label: 'PO Number', labelVi: 'PO Number', type: 'string' },
      { key: 'supplierName', label: 'Supplier', labelVi: 'Supplier', type: 'string' },
      { key: 'orderDate', label: 'Order Date', labelVi: 'Order Date', type: 'date' },
      { key: 'totalAmount', label: 'Amount', labelVi: 'Amount', type: 'currency' },
      { key: 'status', label: 'Status', labelVi: 'Status', type: 'string' },
      { key: 'expectedDate', label: 'Expected', labelVi: 'Expected', type: 'date' },
    ],
    defaultFrequency: 'WEEKLY',
    defaultTime: '08:00',
    query: 'po-summary',
    filters: [
      { key: 'status', label: 'Status', type: 'select' },
      { key: 'dateRange', label: 'Date Range', type: 'date' },
    ],
  },
  {
    id: 'production-status',
    name: 'Production Status',
    nameVi: 'Production Status',
    description: 'Work order progress, output, and efficiency',
    descriptionVi: 'Work order progress, output, and efficiency',
    icon: 'Factory',
    category: 'production',
    columns: [
      { key: 'woNumber', label: 'WO Number', labelVi: 'WO Number', type: 'string' },
      { key: 'productName', label: 'Product', labelVi: 'Product', type: 'string' },
      { key: 'plannedQty', label: 'Planned', labelVi: 'Planned', type: 'number' },
      { key: 'completedQty', label: 'Completed', labelVi: 'Completed', type: 'number' },
      { key: 'progress', label: 'Progress', labelVi: 'Progress', type: 'percent' },
      { key: 'status', label: 'Status', labelVi: 'Status', type: 'string' },
    ],
    defaultFrequency: 'DAILY',
    defaultTime: '17:00',
    query: 'production-status',
  },
  {
    id: 'supplier-performance',
    name: 'Supplier Performance',
    nameVi: 'Supplier Performance',
    description: 'On-time delivery, quality, and pricing evaluation',
    descriptionVi: 'On-time delivery, quality, and pricing evaluation',
    icon: 'Star',
    category: 'supplier',
    columns: [
      { key: 'supplierName', label: 'Supplier', labelVi: 'Supplier', type: 'string' },
      { key: 'poCount', label: 'PO Count', labelVi: 'PO Count', type: 'number' },
      { key: 'onTimeRate', label: 'On-Time %', labelVi: 'On-Time %', type: 'percent' },
      { key: 'qualityRate', label: 'Quality %', labelVi: 'Quality %', type: 'percent' },
      { key: 'avgPrice', label: 'Avg Price', labelVi: 'Avg Price', type: 'currency' },
      { key: 'score', label: 'Score', labelVi: 'Score', type: 'number' },
    ],
    defaultFrequency: 'MONTHLY',
    defaultTime: '08:00',
    query: 'supplier-performance',
  },
  {
    id: 'low-stock-alert',
    name: 'Low Stock Alert',
    nameVi: 'Low Stock Alert',
    description: 'Items below reorder point',
    descriptionVi: 'Items below reorder point',
    icon: 'AlertTriangle',
    category: 'inventory',
    columns: [
      { key: 'partNumber', label: 'Part Number', labelVi: 'Part Number', type: 'string' },
      { key: 'name', label: 'Name', labelVi: 'Name', type: 'string' },
      { key: 'quantityOnHand', label: 'On Hand', labelVi: 'On Hand', type: 'number' },
      { key: 'reorderPoint', label: 'ROP', labelVi: 'ROP', type: 'number' },
      { key: 'shortage', label: 'Shortage', labelVi: 'Shortage', type: 'number' },
      { key: 'primarySupplier', label: 'Supplier', labelVi: 'Supplier', type: 'string' },
    ],
    defaultFrequency: 'DAILY',
    defaultTime: '07:30',
    query: 'low-stock-alert',
  },
  {
    id: 'quality-report',
    name: 'Quality Report',
    nameVi: 'Quality Report',
    description: 'NCR, CAPA, pass rate, and common defects',
    descriptionVi: 'NCR, CAPA, pass rate, and common defects',
    icon: 'CheckCircle',
    category: 'quality',
    columns: [
      { key: 'period', label: 'Period', labelVi: 'Period', type: 'string' },
      { key: 'inspectionCount', label: 'Inspections', labelVi: 'Inspections', type: 'number' },
      { key: 'passCount', label: 'Pass', labelVi: 'Pass', type: 'number' },
      { key: 'failCount', label: 'Fail', labelVi: 'Fail', type: 'number' },
      { key: 'passRate', label: 'Pass Rate', labelVi: 'Pass Rate', type: 'percent' },
      { key: 'topDefects', label: 'Top Defects', labelVi: 'Top Defects', type: 'string' },
    ],
    defaultFrequency: 'WEEKLY',
    defaultTime: '08:00',
    query: 'quality-report',
  },
];

/**
 * Get template by ID
 */
export function getReportTemplate(templateId: string): ReportTemplateConfig | undefined {
  return SCHEDULED_REPORT_TEMPLATES.find((t) => t.id === templateId);
}

/**
 * Get scheduled templates by category
 */
export function getScheduledTemplatesByCategory(category: string): ReportTemplateConfig[] {
  return SCHEDULED_REPORT_TEMPLATES.filter((t) => t.category === category);
}

/**
 * Get all template categories
 */
export function getTemplateCategories(): string[] {
  return [...new Set(SCHEDULED_REPORT_TEMPLATES.map((t) => t.category))];
}

export default SCHEDULED_REPORT_TEMPLATES;
