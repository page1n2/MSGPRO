import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api/with-auth';
import { logger } from '@/lib/logger';
import { WAREHOUSE_FLOW_ORDER } from '@/types';
import {
  parsePaginationParams,
  buildOffsetPaginationQuery,
  buildPaginatedResponse,
  paginatedSuccess,
  paginatedError,
} from "@/lib/pagination";

import { checkReadEndpointLimit } from '@/lib/rate-limit';
// =============================================================================
// GET - List all warehouses (sorted by material flow)
// =============================================================================

export const GET = withAuth(async (request: NextRequest, _context, _session) => {
    // Rate limiting
    const rateLimitResult = await checkReadEndpointLimit(request);
    if (rateLimitResult) return rateLimitResult;

  const startTime = Date.now();

  try {
    const params = parsePaginationParams(request);

    // Auto-bootstrap default warehouses when DB is empty
    const existingCount = await prisma.warehouse.count();
    if (existingCount === 0) {
      await prisma.warehouse.createMany({
        data: [
          { code: "WH-RECEIVING", name: "Receiving Area", type: "RECEIVING", status: "active" },
          { code: "WH-QUARANTINE", name: "Quarantine Area", type: "QUARANTINE", status: "active" },
          { code: "WH-MAIN", name: "Main Warehouse", type: "MAIN", status: "active" },
          { code: "WH-WIP", name: "WIP Warehouse", type: "WIP", status: "active" },
          { code: "WH-FG", name: "Finished Goods Warehouse", type: "FINISHED_GOODS", status: "active" },
          { code: "WH-SHIPPING", name: "Shipping Staging", type: "SHIPPING", status: "active" },
          { code: "WH-HOLD", name: "Hold Area", type: "HOLD", status: "active" },
          { code: "WH-SCRAP", name: "Scrap Area", type: "SCRAP", status: "active" },
        ],
      });
    }

    const [totalCount, warehouses] = await Promise.all([
      prisma.warehouse.count(),
      prisma.warehouse.findMany({
        ...buildOffsetPaginationQuery(params),
      }),
    ]);

    // Sort by material flow order (Receiving -> Quarantine -> Main -> WIP -> FG -> Shipping -> Hold -> Scrap)
    const sorted = warehouses.sort((a, b) => {
      const orderA = WAREHOUSE_FLOW_ORDER[a.type || 'MAIN'] ?? 99;
      const orderB = WAREHOUSE_FLOW_ORDER[b.type || 'MAIN'] ?? 99;
      return orderA - orderB;
    });

    return paginatedSuccess(
      buildPaginatedResponse(sorted, totalCount, params, startTime),
      { cacheControl: 'private, max-age=60, stale-while-revalidate=120' },
    );
  } catch (error) {
    logger.logError(error instanceof Error ? error : new Error(String(error)), { context: 'GET /api/warehouses' });
    return paginatedError('Failed to fetch warehouses', 500);
  }
});
