import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/api/with-auth';
import { logger } from '@/lib/logger';

type Mes2ModelSetting = {
  modelCode?: unknown;
};

function parseModelSetting(value: string): Mes2ModelSetting {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed as Mes2ModelSetting : {};
  } catch {
    return {};
  }
}

export const GET = withAuth(async (_request: NextRequest) => {
  try {
    const [products, modelSettings, workOrders] = await Promise.all([
      prisma.product.findMany({
        where: { status: 'active' },
        orderBy: { sku: 'asc' },
        select: {
          id: true,
          sku: true,
          name: true,
          bomHeaders: {
            where: { status: 'active' },
            orderBy: { effectiveDate: 'desc' },
            take: 1,
            select: { id: true, version: true },
          },
        },
      }),
      prisma.systemSetting.findMany({
        where: { key: { startsWith: 'mes2.model.' } },
        select: { key: true, value: true },
      }),
      prisma.workOrder.findMany({
        where: {
          salesOrderId: { not: null },
          status: { notIn: ['cancelled', 'completed', 'closed', 'CANCELLED', 'COMPLETED', 'CLOSED'] },
          product: { status: 'active' },
        },
        orderBy: [{ salesOrder: { orderNumber: 'asc' } }, { createdAt: 'desc' }],
        select: {
          id: true,
          woNumber: true,
          status: true,
          quantity: true,
          completedQty: true,
          salesOrder: { select: { id: true, orderNumber: true } },
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              bomHeaders: {
                where: { status: 'active' },
                orderBy: { effectiveDate: 'desc' },
                take: 1,
                select: { id: true, version: true },
              },
            },
          },
        },
      }),
    ]);

    const modelMap = new Map(
      modelSettings.map((setting) => {
        const sku = setting.key.replace(/^mes2\.model\./, '');
        const parsed = parseModelSetting(setting.value);
        const modelCode = typeof parsed.modelCode === 'string' && parsed.modelCode.trim()
          ? parsed.modelCode.trim()
          : sku;
        return [sku, modelCode];
      })
    );

    return NextResponse.json({
      success: true,
      products: products.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        modelCode: modelMap.get(product.sku) || product.sku,
        bomVersion: product.bomHeaders[0]?.version || null,
        hasBom: product.bomHeaders.length > 0,
      })),
      orders: workOrders.map((workOrder) => ({
        workOrderId: workOrder.id,
        workOrderNumber: workOrder.woNumber,
        poId: workOrder.salesOrder?.id || null,
        poNumber: workOrder.salesOrder?.orderNumber || '',
        status: workOrder.status,
        quantity: workOrder.quantity,
        completedQty: workOrder.completedQty,
        product: {
          id: workOrder.product.id,
          sku: workOrder.product.sku,
          name: workOrder.product.name,
          modelCode: modelMap.get(workOrder.product.sku) || workOrder.product.sku,
          bomVersion: workOrder.product.bomHeaders[0]?.version || null,
          hasBom: workOrder.product.bomHeaders.length > 0,
        },
      })),
    });
  } catch (error) {
    logger.logError(error, 'QR carton products API failed');
    return NextResponse.json(
      { success: false, error: 'Failed to load QR carton products' },
      { status: 500 }
    );
  }
});
