import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Advanced Reports',
  description: 'Advanced reports with charts and analytics',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
