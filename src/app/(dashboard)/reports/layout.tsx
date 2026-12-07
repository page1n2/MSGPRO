import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP',
    default: 'Reports | MSG MRP',
  },
  description: 'Production, inventory, financial, and automated reports',
};

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
