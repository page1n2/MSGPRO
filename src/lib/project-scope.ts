const IN_SCOPE_PREFIXES = [
  '/home',
  '/parts',
  '/bom',
  '/warehouses',
  '/inventory',
  '/purchasing',
  '/suppliers',
  '/quality',
  '/production',
  '/mes2',
  '/orders',
  '/customers',
  '/sales',
  '/reports',
  '/settings',
  '/notifications',
  '/profile',
  '/data-setup',
  '/qr-carton-scanner',
  '/zalo-reminder',
];

export function isInProjectScope(pathname: string): boolean {
  return IN_SCOPE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export const projectScopePrefixes = IN_SCOPE_PREFIXES;
