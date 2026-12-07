'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Factory,
  MoreHorizontal,
  ClipboardCheck,
  Layers,
  Building2,
  Settings,
  Warehouse,
  ClipboardList,
  BarChart3,
  Truck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface NavItem {
  id: string;
  label: string;
  labelVi: string;
  icon: React.ReactNode;
  href: string;
  badge?: string | number;
}

const PRIMARY_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home', labelVi: 'Home', icon: <LayoutDashboard className="w-5 h-5" />, href: '/home' },
  { id: 'orders', label: 'Orders', labelVi: 'Orders', icon: <ShoppingCart className="w-5 h-5" />, href: '/orders' },
  { id: 'inventory', label: 'Inventory', labelVi: 'Inventory', icon: <Package className="w-5 h-5" />, href: '/inventory' },
  { id: 'production', label: 'Production', labelVi: 'Production', icon: <Factory className="w-5 h-5" />, href: '/production' },
];

const MORE_ITEMS: NavItem[] = [
  { id: 'quality', label: 'Quality', labelVi: 'Quality', icon: <ClipboardCheck className="w-5 h-5" />, href: '/quality' },
  { id: 'parts', label: 'Parts', labelVi: 'Parts', icon: <Package className="w-5 h-5" />, href: '/parts' },
  { id: 'bom', label: 'BOM', labelVi: 'BOM', icon: <Layers className="w-5 h-5" />, href: '/bom' },
  { id: 'purchasing', label: 'Purchasing', labelVi: 'Purchasing', icon: <Truck className="w-5 h-5" />, href: '/purchasing' },
  { id: 'suppliers', label: 'Suppliers', labelVi: 'Suppliers', icon: <Building2 className="w-5 h-5" />, href: '/suppliers' },
  { id: 'warehouses', label: 'Warehouses', labelVi: 'Warehouses', icon: <Warehouse className="w-5 h-5" />, href: '/warehouses' },
  { id: 'cycle-count', label: 'Cycle Count', labelVi: 'Cycle Count', icon: <ClipboardList className="w-5 h-5" />, href: '/inventory/cycle-count' },
  { id: 'reports', label: 'Reports', labelVi: 'Reports', icon: <BarChart3 className="w-5 h-5" />, href: '/reports' },
  { id: 'settings', label: 'Settings', labelVi: 'Settings', icon: <Settings className="w-5 h-5" />, href: '/settings' },
];

function NavButton({ item, isActive, language, onClick }: { item: NavItem; isActive: boolean; language: 'en' | 'vi' | 'zh-CN'; onClick?: () => void; }) {
  const content = (
    <div className={cn('flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[56px]', 'transition-colors duration-200', isActive ? 'text-info-cyan' : 'text-gray-500 dark:text-mrp-text-muted')}>
      <span className={cn('transition-transform duration-200', isActive && 'scale-110')}>{item.icon}</span>
      <span className={cn('text-[10px] font-medium truncate max-w-[60px]', isActive ? 'text-info-cyan' : 'text-gray-600 dark:text-mrp-text-secondary')}>
        {language === 'vi' ? item.labelVi : item.label}
      </span>
      {item.badge && <span className="absolute -top-1 -right-1 w-4 h-4 flex items-center justify-center text-[9px] font-bold bg-info-cyan text-white rounded-full">{item.badge}</span>}
    </div>
  );

  if (onClick) {
    return <button onClick={onClick} className="relative flex-1 flex items-center justify-center touch-manipulation active:scale-95 transition-transform">{content}</button>;
  }

  return <Link href={item.href} className="relative flex-1 flex items-center justify-center touch-manipulation active:scale-95 transition-transform">{content}</Link>;
}

function MoreDrawer({ isOpen, onClose, language, isActive }: { isOpen: boolean; onClose: () => void; language: 'en' | 'vi' | 'zh-CN'; isActive: (href: string) => boolean; }) {
  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-40 animate-in fade-in duration-200" onClick={onClose} />
      <div className="fixed inset-x-0 bottom-0 z-50 animate-in slide-in-from-bottom duration-300">
        <div className="bg-white dark:bg-steel-dark rounded-t-2xl shadow-2xl max-h-[70vh] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-mrp-border">
            <span className="text-sm font-semibold text-gray-900 dark:text-mrp-text-primary">{'More Options'}</span>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gunmetal transition-colors touch-manipulation" aria-label="Close">
              <X className="w-5 h-5 text-gray-500 dark:text-mrp-text-muted" />
            </button>
          </div>

          <div className="overflow-y-auto p-2 pb-safe">
            <div className="grid grid-cols-4 gap-1">
              {MORE_ITEMS.map((item) => (
                <Link key={item.id} href={item.href} onClick={onClose} className={cn('flex flex-col items-center justify-center gap-1 p-3 rounded-lg', 'transition-colors touch-manipulation active:scale-95', isActive(item.href) ? 'bg-info-cyan/10 text-info-cyan' : 'text-gray-600 dark:text-mrp-text-secondary hover:bg-gray-100 dark:hover:bg-gunmetal')}>
                  {item.icon}
                  <span className="text-[10px] font-medium text-center leading-tight">{language === 'vi' ? item.labelVi : item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export interface MobileNavProps { language?: 'en' | 'vi' | 'zh-CN'; }

export function MobileNav({ language = 'vi' }: MobileNavProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/dashboard' || pathname.startsWith('/home/');
    return pathname === href || pathname.startsWith(href + '/');
  };

  const isMoreActive = MORE_ITEMS.some((item) => isActive(item.href));

  return (
    <>
      <nav className={cn('fixed inset-x-0 bottom-0 z-30', 'bg-white dark:bg-steel-dark', 'border-t border-gray-200 dark:border-mrp-border', 'pb-safe', 'md:hidden')}>
        <div className="flex items-stretch h-14">
          {PRIMARY_ITEMS.map((item) => <NavButton key={item.id} item={item} isActive={isActive(item.href)} language={language} />)}
          <NavButton item={{ id: 'more', label: 'More', labelVi: 'More', icon: <MoreHorizontal className="w-5 h-5" />, href: '#' }} isActive={isMoreActive || moreOpen} language={language} onClick={() => setMoreOpen(true)} />
        </div>
      </nav>
      <MoreDrawer isOpen={moreOpen} onClose={() => setMoreOpen(false)} language={language} isActive={isActive} />
    </>
  );
}

export default MobileNav;
