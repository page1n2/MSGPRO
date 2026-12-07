'use client';

import { useSession } from 'next-auth/react';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ModernAppShell } from '@/components/layout/modern-app-shell';
import { useFeatureAnnouncement } from '@/hooks/use-feature-announcement';
import { isInProjectScope } from '@/lib/project-scope';

export function DashboardLayoutClient({ children }: { children: React.ReactNode }) {
  useFeatureAnnouncement();
  const { data: session } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isInProjectScope(pathname)) {
      router.replace('/home');
    }
  }, [pathname, router]);

  const user = session?.user
    ? {
        name: session.user.name || 'User',
        email: session.user.email || '',
        role: (session.user as { role?: string }).role || 'user',
      }
    : undefined;

  return (
    <ModernAppShell user={user}>{children}</ModernAppShell>
  );
}
