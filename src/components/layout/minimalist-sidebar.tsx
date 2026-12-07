'use client';

import React from 'react';
import Link from 'next/link';
import { Logo } from '@/components/ui/logo';
import { usePathname } from 'next/navigation';
import {
  Package,
  ShoppingCart,
  Factory,
  ClipboardCheck,
  Settings,
  LayoutDashboard,
  Layers,
  Building2,
  PanelLeftClose,
  PanelLeft,
  Warehouse,
  PackageMinus,
  ClipboardList,
  BarChart3,
  Database,
  Truck,
  ScanLine,
  Bell,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface SidebarItem {
  id: string;
  label: string;
  labelVi: string;
  icon: React.ReactNode;
  href: string;
  badge?: string | number;
}

const mainNavItems: SidebarItem[] = [
  { id: 'dashboard', label: 'DASHBOARD', labelVi: 'DASHBOARD', icon: <LayoutDashboard className="w-3.5 h-3.5" />, href: '/home' },
  { id: 'sales', label: 'ORDERS', labelVi: 'ORDERS', icon: <ShoppingCart className="w-3.5 h-3.5" />, href: '/orders' },
  { id: 'inventory', label: 'INVENTORY', labelVi: 'INVENTORY', icon: <Package className="w-3.5 h-3.5" />, href: '/inventory' },
  { id: 'production', label: 'PRODUCTION', labelVi: 'PRODUCTION', icon: <Factory className="w-3.5 h-3.5" />, href: '/production' },
  { id: 'mes2-monitor', label: 'MES MONITOR', labelVi: 'MES MONITOR', icon: <BarChart3 className="w-3.5 h-3.5" />, href: '/mes2/monitor' },
  { id: 'quality', label: 'QUALITY', labelVi: 'QUALITY', icon: <ClipboardCheck className="w-3.5 h-3.5" />, href: '/quality' },
];

const toolItems: SidebarItem[] = [
  { id: 'parts', label: 'PARTS', labelVi: 'PARTS', icon: <Package className="w-3.5 h-3.5" />, href: '/parts' },
  { id: 'bom', label: 'BOM', labelVi: 'BOM', icon: <Layers className="w-3.5 h-3.5" />, href: '/bom' },
  { id: 'purchasing', label: 'PURCHASING', labelVi: 'PURCHASING', icon: <Truck className="w-3.5 h-3.5" />, href: '/purchasing' },
  { id: 'suppliers', label: 'SUPPLIERS', labelVi: 'SUPPLIERS', icon: <Building2 className="w-3.5 h-3.5" />, href: '/suppliers' },
  { id: 'warehouses', label: 'WAREHOUSES', labelVi: 'WAREHOUSES', icon: <Warehouse className="w-3.5 h-3.5" />, href: '/warehouses' },
  { id: 'cycle-count', label: 'CYCLE COUNT', labelVi: 'CYCLE COUNT', icon: <ClipboardList className="w-3.5 h-3.5" />, href: '/inventory/cycle-count' },
  { id: 'issue', label: 'ISSUE', labelVi: 'ISSUE', icon: <PackageMinus className="w-3.5 h-3.5" />, href: '/inventory/issue' },
  { id: 'reports', label: 'REPORTS', labelVi: 'REPORTS', icon: <BarChart3 className="w-3.5 h-3.5" />, href: '/reports' },
  { id: 'data-setup', label: 'DATA SETUP', labelVi: 'DATA SETUP', icon: <Database className="w-3.5 h-3.5" />, href: '/data-setup' },
];

const utilityItems: SidebarItem[] = [
  { id: 'settings', label: 'SETTINGS', labelVi: 'SETTINGS', icon: <Settings className="w-3.5 h-3.5" />, href: '/settings' },
  { id: 'qr-carton-scanner', label: 'QR CARTON', labelVi: 'QR CARTON', icon: <ScanLine className="w-3.5 h-3.5" />, href: '/qr-carton-scanner' },
  { id: 'zalo-reminder', label: 'ZALO REMINDER', labelVi: 'NHẮC ZALO', icon: <Bell className="w-3.5 h-3.5" />, href: '/zalo-reminder' },
];

function NavItem({
  item,
  collapsed,
  language,
  isActive,
}: {
  item: SidebarItem;
  collapsed: boolean;
  language: 'en' | 'vi' | 'zh-CN';
  isActive: boolean;
}) {
  return (
    <Link
      href={item.href}
      className={cn(
        'group flex items-center transition-all relative',
        collapsed ? 'justify-center py-1.5' : 'gap-2 px-2.5 py-1.5 border-l-2',
        collapsed
          ? isActive
            ? 'bg-gray-100 dark:bg-gunmetal text-info-cyan'
            : 'text-gray-600 dark:text-mrp-text-secondary hover:bg-gray-50 dark:hover:bg-gunmetal hover:text-gray-900 dark:hover:text-mrp-text-primary'
          : isActive
            ? 'bg-gray-100 dark:bg-gunmetal border-l-info-cyan text-info-cyan'
            : 'border-l-transparent text-gray-600 dark:text-mrp-text-secondary hover:bg-gray-50 dark:hover:bg-gunmetal hover:text-gray-900 dark:hover:text-mrp-text-primary hover:border-l-gray-300 dark:hover:border-l-mrp-border'
      )}
      title={collapsed ? (language === 'vi' ? item.labelVi : item.label) : undefined}
    >
      <span className={cn('flex-shrink-0 transition-colors', isActive ? 'text-info-cyan' : 'text-gray-600 dark:text-mrp-text-muted group-hover:text-info-cyan')}>
        {item.icon}
      </span>

      {!collapsed && (
        <>
          <span className={cn('flex-1 text-[11px] font-semibold font-mono tracking-wider truncate', isActive ? 'text-gray-900 dark:text-mrp-text-primary' : 'text-gray-700 dark:text-mrp-text-secondary group-hover:text-gray-900 dark:group-hover:text-mrp-text-primary')}>
            {language === 'vi' ? item.labelVi : item.label}
          </span>

          {item.badge && (
            <span className="px-1 py-0.5 text-[9px] font-bold font-mono bg-info-cyan/10 dark:bg-info-cyan-dim text-info-cyan">
              {item.badge}
            </span>
          )}
        </>
      )}
    </Link>
  );
}

function SectionHeader({ label, collapsed }: { label: string; collapsed: boolean }) {
  if (collapsed) return null;
  return (
    <div className="px-2.5 py-1">
      <span className="text-[9px] font-semibold font-mono text-gray-400 dark:text-mrp-text-muted uppercase tracking-widest">
        {label}
      </span>
    </div>
  );
}

export interface MinimalistSidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  language?: 'en' | 'vi' | 'zh-CN';
  user?: { name: string; email: string };
}

export function MinimalistSidebar({
  collapsed = false,
  onToggle,
  language = 'vi',
}: MinimalistSidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/dashboard' || pathname.startsWith('/home/');
    return pathname === href || pathname.startsWith(href + '/');
  };

  return (
    <aside
      className={cn(
        'flex flex-col h-full transition-all duration-200',
        'bg-white dark:bg-steel-dark border-r border-gray-200 dark:border-mrp-border',
        collapsed ? 'w-12' : 'w-[220px]'
      )}
    >
      <div className={cn('flex items-center h-12 px-3 border-b border-gray-200 dark:border-mrp-border', collapsed ? 'justify-center' : 'justify-between')}>
        {!collapsed && <Logo height={28} width={100} className="h-7 w-auto" />}
        <button onClick={onToggle} className="p-1.5 transition-colors text-gray-500 dark:text-mrp-text-muted hover:text-info-cyan hover:bg-gray-100 dark:hover:bg-gunmetal" title={collapsed ? 'Expand' : 'Collapse'}>
          {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-1.5">
        <SectionHeader label={'Navigation'} collapsed={collapsed} />
        <nav className="space-y-0.5">
          {mainNavItems.map((item) => (
            <NavItem key={item.id} item={item} collapsed={collapsed} language={language} isActive={isActive(item.href)} />
          ))}
        </nav>

        <div className="h-px bg-gray-200 dark:bg-mrp-border my-2 mx-2.5" />

        <SectionHeader label={'Tools'} collapsed={collapsed} />
        <nav className="space-y-0.5">
          {toolItems.map((item) => (
            <NavItem key={item.id} item={item} collapsed={collapsed} language={language} isActive={isActive(item.href)} />
          ))}
        </nav>

        <div className="h-px bg-gray-200 dark:bg-mrp-border my-2 mx-2.5" />

        <SectionHeader label={'Utilities'} collapsed={collapsed} />
        <nav className="space-y-0.5">
          {utilityItems.map((item) => (
            <NavItem key={item.id} item={item} collapsed={collapsed} language={language} isActive={isActive(item.href)} />
          ))}
        </nav>
      </div>

      <div className="border-t border-gray-200 dark:border-mrp-border p-1.5">
        <Link href="/settings" className={cn('flex items-center py-1.5 transition-all', 'text-gray-500 dark:text-mrp-text-muted hover:bg-gray-100 dark:hover:bg-gunmetal hover:text-gray-900 dark:hover:text-mrp-text-primary', collapsed ? 'justify-center' : 'gap-2 px-2.5')} title={collapsed ? 'Settings' : undefined}>
          <Settings className="w-3.5 h-3.5" />
          {!collapsed && <span className="text-[11px] font-medium font-mono tracking-wider">{'SETTINGS'}</span>}
        </Link>
      </div>
    </aside>
  );
}

export default MinimalistSidebar;
