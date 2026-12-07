import { prisma } from '@/lib/prisma'
import { decodeMaterialMappings, toManifestMaterial } from '@/lib/mes2/manifest'

export type MesProductionControl = {
  productionAllowed: boolean
  productionLocked: boolean
  lockCode: string | null
  lockReason: string | null
  lotScanRequired: boolean
  requiredLotMaterials: Array<{
    materialCode: string
    materialName: string
    qtyPerUnit: number
    processCode?: string
  }>
}

export async function getProductionControl(input: {
  sku: string
  process?: string
  workOrderStatus?: string
  bom?: {
    id: string
    bomLines: Array<{
      id: string
      quantity: number
      part: {
        id: string
        partNumber: string
        name: string
        lotControl: boolean
        serialControl: boolean
        unit?: string
      }
    }>
  } | null
  manifestMaterials?: Array<{
    materialCode: string
    materialName: string
    trackLot: boolean
    qtyPerUnit: number
    processCode?: string
  }>
}): Promise<MesProductionControl> {
  const process = input.process || 'boxbuild'
  const lockSetting = await prisma.systemSetting.findUnique({
    where: { key: `mes2.productionLock.${input.sku}.${process}` },
    select: { value: true },
  })

  let manualLock: { locked?: boolean; reason?: string } = {}
  try {
    manualLock = lockSetting ? JSON.parse(lockSetting.value) : {}
  } catch {
    manualLock = { locked: true, reason: 'Cấu hình khóa sản xuất không hợp lệ' }
  }

  if (!input.bom) {
    return {
      productionAllowed: false,
      productionLocked: true,
      lockCode: 'ACTIVE_BOM_NOT_FOUND',
      lockReason: 'Model chưa có BOM active',
      lotScanRequired: false,
      requiredLotMaterials: [],
    }
  }

  let manifestMaterials = input.manifestMaterials
  if (!manifestMaterials) {
    const [lineProcesses, mappingSettings] = await Promise.all([
      prisma.$queryRaw<Array<{ id: string; mesProcess: string }>>`
        SELECT id, "mesProcess" FROM bom_lines WHERE "bomId" = ${input.bom.id}
      `,
      prisma.systemSetting.findMany({
        where: { key: { startsWith: 'mes2.material.' } },
        select: { key: true, value: true },
      }),
    ])
    const processByLine = new Map(lineProcesses.map((line) => [line.id, line.mesProcess]))
    const mappings = decodeMaterialMappings(mappingSettings)
    manifestMaterials = input.bom.bomLines
      .filter((line) => {
        const lineProcess = processByLine.get(line.id) || 'both'
        return lineProcess === 'both' || lineProcess === process
      })
      .map((line) => {
        const lineProcess = processByLine.get(line.id) || 'both'
        return toManifestMaterial(
          line.part,
          line.quantity,
          lineProcess === 'both' ? process : lineProcess,
          mappings[line.part.id]
        )
      })
  }
  const requiredLotMaterials = manifestMaterials
    .filter((material) => material.trackLot)
    .map((material) => ({
      materialCode: material.materialCode,
      materialName: material.materialName,
      qtyPerUnit: material.qtyPerUnit,
      ...(material.processCode ? { processCode: material.processCode } : {}),
    }))

  const status = input.workOrderStatus?.toLowerCase()
  const statusLocked = Boolean(status && ['completed', 'cancelled', 'closed', 'on_hold'].includes(status))
  const productionLocked = Boolean(manualLock.locked) || statusLocked
  const lockCode = manualLock.locked
    ? 'MANUALLY_LOCKED'
    : statusLocked
      ? 'WORK_ORDER_NOT_PRODUCIBLE'
      : null
  const lockReason = manualLock.locked
    ? manualLock.reason || 'Sản xuất đã bị khóa trên web'
    : statusLocked
      ? `Trạng thái Work Order không cho phép sản xuất: ${input.workOrderStatus}`
      : null

  return {
    productionAllowed: !productionLocked,
    productionLocked,
    lockCode,
    lockReason,
    lotScanRequired: requiredLotMaterials.length > 0,
    requiredLotMaterials,
  }
}
