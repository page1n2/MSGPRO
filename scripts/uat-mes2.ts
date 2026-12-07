const baseUrl = process.env.MES2_UAT_BASE_URL ?? 'http://localhost:3006'
const apiKey = process.env.MES2_API_KEY

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(apiKey ? { 'x-mes2-api-key': apiKey } : {}),
      ...init?.headers,
    },
  })
  const body = await response.json() as T
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status} ${JSON.stringify(body)}`)
  return body
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

async function main() {
  const orders = await request<any>('/api/v1.0/manifest/orders')
  assert(orders.success && orders.data.orders.some((item: any) => item.order_number === 'PO-2836'), 'PO-2836 missing')

  const workOrder = await request<any>('/api/v1.0/manifest/work-orders/PO-2836?process=potting')
  assert(workOrder.data.workOrder === 'PO-2836', 'Work order contract failed')

  const materials = await request<any>('/api/v1.0/manifest/materials?po=PO-2836&board_type=8845-200-HPA0&firmware=1593')
  assert(materials.data.materials.length === 2, 'BOM contract failed')

  const recipes = await request<any>('/api/v1.0/manifest/recipes?board_type=8845-200-HPA0&process=potting')
  assert(recipes.data.recipes[0].pottingRounds === 3, 'Recipe contract failed')

  const lot = await request<any>('/api/v1.0/manifest/lots/validate?lot_sn=LOT-GLUE-A-20260701&material_code=GLUE-A&po=PO-2836')
  assert(lot.data.valid === true, 'LOT validation failed')

  const trayId = `PTRAY-UAT-${Date.now()}`
  const serials = [
    '8845-200-HPA0.1593_PO-2836_23026297E',
    '8845-200-HPA0.1593_PO-2836_230262977',
  ]
  const items = serials.map((scanResult, index) => ({
    slot: String(index + 1),
    scanResult,
    processResult: 'Pass',
    trayId,
    components: [
      { partNumber: 'GLUE-A', lotSn: 'LOT-GLUE-A-20260701', processResult: 'Pass' },
      { partNumber: 'GLUE-B', lotSn: 'LOT-GLUE-B-20260701', processResult: 'Pass' },
    ],
  }))
  const common = {
    worker: 'MES2-UAT',
    timestamp: new Date().toISOString(),
    trayId,
    scanResult: trayId,
    orderNumber: 'PO-2836',
    partNumber: '8845-200-HPA0',
    processResult: 'Pass',
    glueLots: [
      { lotNumber: 'LOT-GLUE-A-20260701' },
      { lotNumber: 'LOT-GLUE-B-20260701' },
    ],
    items,
  }
  const push = (parameters: Record<string, unknown>) => request<any>('/api/v2.0/station/push', {
    method: 'POST',
    body: JSON.stringify({ station: 'msg-work-station', stationId: 'UAT-STATION', parameters }),
  })

  const statuses: string[] = []
  statuses.push((await push({
    ...common,
    line: 'potting_tray',
    action: 'print_confirm',
    pottingRounds: 3,
    waitBetweenRoundsSec: [30, 30, 30],
  })).data.processStatus)
  for (const pottingTime of [1, 2, 3]) {
    statuses.push((await push({ ...common, line: 'potting', action: 'confirm', pottingTime })).data.processStatus)
  }
  statuses.push((await push({ ...common, line: 'potting_outcheck', action: 'confirm', productSns: serials })).data.processStatus)
  assert(statuses.every((status) => status === 'G'), `Station flow failed: ${statuses.join(',')}`)

  console.log(`MES2 UAT passed: ${trayId} [${statuses.join(',')}]`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
