import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const product = await prisma.product.upsert({
    where: { sku: '8845-200-HPA0' },
    update: { name: 'Wall Mount HPA0', status: 'active' },
    create: {
      sku: '8845-200-HPA0',
      name: 'Wall Mount HPA0',
      description: 'High Frequency Antenna',
      status: 'active',
    },
  })

  const glueA = await prisma.part.upsert({
    where: { partNumber: 'GLUE-A' },
    update: { lotControl: true, serialControl: false, status: 'active' },
    create: {
      partNumber: 'GLUE-A',
      name: 'Potting resin A',
      category: 'Potting Material',
      unit: 'lot',
      lotControl: true,
      serialControl: false,
      status: 'active',
    },
  })
  const glueB = await prisma.part.upsert({
    where: { partNumber: 'GLUE-B' },
    update: { lotControl: true, serialControl: false, status: 'active' },
    create: {
      partNumber: 'GLUE-B',
      name: 'Potting hardener B',
      category: 'Potting Material',
      unit: 'lot',
      lotControl: true,
      serialControl: false,
      status: 'active',
    },
  })

  const bom = await prisma.bomHeader.upsert({
    where: { productId_version: { productId: product.id, version: '1593' } },
    update: { status: 'active', expiryDate: null },
    create: {
      productId: product.id,
      version: '1593',
      effectiveDate: new Date('2026-01-01T00:00:00Z'),
      status: 'active',
      notes: 'MES2 UAT potting BOM',
    },
  })

  await prisma.bomLine.upsert({
    where: { bomId_lineNumber: { bomId: bom.id, lineNumber: 10 } },
    update: { partId: glueA.id, quantity: 1 },
    create: { bomId: bom.id, lineNumber: 10, partId: glueA.id, quantity: 1 },
  })
  await prisma.bomLine.upsert({
    where: { bomId_lineNumber: { bomId: bom.id, lineNumber: 20 } },
    update: { partId: glueB.id, quantity: 1 },
    create: { bomId: bom.id, lineNumber: 20, partId: glueB.id, quantity: 1 },
  })

  const workOrder = await prisma.workOrder.upsert({
    where: { woNumber: 'PO-2836' },
    update: { productId: product.id, quantity: 300, status: 'released' },
    create: {
      woNumber: 'PO-2836',
      productId: product.id,
      quantity: 300,
      status: 'released',
      priority: 'high',
      notes: 'MES2 UAT work order',
    },
  })

  await prisma.materialAllocation.upsert({
    where: { workOrderId_partId: { workOrderId: workOrder.id, partId: glueA.id } },
    update: { requiredQty: 300, status: 'allocated' },
    create: { workOrderId: workOrder.id, partId: glueA.id, requiredQty: 300, status: 'allocated' },
  })
  await prisma.materialAllocation.upsert({
    where: { workOrderId_partId: { workOrderId: workOrder.id, partId: glueB.id } },
    update: { requiredQty: 300, status: 'allocated' },
    create: { workOrderId: workOrder.id, partId: glueB.id, requiredQty: 300, status: 'allocated' },
  })

  for (const [lotNumber, partId] of [
    ['LOT-GLUE-A-20260701', glueA.id],
    ['LOT-GLUE-B-20260701', glueB.id],
  ] as const) {
    await prisma.materialLot.upsert({
      where: { lotNumber },
      update: { partId, qtyReceived: 50, qtyOnHand: 42, status: 'AVAILABLE', expiryDate: new Date('2026-12-31T00:00:00Z') },
      create: { lotNumber, partId, qtyReceived: 50, qtyOnHand: 42, status: 'AVAILABLE', expiryDate: new Date('2026-12-31T00:00:00Z') },
    })
  }

  const serials = [
    '8845-200-HPA0.1593_PO-2836_23026297E',
    '8845-200-HPA0.1593_PO-2836_230262977',
  ]
  for (const serialNumber of serials) {
    await prisma.barcodeDefinition.upsert({
      where: { barcodeValue: serialNumber },
      update: { serialNumber, isActive: true },
      create: {
        entityType: 'SERIAL',
        entityId: workOrder.id,
        barcodeType: 'CODE128',
        barcodeValue: serialNumber,
        serialNumber,
        isActive: true,
      },
    })
  }

  await prisma.systemSetting.upsert({
    where: { key: 'mes2.recipe.8845-200-HPA0' },
    update: { value: JSON.stringify({
      trayCapacity: 18,
      pottingRounds: 3,
      waitBetweenRoundsSec: [30, 30, 30],
      glueLotAPart: 'GLUE-A',
      glueLotBPart: 'GLUE-B',
      mixRatio: '1:1',
      minWaitHours: 8,
      minWaitSeconds: 30,
    }) },
    create: {
      key: 'mes2.recipe.8845-200-HPA0',
      value: JSON.stringify({
        trayCapacity: 18,
        pottingRounds: 3,
        waitBetweenRoundsSec: [30, 30, 30],
        glueLotAPart: 'GLUE-A',
        glueLotBPart: 'GLUE-B',
        mixRatio: '1:1',
        minWaitHours: 8,
        minWaitSeconds: 30,
      }),
      updatedBy: 'mes2-uat-seed',
    },
  })

  console.log('MES2 UAT master data is ready for PO-2836')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
