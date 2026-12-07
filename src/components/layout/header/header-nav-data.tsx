import React from 'react';
import {
  Plus,
  Package,
  ShoppingCart,
  Factory,
  Truck,
  ClipboardCheck,
  BarChart3,
  Layers,
  Box,
  Shield,
  Cog,
  Warehouse,
  Users,
  FileText,
  CalendarClock,
  Workflow,
  Wrench,
  LineChart,
  DollarSign,
  Brain,
} from 'lucide-react';
import { NavTab, MegaMenuItem } from './header-types';

export const navigationTabs: NavTab[] = [
  {
    id: 'operations',
    labelKey: 'header.operationsTab',
    icon: <Box className="w-4 h-4" />,
    sections: [
      {
        titleKey: 'header.salesAndOrders',
        items: [
          { id: 'sales', labelKey: 'header.salesOrders', descriptionKey: 'header.desc.salesOrders', icon: <ShoppingCart className="w-5 h-5" />, href: '/orders', color: 'text-violet-600 bg-violet-50' },
          { id: 'customers', labelKey: 'header.customers', descriptionKey: 'header.desc.customers', icon: <Users className="w-5 h-5" />, href: '/customers', color: 'text-sky-600 bg-sky-50' },
          { id: 'quotations', labelKey: 'header.quotations', descriptionKey: 'header.desc.quotations', icon: <FileText className="w-5 h-5" />, href: '/sales/quotations', color: 'text-indigo-600 bg-indigo-50' },
          { id: 'inventory', labelKey: 'header.inventoryItem', descriptionKey: 'header.desc.inventory', icon: <Package className="w-5 h-5" />, href: '/inventory', color: 'text-emerald-600 bg-emerald-50' },
          { id: 'warehouses', labelKey: 'header.receiving', descriptionKey: 'header.desc.receiving', icon: <Warehouse className="w-5 h-5" />, href: '/warehouses', color: 'text-lime-600 bg-lime-50' },
        ]
      },
      {
        titleKey: 'header.inventorySection',
        items: [
          { id: 'parts', labelKey: 'header.partsMaster', descriptionKey: 'header.desc.partsMaster', icon: <Box className="w-5 h-5" />, href: '/parts', color: 'text-teal-600 bg-teal-50' },
          { id: 'bom', labelKey: 'header.billOfMaterials', descriptionKey: 'header.desc.bom', icon: <Layers className="w-5 h-5" />, href: '/bom', color: 'text-cyan-600 bg-cyan-50' },
          { id: 'suppliers', labelKey: 'header.suppliers', descriptionKey: 'header.desc.suppliers', icon: <Truck className="w-5 h-5" />, href: '/suppliers', color: 'text-amber-600 bg-amber-50' },
        ]
      },
      {
        titleKey: 'header.purchasingSection',
        items: [
          { id: 'purchase-orders', labelKey: 'header.purchaseOrders', descriptionKey: 'header.desc.purchaseOrders', icon: <ShoppingCart className="w-5 h-5" />, href: '/purchasing', color: 'text-orange-600 bg-orange-50' },
          { id: 'smart-import', labelKey: 'header.smartImport', descriptionKey: 'header.desc.smartImport', icon: <Package className="w-5 h-5" />, href: '/import/smart', color: 'text-purple-600 bg-purple-50' },
        ]
      },
    ],
    quickActions: [
      { id: 'new-order', labelKey: 'header.newSalesOrder', icon: <Plus className="w-4 h-4" />, href: '/orders', color: 'text-violet-600 bg-violet-100' },
      { id: 'new-part', labelKey: 'header.newPart', icon: <Plus className="w-4 h-4" />, href: '/parts', color: 'text-emerald-600 bg-emerald-100' },
      { id: 'new-po', labelKey: 'header.purchaseOrders', icon: <Plus className="w-4 h-4" />, href: '/purchasing/new', color: 'text-orange-600 bg-orange-100' },
    ]
  },
  {
    id: 'production',
    labelKey: 'header.productionTab',
    icon: <Factory className="w-4 h-4" />,
    sections: [
      {
        titleKey: 'header.manufacturing',
        items: [
          { id: 'production', labelKey: 'header.workOrders', descriptionKey: 'header.desc.workOrders', icon: <Factory className="w-5 h-5" />, href: '/production', color: 'text-orange-600 bg-orange-50' },
          { id: 'scheduling', labelKey: 'header.scheduling', descriptionKey: 'header.desc.scheduling', icon: <CalendarClock className="w-5 h-5" />, href: '/production/schedule', color: 'text-blue-600 bg-blue-50' },
          { id: 'shop-floor', labelKey: 'header.shopFloor', descriptionKey: 'header.desc.shopFloor', icon: <Workflow className="w-5 h-5" />, href: '/production/shop-floor', color: 'text-indigo-600 bg-indigo-50' },
          { id: 'work-centers', labelKey: 'header.workCenters', descriptionKey: 'header.desc.workCenters', icon: <Wrench className="w-5 h-5" />, href: '/production/work-centers', color: 'text-slate-600 bg-slate-50' },
          { id: 'mrp', labelKey: 'header.mrpPlanning', descriptionKey: 'header.desc.mrp', icon: <Layers className="w-5 h-5" />, href: '/mrp', color: 'text-cyan-600 bg-cyan-50' },
          { id: 'quality', labelKey: 'header.qualityRecords', descriptionKey: 'header.desc.quality', icon: <ClipboardCheck className="w-5 h-5" />, href: '/quality', color: 'text-teal-600 bg-teal-50' },
        ]
      },
    ],
  },
  {
    id: 'admin',
    labelKey: 'header.analyticsTab',
    icon: <Shield className="w-4 h-4" />,
    sections: [
      {
        titleKey: 'header.dashboards',
        items: [
          { id: 'analytics-dashboard', labelKey: 'header.analyticsItem', descriptionKey: 'header.desc.analytics', icon: <BarChart3 className="w-5 h-5" />, href: '/analytics/dashboards', color: 'text-cyan-600 bg-cyan-50' },
          { id: 'kpis', labelKey: 'header.realtime', descriptionKey: 'header.desc.realtime', icon: <LineChart className="w-5 h-5" />, href: '/analytics/kpis', color: 'text-emerald-600 bg-emerald-50' },
          { id: 'reports', labelKey: 'header.reports', descriptionKey: 'header.desc.reports', icon: <FileText className="w-5 h-5" />, href: '/reports', color: 'text-slate-600 bg-slate-50' },
        ]
      },
      {
        titleKey: 'header.financeSection',
        items: [
          { id: 'finance-costing', labelKey: 'header.costing', descriptionKey: 'header.desc.costing', icon: <DollarSign className="w-5 h-5" />, href: '/finance/costing', color: 'text-orange-600 bg-orange-50' },
          { id: 'finance-invoicing', labelKey: 'header.invoicing', descriptionKey: 'header.desc.invoicing', icon: <FileText className="w-5 h-5" />, href: '/finance/invoicing', color: 'text-violet-600 bg-violet-50' },
          { id: 'ai-insights', labelKey: 'header.aiInsights', descriptionKey: 'header.desc.aiInsights', icon: <Brain className="w-5 h-5" />, href: '/ai/insights', color: 'text-fuchsia-600 bg-fuchsia-50' },
        ]
      },
      {
        titleKey: 'header.alertsAndActions',
        items: [
          { id: 'settings', labelKey: 'header.overview', descriptionKey: 'header.desc.overview', icon: <Cog className="w-5 h-5" />, href: '/settings', color: 'text-slate-600 bg-slate-50' },
          { id: 'data-setup', labelKey: 'header.smartImport', descriptionKey: 'header.desc.smartImport', icon: <Package className="w-5 h-5" />, href: '/data-setup', color: 'text-purple-600 bg-purple-50' },
        ]
      },
    ],
  },
];

export const quickCreateItems: MegaMenuItem[] = [
  { id: 'new-order', labelKey: 'header.salesOrder', icon: <ShoppingCart className="w-4 h-4" />, href: '/orders', color: 'text-violet-600' },
  { id: 'new-part', labelKey: 'header.newPart', icon: <Box className="w-4 h-4" />, href: '/parts', color: 'text-emerald-600' },
  { id: 'new-quality', labelKey: 'header.qualityRecord', icon: <ClipboardCheck className="w-4 h-4" />, href: '/quality', color: 'text-teal-600' },
];
