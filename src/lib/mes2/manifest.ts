type PartLike = {
  partNumber: string
  name: string
  lotControl: boolean
  serialControl: boolean
  unit?: string
}

export function inferComponentRole(part: PartLike): string {
  const value = `${part.partNumber} ${part.name}`.toLowerCase()
  if (/mother|main.?board|pcba.?mb/.test(value)) return 'motherboard'
  if (/antenna|pcba.?ant/.test(value)) return 'antenna'
  if (/glue.?a|resin/.test(value)) return 'glue_a'
  if (/glue.?b|hardener/.test(value)) return 'glue_b'
  if (/lens|glass/.test(value)) return 'lens'
  if (/case|housing/.test(value)) return 'housing'
  return 'component'
}

export function toManifestMaterial(
  part: PartLike,
  quantity = 1,
  processCode?: string | null,
  mapping?: {
    componentRole?: string
    processCode?: string
    pcbaPrefix?: string
    trackLot?: boolean
    trackSerial?: boolean
  }
) {
  const trackSerial = mapping?.trackSerial ?? part.serialControl
  const role = mapping?.componentRole ?? inferComponentRole(part)
  const prefix = mapping?.pcbaPrefix || (trackSerial
    ? part.partNumber.match(/[A-Za-z0-9]+/)?.[0]
    : undefined)

  return {
    materialCode: part.partNumber,
    materialName: part.name,
    componentRole: role,
    trackLot: mapping?.trackLot ?? part.lotControl,
    trackSerial,
    qtyPerUnit: quantity,
    ...(prefix ? { pcbaPrefix: prefix } : {}),
    ...(mapping?.processCode || processCode
      ? { processCode: processCode ?? mapping?.processCode }
      : {}),
  }
}

export function decodeMaterialMappings(
  settings: Array<{ key: string; value: string }>
): Record<string, Parameters<typeof toManifestMaterial>[3]> {
  return Object.fromEntries(settings.map((setting) => {
    try {
      return [setting.key.replace('mes2.material.', ''), JSON.parse(setting.value)]
    } catch {
      return [setting.key.replace('mes2.material.', ''), undefined]
    }
  }))
}

export function normalizeProcess(value: string | null): string | undefined {
  if (!value) return undefined
  const process = value.trim().toLowerCase()
  return process === 'boxbuild' || process === 'potting' ? process : undefined
}
