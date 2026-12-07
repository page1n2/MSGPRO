import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP',
    default: 'Customer Portal | MSG MRP',
  },
  description: 'Customer portal dashboard - Overview of orders, deliveries, invoices, and support - Cổng khách hàng MSG MRP',
};

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
