import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP Mobile',
    default: 'Mobile',
  },
  description: '\u1ee8ng d\u1ee5ng di \u0111\u1ed9ng MSG MRP - Qu\u1ea3n l\u00fd kho, qu\u00e9t m\u00e3 v\u00e0 l\u1ec7nh s\u1ea3n xu\u1ea5t',
};

export default function MobileLayout({ children }: { children: React.ReactNode }) {
  void children;
  redirect('/home');
}
