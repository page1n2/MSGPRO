import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP',
    default: 'Cổng khách hàng',
  },
  description: 'Cổng thông tin khách hàng và nhà cung cấp MSG MRP',
};

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  void children;
  redirect('/home');
}
