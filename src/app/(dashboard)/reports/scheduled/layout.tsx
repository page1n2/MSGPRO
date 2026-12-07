import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Scheduled Reports',
  description: 'Manage recurring automated reports',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
