'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, BarChart3, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Download, ExternalLink, Factory, FileText, Gauge, Layers, PackageCheck, QrCode, RefreshCw, Search, Thermometer, Waypoints, Wifi, XCircle } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Kpis = { totalEvents: number; passEvents: number; failEvents: number; passRate: number; serialCount: number; activeTrays: number; completedTrays: number; totalTrays: number }
type Trend = { label: string; pass: number; fail: number; total: number }
type Line = { line: string; pass: number; fail: number; total: number }
type Model = { model: string; pass: number; fail: number; total: number }
type ErrorRow = { message: string; count: number; latestAt: string }
type EventRow = { id: string; stationId: string; line: string; action: string; trayCode: string | null; productSn: string | null; status: string; message: string; model: string; worker: string; orderNumber: string; processedAt: string; items: Array<Record<string, unknown>>; raw: Record<string, unknown> }
type TrayRow = { id: string; trayId: string; stationId: string; orderNumber: string; partNumber: string; productSymbol: string | null; status: string; expectedRounds: number; itemCount: number; passedItems: number; printedAt: string; outAt: string | null }
type TraceStage = { id: string; title: string; stationId: string; action: string; status: string; message: string; worker: string; shiftLeader: string; lotNumbers: string[]; model: string; mo: string; trayCode: string | null; time: string; tests: Array<{ index: number; result: unknown; stage: string; machine: string; time: string; reason: unknown; detail: unknown }> }
type Trace = { serial: string; model: string; mo: string; lot: string; conclusion: string; finalMessage: string; stages: TraceStage[] }
type QrToday = { scans: number; uniqueQr: number; pass: number; fail: number; byLine: Array<{ line: string; scans: number; uniqueQr: number; pass: number; fail: number }> }
type TraceabilityStats = { workers: Array<{ worker: string; events: number; units: number; stations: string[]; lastActivity: string }>; shiftLeaders: Array<{ leader: string; events: number; workers: string[]; stations: string[]; lastActivity: string }>; stages: Array<{ stage: string; events: number; units: number; pass: number; fail: number; workers: string[] }>; lots: Array<{ lot: string; scans: number; products: number; partNumbers: string[]; lastActivity: string }> }
type DashboardData = { success: true; generatedAt: string; range: string; kpis: Kpis; trend: Trend[]; lines: Line[]; models: Model[]; errors: ErrorRow[]; recentEvents: EventRow[]; serials: string[]; trays: TrayRow[]; traceabilityStats: TraceabilityStats; qrToday: QrToday; trace: Trace | null; environment: { temperature: number | null; mwsStatus: string } }

const PROCESS_OPTIONS = [
  { value: '', label: 'All Processes' },
  { value: 'boxbuild', label: 'BoxBuild' },
  { value: 'potting_check', label: 'Potting Check' },
  { value: 'potting_tray', label: 'Tray Creation' },
  { value: 'potting', label: 'Potting' },
  { value: 'potting_outcheck', label: 'Potting Out Check' },
  { value: 'oqc', label: 'OQC' },
]

const number = new Intl.NumberFormat('en-US')
const time = (value?: string | null) => value ? new Date(value).toLocaleString('en-US', { hour12: false }) : '-'
const pct = (pass: number, total: number) => total ? Math.round(pass / total * 100) : 0
const statusVariant = (status: string) => status === 'G' || status === 'PASS' ? 'default' : status === 'F' || status === 'FAIL' ? 'destructive' : 'secondary'
const localDateValue = () => {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}
const parseDateValue = (value: string) => {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}
const formatDateValue = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
const displayDateValue = (value: string) => {
  const date = parseDateValue(value)
  return Number.isNaN(date.getTime()) ? 'Select date' : date.toLocaleDateString('en-GB')
}

export default function MesMonitorPage() {
  const [selectedDate, setSelectedDate] = useState(localDateValue)
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('summary')
  const [serialInput, setSerialInput] = useState('')
  const [serial, setSerial] = useState('')
  const [search, setSearch] = useState('')
  const [process, setProcess] = useState('')
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ range: 'day', period: selectedDate })
      if (serial) params.set('serial', serial)
      if (search) params.set('search', search)
      if (process) params.set('process', process)
      const response = await fetch(`/api/mes2/monitor/dashboard?${params}`, { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok || !payload.success) throw new Error(payload.error || 'Unable to load MES monitor')
      setData(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load MES monitor')
    } finally {
      setLoading(false)
    }
  }, [selectedDate, search, serial, process])

  useEffect(() => { void load() }, [load])
  useEffect(() => { const timer = setInterval(() => void load(), 30000); return () => clearInterval(timer) }, [load])

  const kpis = data?.kpis
  const passRate = kpis?.passRate || 0
  const selectedTrace = data?.trace
  const productRows = useMemo(() => data?.models.map((model) => ({ ...model, rate: pct(model.pass, model.total) })) || [], [data])
  const periodLabel = new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-GB')

  function submitSerial() {
    setSerial(serialInput.trim())
    if (activeTab !== 'qr') setActiveTab('traceability')
  }

  function moveDate(days: number) {
    const date = parseDateValue(selectedDate)
    date.setDate(date.getDate() + days)
    setSelectedDate(formatDateValue(date))
  }

  function exportLogs() {
    const rows = data?.recentEvents || []
    const header = ['Time', 'Model', 'MO', 'Station', 'Line', 'Action', 'Tray', 'Serial', 'Status', 'Message']
    const csv = [header, ...rows.map((row) => [row.processedAt, row.model, row.orderNumber, row.stationId, row.line, row.action, row.trayCode || '', row.productSn || '', row.status, row.message])]
      .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
      .join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `mes-monitor-${selectedDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-3 font-sans text-slate-900">
      <div className="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-mrp-border dark:bg-mrp-card">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1 text-xs font-medium">
            <span className="mr-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-mrp-text-primary"><span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-700 text-white"><Factory className="h-4 w-4" /></span> MES2</span>
            <NavButton active={activeTab === 'summary'} icon={<BarChart3 className="h-3.5 w-3.5" />} label="Production Report" onClick={() => setActiveTab('summary')} />
            <NavButton active={activeTab === 'traceability'} icon={<Waypoints className="h-3.5 w-3.5" />} label="Serial Traceability" onClick={() => setActiveTab('traceability')} />
            <NavButton active={activeTab === 'qr'} icon={<QrCode className="h-3.5 w-3.5" />} label="QR Lookup" onClick={() => setActiveTab('qr')} />
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={process}
              onChange={(event) => setProcess(event.target.value)}
              className="h-8 min-w-[150px] rounded-md border border-input bg-white px-3 text-xs text-slate-900 shadow-sm outline-none focus:ring-2 focus:ring-blue-500"
              aria-label="Filter statistics by process"
            >
              {PROCESS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Previous day" onClick={() => moveDate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-8 w-[145px] justify-start bg-white px-3 text-left font-normal text-slate-900" aria-label="Choose production date">
                  <CalendarDays className="mr-2 h-4 w-4 text-slate-500" />
                  {displayDateValue(selectedDate)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  mode="single"
                  selected={parseDateValue(selectedDate)}
                  defaultMonth={parseDateValue(selectedDate)}
                  onSelect={(date) => {
                    if (!date) return
                    setSelectedDate(formatDateValue(date))
                    setDatePickerOpen(false)
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
            <Button size="icon" variant="outline" className="h-8 w-8" aria-label="Next day" onClick={() => moveDate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-1 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</Button>
          </div>
        </div>
      </div>

      <main className="space-y-3">
        {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        {activeTab !== 'summary' && <section className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Search className="h-4 w-4" /> {activeTab === 'qr' ? 'QR Lookup' : 'Serial Traceability'}</CardTitle></CardHeader>
            <CardContent className="space-y-3 p-3">
              <div className="flex gap-2"><Input value={serialInput} onChange={(event) => setSerialInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submitSerial() }} placeholder={activeTab === 'qr' ? 'Scan or enter product QR' : 'Enter product serial'} /><Button onClick={submitSerial}>{activeTab === 'qr' ? <QrCode className="mr-1 h-4 w-4" /> : <Search className="mr-1 h-4 w-4" />}{activeTab === 'qr' ? 'Lookup QR' : 'Search'}</Button></div>
              <div className="flex gap-2"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter by model / MO / station / message" /><Button variant="outline" onClick={() => void load()}>Filter</Button></div>
            </CardContent>
          </Card>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Metric title="Output" value={number.format(kpis?.totalEvents || 0)} sub={`${number.format(kpis?.passEvents || 0)} PASS / ${number.format(kpis?.failEvents || 0)} FAIL`} icon={<Activity className="h-5 w-5 text-blue-600" />} />
            <Metric title="PASS Rate" value={`${passRate}%`} sub="Calculated from station events" icon={<Gauge className="h-5 w-5 text-emerald-600" />} />
            <Metric title="Serial" value={number.format(kpis?.serialCount || 0)} sub="Available for traceability" icon={<Waypoints className="h-5 w-5 text-cyan-600" />} />
            <Metric title="Tray" value={`${kpis?.completedTrays || 0}/${kpis?.totalTrays || 0}`} sub={`${kpis?.activeTrays || 0} active trays`} icon={<Layers className="h-5 w-5 text-violet-600" />} />
          </div>
        </section>}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-3">
          <TabsList className="hidden"><TabsTrigger value="traceability">Traceability</TabsTrigger><TabsTrigger value="qr">QR Lookup</TabsTrigger></TabsList>

          <TabsContent value="traceability" className="space-y-3">
            <TraceabilityStatistics stats={data?.traceabilityStats} />
            <TraceabilityPanel trace={selectedTrace} serial={serial} />
          </TabsContent>

          <TabsContent value="qr" className="space-y-3">
            <TraceabilityPanel trace={selectedTrace} serial={serial} />
          </TabsContent>

          <TabsContent value="summary" className="space-y-3">
            <Card className="overflow-hidden border-gray-200 shadow-sm dark:border-mrp-border">
              <CardContent className="flex flex-col justify-between gap-3 p-4 md:flex-row md:items-center">
                <div><div className="mb-2 flex items-center gap-2"><Badge className="bg-emerald-500 text-white hover:bg-emerald-500">● LIVE</Badge><span className="text-xs text-slate-500">Auto-refreshes every 30 seconds</span></div><h1 className="text-base font-semibold font-mono uppercase tracking-wider text-slate-950 dark:text-mrp-text-primary">MES2 Production Report</h1><p className="mt-1 text-[11px] text-slate-500">Counted by unique product serial · {periodLabel} · {PROCESS_OPTIONS.find((option) => option.value === process)?.label || 'All Processes'}</p></div>
                <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-2 text-right"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Last updated</p><p className="mt-1 font-semibold">{time(data?.generatedAt)}</p></div>
              </CardContent>
            </Card>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <ReportMetric title="Total Products" value={number.format(kpis?.totalEvents || 0)} note="Unique serials" icon={<PackageCheck className="h-5 w-5" />} tone="blue" />
              <ReportMetric title="Passed Products" value={number.format(kpis?.passEvents || 0)} note="Latest result is PASS" icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
              <ReportMetric title="Failed Products" value={number.format(kpis?.failEvents || 0)} note="Latest result is FAIL" icon={<XCircle className="h-5 w-5" />} tone="red" />
              <ReportMetric title="Pass Rate" value={`${passRate}%`} note={`${number.format(kpis?.passEvents || 0)} / ${number.format(kpis?.totalEvents || 0)} products`} icon={<Gauge className="h-5 w-5" />} tone="amber" />
            </div>

            <Card className="overflow-hidden border-gray-200 shadow-sm dark:border-mrp-border">
              <CardHeader className="bg-emerald-800 px-3 py-2 text-white"><CardTitle className="flex items-center gap-2 text-[11px] font-semibold font-mono uppercase tracking-wider text-white"><QrCode className="h-4 w-4 text-white" /> QR Scan Statistics · {periodLabel}</CardTitle><p className="text-[10px] text-emerald-100">QR data received from 00:00 to 23:59 (Vietnam time)</p></CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                  <ReportMetric title="QR Scans" value={number.format(data?.qrToday.scans || 0)} note="All station scan events" icon={<QrCode className="h-5 w-5" />} tone="blue" />
                  <ReportMetric title="Unique QR" value={number.format(data?.qrToday.uniqueQr || 0)} note="Distinct product serials" icon={<Waypoints className="h-5 w-5" />} tone="green" />
                  <ReportMetric title="PASS Scans" value={number.format(data?.qrToday.pass || 0)} note="Accepted test results" icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
                  <ReportMetric title="FAIL Scans" value={number.format(data?.qrToday.fail || 0)} note="Rejected test results" icon={<XCircle className="h-5 w-5" />} tone="red" />
                </div>
                <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[620px] text-sm"><thead className="bg-slate-100 text-left text-xs"><tr><th className="p-2">Process</th><th>Scans</th><th>Unique QR</th><th>PASS</th><th>FAIL</th><th>PASS Rate</th></tr></thead><tbody>{(data?.qrToday.byLine || []).map((row) => <tr key={row.line} className="border-t"><td className="p-2 font-medium">{row.line}</td><td>{row.scans}</td><td>{row.uniqueQr}</td><td className="text-emerald-700">{row.pass}</td><td className="text-red-700">{row.fail}</td><td>{pct(row.pass, row.scans)}%</td></tr>)}</tbody></table>{!data?.qrToday.byLine.length && <Empty text={`No QR scans received on ${periodLabel}.`} />}</div>
              </CardContent>
            </Card>

            <div className="grid gap-3 xl:grid-cols-3">
              <Card className="overflow-hidden border-gray-200 xl:col-span-2 dark:border-mrp-border"><CardHeader className="bg-emerald-800 px-3 py-2 text-white"><CardTitle className="text-[11px] font-semibold font-mono uppercase tracking-wider text-white">Production Trend</CardTitle><p className="text-[10px] text-emerald-100">PASS and FAIL by hour</p></CardHeader><CardContent className="h-[280px] p-3"><ResponsiveContainer width="100%" height="100%"><BarChart data={data?.trend || []} barGap={2}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Legend /><Bar dataKey="pass" name="PASS" fill="#16a34a" radius={[4, 4, 0, 0]} /><Bar dataKey="fail" name="FAIL" fill="#ef4444" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></CardContent></Card>
              <Card className="overflow-hidden border-gray-200 dark:border-mrp-border"><CardHeader className="bg-emerald-800 px-3 py-2 text-white"><CardTitle className="text-[11px] font-semibold font-mono uppercase tracking-wider text-white">Process Performance</CardTitle><p className="text-[10px] text-emerald-100">Latest result for each serial</p></CardHeader><CardContent className="space-y-5">{data?.lines.length ? data.lines.map((line) => <LineProgress key={line.line} line={line} />) : <Empty text="No data for this period." />}</CardContent></Card>
            </div>
            <DataTable title={`Production Details · ${periodLabel}`} headers={['Hour', 'Total Output', 'PASS', 'FAIL', 'PASS Rate']} rows={(data?.trend || []).map((row) => [row.label, row.total, row.pass, row.fail, `${pct(row.pass, row.total)}%`])} />
            <DataTable title="Output by Model" headers={['Model', 'Total Output', 'PASS', 'FAIL', 'PASS Rate']} rows={productRows.map((row) => [row.model, row.total, row.pass, row.fail, `${row.rate}%`])} />
          </TabsContent>
        </Tabs>

        {data && <p className="text-right text-xs text-muted-foreground">Updated at {time(data.generatedAt)}</p>}
      </main>
    </div>
  )
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button onClick={onClick} className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${active ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'}`}>{icon}{label}</button>
}

function Metric({ title, value, sub, icon }: { title: string; value: string; sub: string; icon: React.ReactNode }) {
  return <Card><CardContent className="flex items-center justify-between p-4"><div><p className="text-xs text-muted-foreground">{title}</p><p className="mt-1 text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>{icon}</CardContent></Card>
}

function ReportMetric({ title, value, note, icon, tone }: { title: string; value: string; note: string; icon: React.ReactNode; tone: 'blue' | 'green' | 'red' | 'amber' }) {
  const styles = {
    blue: 'border-blue-100 bg-blue-50 text-blue-700',
    green: 'border-emerald-100 bg-emerald-50 text-emerald-700',
    red: 'border-red-100 bg-red-50 text-red-700',
    amber: 'border-amber-100 bg-amber-50 text-amber-700',
  }
  return <Card className="border-gray-200 dark:border-mrp-border"><CardContent className="flex items-start justify-between p-3"><div><p className="text-sm font-medium text-slate-500">{title}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div><span className={`flex h-9 w-9 items-center justify-center rounded-md border ${styles[tone]}`}>{icon}</span></CardContent></Card>
}

function LineProgress({ line }: { line: Line }) {
  const rate = pct(line.pass, line.total)
  return <div><div className="mb-1 flex justify-between text-sm"><span className="font-medium">{line.line}</span><span>{line.pass}/{line.total} PASS</span></div><Progress value={rate} /><p className="mt-1 text-right text-xs text-muted-foreground">{rate}% · {line.fail} failures</p></div>
}

function TraceabilityStatistics({ stats }: { stats: TraceabilityStats | null | undefined }) {
  const workers = stats?.workers || []
  const leaders = stats?.shiftLeaders || []
  const stages = stats?.stages || []
  const lots = stats?.lots || []
  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <ReportMetric title="Workers" value={number.format(workers.length)} note={`${number.format(workers.reduce((sum, row) => sum + row.units, 0))} processed units`} icon={<Activity className="h-5 w-5" />} tone="blue" />
      <ReportMetric title="Process Stages" value={number.format(stages.length)} note={`${number.format(stages.reduce((sum, row) => sum + row.events, 0))} station events`} icon={<Factory className="h-5 w-5" />} tone="green" />
      <ReportMetric title="Material LOTs" value={number.format(lots.length)} note={`${number.format(lots.reduce((sum, row) => sum + row.scans, 0))} component scans`} icon={<Layers className="h-5 w-5" />} tone="amber" />
      <ReportMetric title="Shift Leaders" value={number.format(leaders.length)} note={leaders.length ? `${number.format(leaders.reduce((sum, row) => sum + row.events, 0))} supervised events` : 'Waiting for source data'} icon={<Waypoints className="h-5 w-5" />} tone="red" />
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      <DataTable title="Worker Performance" headers={['Worker ID', 'Processed Units', 'Events', 'Stations', 'Last Activity']} rows={workers.map((row) => [row.worker, row.units, row.events, row.stations.join(', ') || '-', time(row.lastActivity)])} empty="No worker data for this period." />
      <DataTable title="Process Stage Summary" headers={['Process Stage', 'Units', 'PASS', 'FAIL', 'Workers']} rows={stages.map((row) => [row.stage, row.units, row.pass, row.fail, row.workers.join(', ') || '-'])} empty="No process-stage data for this period." />
      <DataTable title="Material LOT Summary" headers={['LOT', 'Part Numbers', 'Component Scans', 'Products', 'Last Activity']} rows={lots.map((row) => [row.lot, row.partNumbers.join(', ') || '-', row.scans, row.products, time(row.lastActivity)])} empty="No LOT data for this period." />
      <DataTable title="Shift Leader Summary" headers={['Shift Leader', 'Workers', 'Events', 'Stations', 'Last Activity']} rows={leaders.map((row) => [row.leader, row.workers.join(', ') || '-', row.events, row.stations.join(', ') || '-', time(row.lastActivity)])} empty="No shift-leader field has been received for this period." />
    </div>
  </div>
}

function TraceabilityPanel({ trace, serial }: { trace: Trace | null | undefined; serial: string }) {
  if (!serial) return <Placeholder title="Serial Journey" icon={<Waypoints className="h-5 w-5" />} message="Enter a product serial or scan a QR to view BoxBuild, PRE, FCT, Potting, and OQC history." />
  if (!trace) return <Placeholder title="Serial Journey" icon={<Waypoints className="h-5 w-5" />} message="Loading traceability data..." />
  const productTraceUrl = 'https://product.mig.com.vn/traceability/view?serial=' + encodeURIComponent(trace.serial)
  return <div className="space-y-3"><Card><CardContent className="grid gap-4 p-4 md:grid-cols-6"><Info label="Serial" value={trace.serial} /><Info label="Model" value={trace.model || '-'} /><Info label="MO" value={trace.mo || '-'} /><Info label="Material Lot" value={trace.lot} /><div><p className="text-xs text-muted-foreground">Conclusion</p><Badge variant={statusVariant(trace.conclusion)}>{trace.conclusion}</Badge><p className="mt-1 text-xs font-medium">{trace.finalMessage}</p></div><div><p className="text-xs text-muted-foreground">Product Traceability</p><a href={productTraceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:underline">Open product record <ExternalLink className="h-3.5 w-3.5" /></a></div></CardContent></Card>{trace.stages.length ? trace.stages.map((stage, index) => <StageCard key={stage.id} stage={stage} previous={index ? trace.stages[index - 1] : null} />) : <Placeholder title="No Data" icon={<FileText className="h-5 w-5" />} message="This serial has no station events in the selected period." />}</div>
}

function StageCard({ stage, previous }: { stage: TraceStage; previous: TraceStage | null }) {
  const gap = previous ? Math.max(0, new Date(stage.time).getTime() - new Date(previous.time).getTime()) : 0
  const hours = Math.floor(gap / 3600000)
  const minutes = Math.floor((gap % 3600000) / 60000)
  return <div className="space-y-2">{previous && <div className="text-center text-xs text-slate-500">↓ {hours}h {minutes}m</div>}<Card className="border-l-4 border-l-emerald-500"><CardHeader className="pb-2"><CardTitle className="flex items-center justify-between text-base"><span className="flex items-center gap-2"><Badge variant={statusVariant(stage.status)}>{stage.status}</Badge>{stage.title}</span><Badge variant="secondary">{stage.action}</Badge></CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"><span>Worker: {stage.worker || '-'}</span><span>Shift Leader: {stage.shiftLeader || '-'}</span><span>LOT: {stage.lotNumbers.join(', ') || '-'}</span><span>◷ {time(stage.time)}</span><span>Station: {stage.stationId}</span><span>Tray: {stage.trayCode || '-'}</span></div><p className="font-medium">{stage.message}</p>{stage.tests.length > 0 && <MiniTestTable rows={stage.tests} />}</CardContent></Card></div>
}

function MiniTestTable({ rows }: { rows: TraceStage['tests'] }) {
  return <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="border-b bg-slate-100 text-left"><tr><th className="p-2">#</th><th>Result</th><th>Stage</th><th>Test Machine</th><th>Time</th><th>Failure Reason</th><th>Details</th></tr></thead><tbody>{rows.map((row) => <tr key={row.index} className="border-b"><td className="p-2">{row.index}</td><td><Badge variant={String(row.result).toLowerCase() === 'pass' ? 'default' : 'destructive'}>{String(row.result)}</Badge></td><td>{row.stage}</td><td>{row.machine}</td><td>{time(row.time)}</td><td>{String(row.reason || '')}</td><td>{String(row.detail || '')}</td></tr>)}</tbody></table></div>
}

function DataTable({ title, description, headers, rows, empty = 'No data.' }: { title: string; description?: string; headers: string[]; rows: Array<Array<unknown>>; empty?: string }) {
  return <Card className="overflow-hidden border-gray-200 dark:border-mrp-border"><CardHeader className="bg-emerald-800 px-3 py-2 text-white"><CardTitle className="text-[11px] font-semibold font-mono uppercase tracking-wider text-white">{title}</CardTitle>{description && <p className="text-[10px] text-emerald-100">{description}</p>}</CardHeader><CardContent className="overflow-x-auto p-0"><table className="w-full min-w-[720px] text-sm"><thead className="border-b bg-slate-100 text-left text-[10px] font-semibold uppercase text-slate-700"><tr>{headers.map((header) => <th key={header} className="p-2">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-b">{row.map((cell, cellIndex) => <td key={cellIndex} className="border-r border-slate-200 p-2 last:border-r-0">{String(cell)}</td>)}</tr>)}</tbody></table>{!rows.length && <Empty text={empty} />}</CardContent></Card>
}

function Info({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="break-all font-semibold">{value}</p></div>
}

function Placeholder({ title, icon, message }: { title: string; icon: React.ReactNode; message: string }) {
  return <Card><CardContent className="flex min-h-40 items-center justify-center p-6 text-center"><div className="space-y-2"><div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600">{icon}</div><h3 className="font-semibold">{title}</h3><p className="max-w-xl text-sm text-muted-foreground">{message}</p></div></CardContent></Card>
}

function Empty({ text }: { text: string }) {
  return <div className="p-8 text-center text-sm text-muted-foreground">{text}</div>
}
