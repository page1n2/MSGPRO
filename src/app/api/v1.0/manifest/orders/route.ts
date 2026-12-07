import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { manifestResponse } from '@/lib/mes2/contracts'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'


function parseModelCode(value?: string | null) {
  if (!value) return ''
  try {
    const parsed = JSON.parse(value) as { modelCode?: unknown }
    return String(parsed.modelCode || '').trim()
  } catch {
    return ''
  }
}

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) {
    return manifestResponse({}, 'Unauthorized', 401)
  }
  try {
    const workOrders = await prisma.workOrder.findMany({
      where: { salesOrderId: { not: null }, status: { notIn: ['cancelled', 'completed', 'CANCELLED', 'COMPLETED', 'closed', 'CLOSED'] } },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        id: true,
        woNumber: true,
        status: true,
        quantity: true,
        completedQty: true,
        plannedStart: true,
        plannedEnd: true,
        updatedAt: true,
        salesOrder: {
          select: { orderNumber: true },
        },
        product: {
          select: {
            sku: true,
            name: true,
            description: true,
            bomHeaders: {
              where: { status: 'active' },
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: { version: true },
            },
          },
        },
      },
    })

    const modelSettings = await prisma.systemSetting.findMany({
      where: { key: { startsWith: 'mes2.model.' } },
      select: { key: true, value: true },
    })
    const modelBySku = new Map(modelSettings.map((setting) => [
      setting.key.replace('mes2.model.', ''),
      parseModelCode(setting.value),
    ]))

    return manifestResponse({
      synced_at: new Date().toISOString(),
      orders: workOrders.map((wo) => {
        const poNumber = wo.salesOrder?.orderNumber ?? null
        const sku = wo.product.sku
        const model = modelBySku.get(sku) || sku
        const productName = wo.product.name
        const firmwareVersion = wo.product.bomHeaders[0]?.version ?? null

        return {
          id: wo.id,
          requestId: wo.woNumber,
          request_id: wo.woNumber,
          loadKey: wo.woNumber,
          load_key: wo.woNumber,
          orderNumber: poNumber ?? wo.woNumber,
          order_number: poNumber ?? wo.woNumber,
          poNumber,
          po_number: poNumber,
          po: poNumber,
          workOrderNumber: wo.woNumber,
          work_order_number: wo.woNumber,
          sku,
          productSku: sku,
          product_sku: sku,
          model,
          modelCode: model,
          model_code: model,
          boardType: model,
          board_type: model,
          boardGroup: productName,
          board_group: productName,
          productName,
          product_name: productName,
          name: productName,
          firmwareVersion,
          firmware_version: firmwareVersion,
          description: wo.product.description,
          status: wo.status,
          targetQty: wo.quantity,
          target_qty: wo.quantity,
          completedQty: wo.completedQty,
          completed_qty: wo.completedQty,
          plannedStart: wo.plannedStart,
          planned_start: wo.plannedStart,
          plannedEnd: wo.plannedEnd,
          planned_end: wo.plannedEnd,
          updatedAt: wo.updatedAt,
          updated_at: wo.updatedAt,
          product: {
            sku,
            model,
            modelCode: model,
            name: productName,
            productName,
          },
        }
      }),
    })
  } catch (error) {
    logger.error('[MES2 Manifest] Failed to load orders', { error: String(error) })
    return manifestResponse({ orders: [] }, 'Failed to load orders', 500)
  }
}
