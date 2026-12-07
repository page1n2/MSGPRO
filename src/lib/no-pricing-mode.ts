/**
 * Global switch to hide all pricing/cost information from UI and API routes.
 * Default is enabled for this project unless explicitly set to "false".
 */
const NO_PRICING_MODE = (process.env.NEXT_PUBLIC_NO_PRICING_MODE ?? 'true') !== 'false';

export function isNoPricingMode(): boolean {
  return NO_PRICING_MODE;
}

export function maskCurrencyValue(): string {
  return 'Ẩn giá';
}

export const PRICING_ROUTE_PREFIXES = [
  '/finance',
  '/costing',
  '/cost-optimization',
  '/sales/pricing-rules',
  '/sales/quotations',
  '/supplier/invoices',
  '/api/finance',
  '/api/cost-optimization',
  '/api/pricing-rules',
];

export function isPricingRoute(pathname: string): boolean {
  return PRICING_ROUTE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
