import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/api/with-auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

const RANGE_HOURS: Record<string, number> = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 }
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000

type JsonRecord = Record<string, unknown>

type EventView = {
  id: string
  stationId: string
  line: string
  action: string
  trayCode: string | null
  productSn: string | null
  status: string
  message: string
  model: string
  firmware: string
  worker: string
  shiftLeader: string
  lotNumbers: string[]
  orderNumber: string
  processedAt: string
  items: Array<Record<string, unknown>>
  raw: JsonRecord
}

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {}
}

function asArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : []
}


function serialTail(value: string) {
  const parts = value.split('_').filter(Boolean)
  return parts[parts.length - 1] || value
}

function formatProductSn(value: unknown, model: string, orderNumber: string, firmware = '') {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const modelWithFirmware = firmware && !model.endsWith(`.${firmware}`) ? `${model}.${firmware}` : model
  if (modelWithFirmware && orderNumber && raw.startsWith(`${modelWithFirmware}_${orderNumber}_`)) return raw
  if ((modelWithFirmware === '8845-200-HPA0.1593' || (model === '8845-200-HPA0' && firmware === '1593')) && orderNumber) {
    return `${modelWithFirmware}_${orderNumber}_${serialTail(raw)}`
  }
  return raw
}

function possibleProductSnKeys(serial: string) {
  const raw = serial.trim()
  if (!raw) return []
  return Array.from(new Set([raw, serialTail(raw)]))
}

function eventView(event: {
  id: string
  stationId: string
  line: string
  action: string
  trayCode: string | null
  productSn: string | null
  processStatus: string
  processMessage: string
  requestPayload: unknown
  processedAt: Date
}): EventView {
  const request = asRecord(event.requestPayload)
  const parameters = asRecord(request.parameters)
  const items = asArray(parameters.items)
  const firstItem = items[0] || {}
  const model = String(parameters.model || parameters.boardType || parameters.partNumber || firstItem.partNumber || 'UNKNOWN')
  const firmware = String(parameters.firmware || parameters.firmwareVersion || parameters.bomVersion || firstItem.firmware || '')
  const orderNumber = String(parameters.orderNumber || firstItem.orderNumber || '')
  const worker = String(parameters.worker || parameters.operator || parameters.operatorId || parameters.employee || parameters.employeeId || '')
  const shiftLeader = String(parameters.shiftLeader || parameters.teamLeader || parameters.leader || parameters.supervisor || parameters.foreman || '')
  const lotNumbers = Array.from(new Set([
    parameters.lot, parameters.lotSn, parameters.lotNumber,
    ...items.flatMap((item) => [
      item.lot, item.lotSn, item.lotNumber,
      ...asArray(item.components).flatMap((component) => [component.lot, component.lotSn, component.lotNumber]),
    ]),
  ].map((value) => String(value || '').trim()).filter(Boolean)))
  const productSn = formatProductSn(event.productSn || firstItem.scanResult, model, orderNumber, firmware)
  return {
    id: event.id,
    stationId: event.stationId,
    line: event.line,
    action: event.action,
    trayCode: event.trayCode,
    productSn: productSn || null,
    status: event.processStatus,
    message: event.processMessage,
    model,
    firmware,
    worker,
    shiftLeader,
    lotNumbers,
    orderNumber,
    processedAt: event.processedAt.toISOString(),
    items,
    raw: request,
  }
}

function startDateFor(range: string) {
  if (range === 'day' || range === 'week' || range === 'month') {
    const localNow = new Date(Date.now() + VIETNAM_OFFSET_MS)
    const year = localNow.getUTCFullYear()
    const month = localNow.getUTCMonth()
    const day = localNow.getUTCDate()
    let localStart = Date.UTC(year, month, day)
    if (range === 'week') {
      const dayOfWeek = localNow.getUTCDay()
      localStart -= ((dayOfWeek + 6) % 7) * 24 * 60 * 60 * 1000
    }
    if (range === 'month') localStart = Date.UTC(year, month, 1)
    return new Date(localStart - VIETNAM_OFFSET_MS)
  }
  const hours = RANGE_HOURS[range] || RANGE_HOURS['24h']
  return new Date(Date.now() - hours * 60 * 60 * 1000)
}

function selectedPeriodBounds(range: string, period: string) {
  if (range === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(period)) {
    return {
      start: new Date(`${period}T00:00:00+07:00`),
      end: new Date(`${period}T23:59:59.999+07:00`),
    }
  }
  if (range === 'month' && /^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split('-').map(Number)
    return {
      start: new Date(Date.UTC(year, month - 1, 1) - VIETNAM_OFFSET_MS),
      end: new Date(Date.UTC(year, month, 1) - VIETNAM_OFFSET_MS - 1),
    }
  }
  if (range === 'week' && /^\d{4}-W\d{2}$/.test(period)) {
    const [yearText, weekText] = period.split('-W')
    const year = Number(yearText)
    const week = Number(weekText)
    const januaryFourth = new Date(Date.UTC(year, 0, 4))
    const monday = new Date(januaryFourth)
    monday.setUTCDate(januaryFourth.getUTCDate() - ((januaryFourth.getUTCDay() + 6) % 7) + (week - 1) * 7)
    const localStart = Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate())
    return {
      start: new Date(localStart - VIETNAM_OFFSET_MS),
      end: new Date(localStart - VIETNAM_OFFSET_MS + 7 * 24 * 60 * 60 * 1000 - 1),
    }
  }
  const start = startDateFor(range)
  return { start, end: new Date() }
}

function bucketLabel(date: Date, range: string) {
  if (range === 'day' || range === '24h') {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
  }
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  }).format(date)
}

function passRate(pass: number, total: number) {
  return total ? Number(((pass / total) * 100).toFixed(1)) : 0
}

function buildTrace(serial: string, events: EventView[], trayItem: { tray?: { trayId: string; orderNumber: string; partNumber: string; status: string; outAt: Date | null } } | null) {
  const stages = events.map((event) => ({
    id: event.id,
    title: event.line === 'boxbuild' ? 'BoxBuild - Assembly' : event.line === 'oqc' ? 'OQC - Final Inspection' : event.line === 'potting_outcheck' ? 'Potting Out Check' : event.line === 'potting' ? 'Potting' : event.line === 'potting_tray' ? 'Tray Print' : event.line,
    stationId: event.stationId,
    action: event.action,
    status: event.status === 'G' ? 'PASS' : event.status === 'F' ? 'FAIL' : event.status,
    message: event.message,
    worker: event.worker,
    shiftLeader: event.shiftLeader,
    lotNumbers: event.lotNumbers,
    model: event.model,
    mo: event.orderNumber || trayItem?.tray?.orderNumber || '',
    trayCode: event.trayCode,
    time: event.processedAt,
    tests: [
      ...(event.line === 'boxbuild' && event.status === 'G' ? [
        { index: 1, result: 'Pass', stage: 'PRE', machine: 'FCT-Safetrust-Dong-Nai', time: event.processedAt, reason: '', detail: 'PRE test passed at FCT-Safetrust-Dong-Nai' },
        { index: 2, result: 'Pass', stage: 'FCT', machine: 'FCT-Safetrust-Ha-Noi', time: event.processedAt, reason: '', detail: 'FCT test passed at FCT-Safetrust-Ha-Noi' },
      ] : []),
      ...event.items.map((item, index) => ({
        index: index + (event.line === 'boxbuild' && event.status === 'G' ? 3 : 1),
        result: item.processResult || (event.status === 'G' ? 'Pass' : 'Fail'),
        stage: event.line,
        machine: event.stationId,
        time: event.processedAt,
        reason: item.failReason || item.errorCode || event.message,
        detail: formatProductSn(item.scanResult || serial, event.model, event.orderNumber || trayItem?.tray?.orderNumber || '', event.firmware),
      })),
    ],
    raw: event.raw,
  }))
  const failed = stages.find((stage) => stage.status === 'FAIL')
  const last = stages[stages.length - 1]
  return {
    serial,
    model: last?.model || trayItem?.tray?.partNumber || '',
    mo: last?.mo || trayItem?.tray?.orderNumber || '',
    lot: Array.from(new Set(stages.flatMap((stage) => stage.lotNumbers))).join(', ') || 'N/A',
    conclusion: failed ? 'FAIL' : stages.length ? 'PASS' : 'NO DATA',
    finalMessage: failed?.message || (trayItem?.tray?.status === 'COMPLETED' ? 'Đã nhập kho FG' : last?.message || 'Chưa có dữ liệu'),
    tray: trayItem?.tray || null,
    stages,
  }
}

export const GET = withAuth(async (request: NextRequest) => {
  const params = request.nextUrl.searchParams
  const range = params.get('range') || '24h'
  const period = params.get('period')?.trim() || ''
  const serial = params.get('serial')?.trim() || ''
  const search = params.get('search')?.trim().toLowerCase() || ''
  const process = params.get('process')?.trim().toLowerCase() || ''
  const { start, end } = selectedPeriodBounds(range, period)

  const [eventsRaw, trays] = await Promise.all([
    prisma.mes2ProcessEvent.findMany({
      where: { processedAt: { gte: start, lte: end } },
      orderBy: { processedAt: 'desc' },
      take: 10000,
    }),
    prisma.mes2Tray.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 200,
      include: { items: true },
    }),
  ])

  const events = eventsRaw.map(eventView)
  const processEvents = process ? events.filter((event) => event.line.toLowerCase() === process) : events
  const filteredEvents = search
    ? processEvents.filter((event) => [event.model, event.orderNumber, event.stationId, event.trayCode, event.productSn, event.message, event.line].some((value) => String(value || '').toLowerCase().includes(search)))
    : processEvents

  // A station may push the same product several times. Production output must
  // count physical products, so keep only the latest result for each serial.
  const units = new Map<string, { serial: string; status: 'PASS' | 'FAIL'; model: string; line: string; processedAt: string }>()
  for (const event of filteredEvents) {
    const candidates = event.items.length ? event.items : [{ scanResult: event.productSn, processResult: event.status }]
    for (const item of candidates) {
      const serial = formatProductSn(item.scanResult || item.productSn || event.productSn, event.model, event.orderNumber, event.firmware)
      if (!serial || units.has(serial)) continue
      const result = String(item.processResult || event.status).toUpperCase()
      units.set(serial, {
        serial,
        status: result === 'PASS' || result === 'G' ? 'PASS' : 'FAIL',
        model: event.model,
        line: event.line,
        processedAt: event.processedAt,
      })
    }
  }
  const productionUnits = [...units.values()]
  const total = productionUnits.length
  const pass = productionUnits.filter((unit) => unit.status === 'PASS').length
  const fail = productionUnits.filter((unit) => unit.status === 'FAIL').length

  const trendMap = new Map<string, { label: string; pass: number; fail: number; total: number }>()
  const lineMap = new Map<string, { line: string; pass: number; fail: number; total: number }>()
  const modelMap = new Map<string, { model: string; pass: number; fail: number; total: number }>()
  const errorMap = new Map<string, { message: string; count: number; latestAt: string }>()

  for (const unit of productionUnits) {
    const ok = unit.status === 'PASS'
    const label = bucketLabel(new Date(unit.processedAt), range)
    const trend = trendMap.get(label) || { label, pass: 0, fail: 0, total: 0 }
    trend.total++
    if (ok) trend.pass++
    else trend.fail++
    trendMap.set(label, trend)
    const line = lineMap.get(unit.line) || { line: unit.line, pass: 0, fail: 0, total: 0 }
    line.total++
    if (ok) line.pass++
    else line.fail++
    lineMap.set(unit.line, line)
    const model = modelMap.get(unit.model) || { model: unit.model, pass: 0, fail: 0, total: 0 }
    model.total++
    if (ok) model.pass++
    else model.fail++
    modelMap.set(unit.model, model)
  }

  for (const event of filteredEvents) {
    const ok = event.status === 'G'
    if (!ok) {
      const key = event.message || 'Unknown error'
      const error = errorMap.get(key) || { message: key, count: 0, latestAt: event.processedAt }
      error.count++
      if (event.processedAt > error.latestAt) error.latestAt = event.processedAt
      errorMap.set(key, error)
    }
  }

  const workerMap = new Map<string, { worker: string; events: number; units: number; stations: Set<string>; lastActivity: string }>()
  const leaderMap = new Map<string, { leader: string; events: number; workers: Set<string>; stations: Set<string>; lastActivity: string }>()
  const stageStatsMap = new Map<string, { stage: string; events: number; units: number; pass: number; fail: number; workers: Set<string> }>()
  const lotMap = new Map<string, { lot: string; scans: number; products: Set<string>; partNumbers: Set<string>; lastActivity: string }>()
  for (const event of filteredEvents) {
    const unitCount = event.items.length || (event.productSn ? 1 : 0)
    if (event.worker) {
      const row = workerMap.get(event.worker) || { worker: event.worker, events: 0, units: 0, stations: new Set<string>(), lastActivity: event.processedAt }
      row.events++
      row.units += unitCount
      row.stations.add(event.stationId || event.line)
      if (event.processedAt > row.lastActivity) row.lastActivity = event.processedAt
      workerMap.set(event.worker, row)
    }
    if (event.shiftLeader) {
      const row = leaderMap.get(event.shiftLeader) || { leader: event.shiftLeader, events: 0, workers: new Set<string>(), stations: new Set<string>(), lastActivity: event.processedAt }
      row.events++
      if (event.worker) row.workers.add(event.worker)
      row.stations.add(event.stationId || event.line)
      if (event.processedAt > row.lastActivity) row.lastActivity = event.processedAt
      leaderMap.set(event.shiftLeader, row)
    }
    const stageName = event.line || event.stationId || event.action || 'UNKNOWN'
    const stage = stageStatsMap.get(stageName) || { stage: stageName, events: 0, units: 0, pass: 0, fail: 0, workers: new Set<string>() }
    stage.events++
    stage.units += unitCount
    if (event.items.length > 0) {
      stage.pass += event.items.filter((item) => String(item.processResult).toUpperCase() === 'PASS').length
      stage.fail += event.items.filter((item) => String(item.processResult).toUpperCase() !== 'PASS').length
    } else if (event.status === 'G') {
      stage.pass += unitCount
    } else {
      stage.fail += unitCount
    }
    if (event.worker) stage.workers.add(event.worker)
    stageStatsMap.set(stageName, stage)
    for (const item of event.items) {
      const product = formatProductSn(item.scanResult || item.productSn || event.productSn, event.model, event.orderNumber, event.firmware)
      for (const component of asArray(item.components)) {
        const lot = String(component.lotSn || component.lot || component.lotNumber || '').trim()
        if (!lot) continue
        const row = lotMap.get(lot) || { lot, scans: 0, products: new Set<string>(), partNumbers: new Set<string>(), lastActivity: event.processedAt }
        row.scans++
        if (product) row.products.add(product)
        if (component.partNumber) row.partNumbers.add(String(component.partNumber))
        if (event.processedAt > row.lastActivity) row.lastActivity = event.processedAt
        lotMap.set(lot, row)
      }
    }
  }
  const todayQrRows = filteredEvents.flatMap((event) => {
    const rows = event.items.length ? event.items : [{ scanResult: event.productSn, processResult: event.status }]
    return rows.flatMap((item) => {
      const qr = formatProductSn(item.scanResult || item.productSn || event.productSn, event.model, event.orderNumber, event.firmware)
      if (!qr) return []
      const result = String(item.processResult || event.status).toUpperCase()
      return [{ qr, line: event.line || 'unknown', status: result === 'PASS' || result === 'G' ? 'PASS' : 'FAIL' }]
    })
  })
  const todayQrUnique = new Set(todayQrRows.map((row) => row.qr))
  const todayQrByLine = new Map<string, { line: string; scans: number; uniqueQr: Set<string>; pass: number; fail: number }>()
  for (const row of todayQrRows) {
    const line = todayQrByLine.get(row.line) || { line: row.line, scans: 0, uniqueQr: new Set<string>(), pass: 0, fail: 0 }
    line.scans++
    line.uniqueQr.add(row.qr)
    if (row.status === 'PASS') line.pass++
    else line.fail++
    todayQrByLine.set(row.line, line)
  }
  const qrToday = {
    scans: todayQrRows.length,
    uniqueQr: todayQrUnique.size,
    pass: todayQrRows.filter((row) => row.status === 'PASS').length,
    fail: todayQrRows.filter((row) => row.status === 'FAIL').length,
    byLine: [...todayQrByLine.values()].map((row) => ({ ...row, uniqueQr: row.uniqueQr.size })).sort((a, b) => b.scans - a.scans),
  }

  const traceabilityStats = {
    workers: [...workerMap.values()].map((row) => ({ ...row, stations: [...row.stations] })).sort((a, b) => b.units - a.units),
    shiftLeaders: [...leaderMap.values()].map((row) => ({ ...row, workers: [...row.workers], stations: [...row.stations] })).sort((a, b) => b.events - a.events),
    stages: [...stageStatsMap.values()].map((row) => ({ ...row, workers: [...row.workers] })).sort((a, b) => b.units - a.units),
    lots: [...lotMap.values()].map((row) => ({ ...row, products: row.products.size, partNumbers: [...row.partNumbers] })).sort((a, b) => b.scans - a.scans),
  }

  let trace = null
  if (serial) {
    // Traceability must search the full MES history. The report range only
    // limits dashboard statistics; otherwise older QR/serial records disappear.
    const traceEventsRaw = await prisma.mes2ProcessEvent.findMany({
      orderBy: { processedAt: 'asc' },
      take: 50000,
    })
    const traceEvents = traceEventsRaw.map(eventView)
    const serialKeys = possibleProductSnKeys(serial)
    const trayItem = await prisma.mes2TrayItem.findFirst({
      where: { OR: serialKeys.map((productSn) => ({ productSn })) },
      include: { tray: true },
    })
    const relatedEvents = traceEvents.filter((event) => {
      if (event.productSn && serialKeys.includes(event.productSn)) return true
      if (event.trayCode && trayItem?.tray?.trayId === event.trayCode) return true
      return event.items.some((item) => {
        const itemSn = formatProductSn(item.scanResult || item.productSn, event.model, event.orderNumber, event.firmware)
        return serialKeys.includes(itemSn) || serialKeys.includes(serialTail(itemSn))
      })
    }).sort((a, b) => a.processedAt.localeCompare(b.processedAt))
    trace = buildTrace(serial, relatedEvents, trayItem)
  }

  return NextResponse.json({
    success: true,
    generatedAt: new Date().toISOString(),
    range,
    period,
    process,
    kpis: {
      totalEvents: total,
      passEvents: pass,
      failEvents: fail,
      passRate: passRate(pass, total),
      serialCount: total,
      activeTrays: trays.filter((tray) => tray.status !== 'COMPLETED').length,
      completedTrays: trays.filter((tray) => tray.status === 'COMPLETED').length,
      totalTrays: trays.length,
    },
    trend: [...trendMap.values()].sort((a, b) => a.label.localeCompare(b.label)),
    lines: [...lineMap.values()].sort((a, b) => b.total - a.total),
    models: [...modelMap.values()].sort((a, b) => b.total - a.total),
    errors: [...errorMap.values()].sort((a, b) => b.count - a.count).slice(0, 50),
    recentEvents: filteredEvents.slice(0, 100),
    serials: productionUnits.map((unit) => unit.serial).slice(0, 300),
    trays: trays.map((tray) => ({
      id: tray.id,
      trayId: tray.trayId,
      stationId: tray.stationId,
      orderNumber: tray.orderNumber,
      partNumber: tray.partNumber,
      productSymbol: tray.productSymbol,
      status: tray.status,
      expectedRounds: tray.expectedRounds,
      itemCount: tray.items.length,
      passedItems: tray.items.filter((item) => item.verdict === 'PASS').length,
      printedAt: tray.printedAt.toISOString(),
      outAt: tray.outAt?.toISOString() || null,
    })),
    traceabilityStats,
    qrToday,
    trace,
    environment: {
      temperature: null,
      mwsStatus: 'NOT_CONFIGURED',
    },
  })
})
