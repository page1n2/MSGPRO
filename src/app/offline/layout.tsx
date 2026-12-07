import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Ngoại tuyến',
  description: 'Bạn đang ngoại tuyến - Kiểm tra kết nối mạng',
};

export default function OfflineLayout({ children }: { children: React.ReactNode }) {
  void children;
  redirect('/home');
}
