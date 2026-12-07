import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { logger } from '@/lib/logger'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'
import { decodeMaterialMappings, normalizeProcess, toManifestMaterial } from '@/lib/mes2/manifest'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { getProductionControl } from '@/lib/mes2/production-control'
import { enrichMes2Process, getDefaultMes2Processes } from '@/lib/mes2/process-catalog'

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

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!(await authorizeMes2(request))) {
    return manifestError('Unauthorized', 401, 'UNAUTHORIZED')
  }
  const requestedId = decodeURIComponent(params.id)
  const process = normalizeProcess(request.nextUrl.searchParams.get('process'))

  try {
    const workOrder = await prisma.workOrder.findFirst({
      where: {
        status: { not: 'CANCELLED' },
        OR: [{ id: requestedId }, { woNumber: requestedId }, { salesOrder: { orderNumber: requestedId } }],
      },
      select: {
        id: true,
        woNumber: true,
        status: true,
        quantity: true,
        completedQty: true,
        notes: true,
        plannedStart: true,
        plannedEnd: true,
        salesOrder: {
          select: { orderNumber: true },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            description: true,
            bomHeaders: {
              where: { status: 'active' },
              orderBy: { effectiveDate: 'desc' },
              take: 1,
              select: {
                id: true,
                version: true,
                bomLines: {
                  orderBy: { lineNumber: 'asc' },
                  select: {
                    id: true,
                    quantity: true,
                    operationSeq: true,
                    part: {
                      select: {
                        id: true,
                        partNumber: true,
                        name: true,
                        lotControl: true,
                        serialControl: true,
                        unit: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        allocations: {
          select: {
            requiredQty: true,
            part: {
              select: {
                id: true,
                partNumber: true,
                name: true,
                lotControl: true,
                serialControl: true,
                unit: true,
              },
            },
          },
        },
        operations: {
          orderBy: { operationNumber: 'asc' },
          select: { operationNumber: true, name: true, status: true },
        },
      },
    })

    if (!workOrder) {
      return manifestError('Work order not found', 404, 'WORK_ORDER_NOT_FOUND')
    }

    // Load the BOM directly. In production, the nested relation can be empty
    // when a Product was updated separately from its active BOM cache.
    const [activeBom, mappingSettings, recipeSetting, processSetting, modelSetting] = await Promise.all([
      prisma.bomHeader.findFirst({
        where: {
          productId: workOrder.product.id,
          status: 'active',
          effectiveDate: { lte: new Date() },
          OR: [{ expiryDate: null }, { expiryDate: { gte: new Date() } }],
        },
        orderBy: { effectiveDate: 'desc' },
        select: {
          id: true,
          version: true,
          bomLines: {
            orderBy: { lineNumber: 'asc' },
            select: {
              id: true,
              quantity: true,
              operationSeq: true,
              part: {
                select: {
                  id: true,
                  partNumber: true,
                  name: true,
                  lotControl: true,
                  serialControl: true,
                  unit: true,
                },
              },
            },
          },
        },
      }),
      prisma.systemSetting.findMany({
        where: { key: { startsWith: 'mes2.material.' } },
        select: { key: true, value: true },
      }),
      prisma.systemSetting.findUnique({
        where: { key: `mes2.recipe.${workOrder.product.sku}` },
        select: { value: true },
      }),
      prisma.systemSetting.findUnique({
        where: { key: `mes2.processes.${workOrder.product.sku}` },
        select: { value: true },
      }),
      prisma.systemSetting.findUnique({
        where: { key: `mes2.model.${workOrder.product.sku}` },
        select: { value: true },
      }),
    ])
    const mappings = decodeMaterialMappings(mappingSettings)
    const bomProcesses = activeBom
      ? await prisma.$queryRaw<Array<{ id: string; mesProcess: string }>>`
          SELECT id, "mesProcess" FROM bom_lines WHERE "bomId" = ${activeBom.id}
        `
      : []
    const processByLine = new Map(bomProcesses.map((row) => [row.id, row.mesProcess]))
    const materials = activeBom?.bomLines.length
      ? activeBom.bomLines
        .filter((line) => {
          const lineProcess = processByLine.get(line.id) || 'both'
          return !process || lineProcess === 'both' || lineProcess === process
        })
        .map((line) => {
          const lineProcess = processByLine.get(line.id) || 'both'
          return toManifestMaterial(line.part, line.quantity, lineProcess === 'both' ? process : lineProcess, mappings[line.part.id])
        })
      : workOrder.allocations.map((allocation) =>
          toManifestMaterial(
            allocation.part,
            workOrder.quantity > 0
              ? allocation.requiredQty / workOrder.quantity
              : allocation.requiredQty,
            process,
            mappings[allocation.part.id]
          )
        )

    const productionControl = await getProductionControl({
      sku: workOrder.product.sku,
      process,
      workOrderStatus: workOrder.status,
      bom: activeBom ?? null,
      manifestMaterials: materials,
    })

    const requiredMaterials = productionControl.requiredLotMaterials
    const requiredMaterialCodes = requiredMaterials
      .map((material) => material.materialCode)
      .filter((value): value is string => Boolean(value))
    const requiredMaterialNames = requiredMaterials
      .map((material) => material.materialName)
      .filter((value): value is string => Boolean(value))

    const inventoryLots = requiredMaterials.length
      ? await prisma.inventory.findMany({
      where: {
        lotNumber: { not: null },
        quantity: { gt: 0 },
        OR: [
          { part: { partNumber: { in: requiredMaterialCodes } } },
          ...requiredMaterialNames.map((name) => ({ part: { name: { contains: name, mode: 'insensitive' as const } } })),
          ...requiredMaterialNames.map((name) => ({ part: { description: { contains: name, mode: 'insensitive' as const } } })),
        ],
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        lotNumber: true,
        quantity: true,
        updatedAt: true,
        expiryDate: true,
        part: { select: { partNumber: true, name: true, description: true } },
        warehouse: { select: { code: true, name: true } },
      },
    })
      : []

    const orderPo = workOrder.salesOrder?.orderNumber?.trim() || ''
    const manifestModel = parseModelCode(modelSetting?.value) || workOrder.product.sku
    const normalizeText = (value?: string | null) => (value ?? '').trim().toLowerCase()
    const lotsForMaterial = (material: { materialCode?: string | null; materialName?: string | null }) => {
      const materialCode = material.materialCode ?? ''
      const materialName = normalizeText(material.materialName)
      return inventoryLots
        .filter((item) => {
          if (item.part.partNumber === materialCode) return true
          if (!materialName) return false
          const partName = normalizeText(item.part.name)
          const partDescription = normalizeText(item.part.description)
          return partName.includes(materialName) || materialName.includes(partName) || partDescription.includes(materialName)
        })
        .map((item) => ({
          lotSn: item.lotNumber ?? '',
          lot_sn: item.lotNumber ?? '',
          lotNumber: item.lotNumber ?? '',
          materialCode,
          material_code: materialCode,
          sourceMaterialCode: item.part.partNumber,
          source_material_code: item.part.partNumber,
          orderNumber: orderPo,
          order_number: orderPo,
          po: orderPo,
          qtyIssued: item.quantity,
          qtyRemaining: item.quantity,
          qty_remaining: item.quantity,
          status: 'AVAILABLE',
          receivedDate: item.updatedAt,
          received_date: item.updatedAt,
          expiryDate: item.expiryDate,
          expiry_date: item.expiryDate,
          warehouseCode: item.warehouse.code,
          warehouse_code: item.warehouse.code,
          warehouseName: item.warehouse.name,
          warehouse_name: item.warehouse.name,
        }))
    }
    const withAvailableLots = <T extends { materialCode?: string | null; materialName?: string | null }>(material: T) => {
      const availableLots = lotsForMaterial(material)
      const firstLot = availableLots[0]
      const flags = material as {
        trackLot?: boolean
        track_lot?: boolean
        trackSerial?: boolean
        track_serial?: boolean
        serialControl?: boolean
        serial_control?: boolean
      }
      const isSerialTracked = Boolean(flags.trackSerial || flags.track_serial || flags.serialControl || flags.serial_control)
      const shouldTrackLot = availableLots.length > 0 && !isSerialTracked

      return {
        ...material,
        trackLot: shouldTrackLot,
        track_lot: shouldTrackLot,
        lots: availableLots,
        availableLots,
        available_lots: availableLots,
        lotSn: firstLot?.lotSn ?? null,
        lot_sn: firstLot?.lotSn ?? null,
        lotNumber: firstLot?.lotSn ?? null,
        orderNumber: orderPo,
        order_number: orderPo,
        po: orderPo,
      }
    }
    const materialsWithLots = materials.map(withAvailableLots)
    const requiredLotMaterialsWithLots = productionControl.requiredLotMaterials.map(withAvailableLots)
    const productionControlWithLots = {
      ...productionControl,
      requiredLotMaterials: requiredLotMaterialsWithLots,
    }

    let pottingRounds = 3
    if (recipeSetting) {
      try {
        pottingRounds = (JSON.parse(recipeSetting.value) as { pottingRounds?: number }).pottingRounds ?? 3
      } catch {
        pottingRounds = 3
      }
    }
    let processes = workOrder.operations.map((operation) => enrichMes2Process({
      sequence: operation.operationNumber,
      processCode: operation.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      processName: operation.name,
      status: operation.status,
      parentProcess: process,
    }))
    if (processes.length === 0) {
      if (processSetting) {
        try {
          const configured = JSON.parse(processSetting.value) as typeof processes
          processes = configured.filter((item) => !process || item.parentProcess === process || item.parent_process === process)
        } catch {
          processes = getDefaultMes2Processes(process, pottingRounds)
        }
      } else {
        processes = getDefaultMes2Processes(process, pottingRounds)
      }
    }

    return manifestResponse({
      workOrder: workOrder.woNumber,
      work_order: workOrder.woNumber,
      orderNumber: orderPo,
      order_number: orderPo,
      po: orderPo,
      internalWorkOrder: workOrder.woNumber,
      internal_work_order: workOrder.woNumber,
      requestId: workOrder.woNumber,
      request_id: workOrder.woNumber,
      loadKey: workOrder.woNumber,
      load_key: workOrder.woNumber,
      sku: workOrder.product.sku,
      productSku: workOrder.product.sku,
      product_sku: workOrder.product.sku,
      model: manifestModel,
      modelCode: manifestModel,
      model_code: manifestModel,
      boardType: manifestModel,
      board_type: manifestModel,
      boardGroup: workOrder.product.name,
      board_group: workOrder.product.name,
      boardTypeText: workOrder.product.description,
      board_type_text: workOrder.product.description,
      firmwareVersion: activeBom?.version ?? null,
      firmware_version: activeBom?.version ?? null,
      productName: workOrder.product.name,
      product_name: workOrder.product.name,
      name: workOrder.product.name,
      product: {
        sku: workOrder.product.sku,
        model: manifestModel,
        modelCode: manifestModel,
        name: workOrder.product.name,
        productName: workOrder.product.name,
      },
      status: workOrder.status,
      targetQty: workOrder.quantity,
      target_qty: workOrder.quantity,
      completedQty: workOrder.completedQty,
      completed_qty: workOrder.completedQty,
      plannedStart: workOrder.plannedStart,
      plannedEnd: workOrder.plannedEnd,
      requestedProcess: process ?? null,
      materials: materialsWithLots,
      processes,
      ...productionControlWithLots,
      productionControl: productionControlWithLots,
      production_allowed: productionControl.productionAllowed,
      production_locked: productionControl.productionLocked,
      lock_code: productionControl.lockCode,
      lock_reason: productionControl.lockReason,
      lot_scan_required: productionControl.lotScanRequired,
      required_lot_materials: requiredLotMaterialsWithLots,
    })
  } catch (error) {
    logger.error('[MES2 Manifest] Failed to load work order', {
      requestedId,
      error: String(error),
    })
    return manifestError('Failed to load work order', 500, 'INTERNAL_ERROR')
  }
}
