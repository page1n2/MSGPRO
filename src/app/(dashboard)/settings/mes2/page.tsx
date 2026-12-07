'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, Database, FlaskConical, Link2, RefreshCw, Save, TestTube2 } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Material = {
  id: string
  quantity: number
  part: { id: string; partNumber: string; name: string; lotControl: boolean; serialControl: boolean }
}
type Product = {
  id: string
  sku: string
  modelCode: string
  name: string
  description?: string | null
  bomHeaders: Array<{ id: string; version: string; effectiveDate: string; bomLines: Material[] }>
  workOrders: Array<{ woNumber: string; status: string; quantity: number }>
}
type MaterialMapping = {
  componentRole: string
  processCode: 'boxbuild' | 'potting'
  pcbaPrefix?: string
  trackLot: boolean
  trackSerial: boolean
}
type Recipe = {
  trayCapacity: number
  pottingRounds: number
  waitBetweenRoundsSec: number[]
  glueLotAPart: string
  glueLotBPart: string
  mixRatio: string
  minWaitHours: number
  minWaitSeconds: number
}
type SettingsData = {
  connection: { enabled: boolean; baseUrl: string }
  apiKeyConfigured: boolean
  products: Product[]
  mappings: Record<string, MaterialMapping>
  recipes: Record<string, Recipe>
  productionLocks: Record<string, { locked: boolean; reason?: string }>
  events: Array<{ id: string; entityName: string; entityId: string; metadata: Record<string, unknown>; createdAt: string }>
}

const emptyRecipe: Recipe = {
  trayCapacity: 18,
  pottingRounds: 3,
  waitBetweenRoundsSec: [30, 30, 30],
  glueLotAPart: 'GLUE-A',
  glueLotBPart: 'GLUE-B',
  mixRatio: '1:1',
  minWaitHours: 8,
  minWaitSeconds: 30,
}

export default function Mes2SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [selectedSku, setSelectedSku] = useState('')
  const [selectedPartId, setSelectedPartId] = useState('')
  const [connection, setConnection] = useState({ enabled: true, baseUrl: 'http://localhost:3006' })
  const [mapping, setMapping] = useState<MaterialMapping>({ componentRole: 'component', processCode: 'boxbuild', pcbaPrefix: '', trackLot: false, trackSerial: false })
  const [recipe, setRecipe] = useState<Recipe>(emptyRecipe)
  const emptyModelForm = () => ({ sku: '', modelCode: '', name: '', description: '', bomVersion: '', effectiveDate: new Date().toISOString().slice(0, 10) })
  const [modelForm, setModelForm] = useState(emptyModelForm)
  const [testOutput, setTestOutput] = useState('')
  const [lockProcess, setLockProcess] = useState<'boxbuild' | 'potting'>('boxbuild')
  const [productionLock, setProductionLock] = useState({ locked: false, reason: '' })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/settings/mes2')
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = await response.json() as SettingsData
      setData(result)
      setConnection(result.connection)
      const firstSku = result.products[0]?.sku ?? ''
      setSelectedSku((current) => current || firstSku)
    } catch (error) {
      setMessage({ type: 'error', text: `Unable to load MES2 Settings: ${String(error)}` })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const product = useMemo(() => data?.products.find((item) => item.sku === selectedSku), [data, selectedSku])
  const bom = product?.bomHeaders[0]
  const parts = useMemo(() => bom?.bomLines ?? [], [bom])
  const mappedPartCount = parts.filter((item) => data?.mappings[item.part.id]).length
  const selectedPart = parts.find((item) => item.part.id === selectedPartId)

  useEffect(() => {
    if (!product) return
    setRecipe(data?.recipes[product.sku] ?? emptyRecipe)
    setModelForm({
      sku: product.sku,
      modelCode: product.modelCode,
      name: product.name,
      description: product.description ?? '',
      bomVersion: product.bomHeaders[0]?.version ?? '',
      effectiveDate: product.bomHeaders[0]?.effectiveDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    })
    const firstPartId = product.bomHeaders[0]?.bomLines[0]?.part.id ?? ''
    setSelectedPartId((current) => parts.some((item) => item.part.id === current) ? current : firstPartId)
  }, [data, parts, product])

  useEffect(() => {
    if (!selectedPart) return
    setMapping(data?.mappings[selectedPart.part.id] ?? {
      componentRole: 'component',
      processCode: 'boxbuild',
      pcbaPrefix: '',
      trackLot: selectedPart.part.lotControl,
      trackSerial: selectedPart.part.serialControl,
    })
  }, [data, selectedPart])

  useEffect(() => {
    if (!selectedSku) return
    const current = data?.productionLocks[`${selectedSku}.${lockProcess}`]
    setProductionLock({ locked: current?.locked ?? false, reason: current?.reason ?? '' })
  }, [data, selectedSku, lockProcess])

  async function save(body: Record<string, unknown>, successMessage: string) {
    setSaving(true)
    setMessage(null)
    try {
      const response = await fetch('/api/settings/mes2', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error(await response.text())
      setMessage({ type: 'ok', text: successMessage })
      await load()
    } catch (error) {
      setMessage({ type: 'error', text: `Save failed: ${String(error)}` })
    } finally {
      setSaving(false)
    }
  }

  async function testApi(path: string) {
    setTestOutput('Testing...')
    try {
      const response = await fetch('/api/settings/mes2/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path }),
      })
      const result = await response.json()
      setTestOutput(`HTTP ${result.status ?? response.status}\n${JSON.stringify(result.body ?? result, null, 2)}`)
    } catch (error) {
      setTestOutput(`Error: ${String(error)}`)
    }
  }

  if (loading && !data) return <div className="p-6">Loading MES2 Settings...</div>

  return (
    <div className="space-y-6">
      <PageHeader title="MES2 Settings" description="Configure connections, Model/BOM mappings, materials, and Potting Recipes" />
      <div className="flex justify-end">
        <Button asChild>
          <Link href="/settings/mes2/initialize">
            Open MES2 Initialization
          </Link>
        </Button>
      </div>

      {message && (
        <Alert variant={message.type === 'error' ? 'destructive' : 'default'}>
          <AlertTitle>{message.type === 'error' ? 'Error' : 'Success'}</AlertTitle>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <Summary label="Models" value={data?.products.length ?? 0} tone="blue" />
        <Summary label="Active BOMs" value={data?.products.filter((item) => item.bomHeaders.length > 0).length ?? 0} tone="green" />
        <Summary label="Recipes" value={data ? Object.keys(data.recipes).length : 0} tone="amber" />
        <Summary label="Material mappings" value={data ? Object.keys(data.mappings).length : 0} tone="violet" />
      </div>

      <Tabs defaultValue="connection" className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 md:grid-cols-5">
          <TabsTrigger value="connection">Connection</TabsTrigger>
          <TabsTrigger value="models">Model & BOM</TabsTrigger>
          <TabsTrigger value="materials">Materials</TabsTrigger>
          <TabsTrigger value="recipe">Potting Recipe</TabsTrigger>
          <TabsTrigger value="test">API Test</TabsTrigger>
        </TabsList>

        <TabsContent value="connection">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Link2 className="h-5 w-5" />MES2 Connection</CardTitle><CardDescription>Endpoints used by workstations to GET the Manifest and POST Station Push data.</CardDescription></CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between rounded-lg border p-4"><div><p className="font-medium">Enable MES2 Integration</p><p className="text-sm text-muted-foreground">Allow workstations to use the MES2 API.</p></div><Switch checked={connection.enabled} onCheckedChange={(enabled) => setConnection({ ...connection, enabled })} /></div>
              <div className="space-y-2"><Label>Base URL</Label><Input value={connection.baseUrl} onChange={(event) => setConnection({ ...connection, baseUrl: event.target.value })} placeholder="http://10.10.0.200:3006" /></div>
              <div className="grid gap-3 rounded-lg bg-muted p-4 text-sm md:grid-cols-2"><div><span className="text-muted-foreground">Manifest:</span><p className="font-mono">/api/v1.0/manifest</p></div><div><span className="text-muted-foreground">Station Push:</span><p className="font-mono">/api/v2.0/station/push</p></div><div><span className="text-muted-foreground">API key:</span><p><Badge variant={data?.apiKeyConfigured ? 'default' : 'secondary'}>{data?.apiKeyConfigured ? 'Configured' : 'Not configured locally'}</Badge></p></div></div>
              <Button disabled={saving} onClick={() => save({ action: 'connection', ...connection }, 'MES2 connection saved')}><Save className="mr-2 h-4 w-4" />Save Connection</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="models" className="space-y-4">
          <ModelSelector products={data?.products ?? []} value={selectedSku} onChange={setSelectedSku} />
          <Card><CardHeader><CardTitle>Model → BOM → Order/PO Relationship</CardTitle><CardDescription>Active Order/PO records link to Products through productId; BOM records link to the same Product and expose their version as firmwareVersion.</CardDescription></CardHeader><CardContent>
            {product ? <div className="grid gap-4 md:grid-cols-4"><Info label="Model" value={product.modelCode} /><Info label="SKU / Board type" value={product.sku} /><Info label="Product Name" value={product.name} /><Info label="Firmware / BOM" value={bom?.version ?? 'None'} /><Info label="Material Count" value={String(bom?.bomLines.length ?? 0)} /><Info label="Mappings Complete" value={`${mappedPartCount}/${parts.length}`} /><Info label="Recipe" value={data?.recipes[product.sku] ? 'Configured' : 'Missing'} /><Info label="Open Order/PO" value={String(product.workOrders.length)} /><Info label="Order / PO" value={product.workOrders.map((wo) => wo.woNumber).join(', ') || 'None'} /></div> : <p>None Product.</p>}
          </CardContent></Card>
          <Card>
            <CardHeader>
              <CardTitle>Web Production Lock</CardTitle>
              <CardDescription>This status is returned by GET Order/PO and checked again during Station PUSH.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Process</Label>
                  <Select value={lockProcess} onValueChange={(value: 'boxbuild' | 'potting') => setLockProcess(value)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="boxbuild">Boxbuild</SelectItem>
                      <SelectItem value="potting">Potting</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Toggle
                  label={productionLock.locked ? 'Production Locked' : 'Production Enabled'}
                  checked={productionLock.locked}
                  onChange={(locked) => setProductionLock({ ...productionLock, locked })}
                />
              </div>
              <div className="space-y-2">
                <Label>Lock Reason</Label>
                <Input
                  value={productionLock.reason}
                  onChange={(event) => setProductionLock({ ...productionLock, reason: event.target.value })}
                  placeholder="Example: Material LOT not issued or BOM not approved..."
                />
              </div>
              <Button
                disabled={saving || !selectedSku}
                onClick={() => save({
                  action: 'production-lock',
                  boardType: selectedSku,
                  process: lockProcess,
                  locked: productionLock.locked,
                  reason: productionLock.reason,
                }, `Updated lock ${lockProcess} cho ${selectedSku}`)}
              >
                <Save className="mr-2 h-4 w-4" />Save Lock Status
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Update Model</CardTitle><CardDescription>Update existing Models and BOMs only. Select a SKU/Board type above; create new records from their dedicated management pages.</CardDescription></CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2"><Label>Model *</Label><Input value={modelForm.modelCode} onChange={(event) => setModelForm({ ...modelForm, modelCode: event.target.value.toUpperCase() })} placeholder="8845-200-HPA0" /></div>
                <div className="space-y-2"><Label>SKU / Board type *</Label><Input value={modelForm.sku} disabled aria-readonly="true" /></div>
                <div className="space-y-2"><Label>Product Name *</Label><Input value={modelForm.name} onChange={(event) => setModelForm({ ...modelForm, name: event.target.value })} placeholder="Wall Mount Normal" /></div>
                <div className="space-y-2"><Label>Firmware / BOM version *</Label><Input value={modelForm.bomVersion} onChange={(event) => setModelForm({ ...modelForm, bomVersion: event.target.value })} placeholder="1593" /></div>
                <div className="space-y-2"><Label>Effective Date *</Label><Input type="date" value={modelForm.effectiveDate} onChange={(event) => setModelForm({ ...modelForm, effectiveDate: event.target.value })} /></div>
                <div className="space-y-2 md:col-span-2"><Label>Description</Label><Input value={modelForm.description} onChange={(event) => setModelForm({ ...modelForm, description: event.target.value })} placeholder="Description model / board group" /></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button disabled={saving || !product || !modelForm.sku || !modelForm.modelCode || !modelForm.name || !modelForm.bomVersion} onClick={async () => {
                  await save({ action: 'model', ...modelForm }, `Updated model ${modelForm.sku}`)
                  setSelectedSku(modelForm.sku)
                }}><Save className="mr-2 h-4 w-4" />Update Model & BOM</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="materials" className="space-y-4">
          <ModelSelector products={data?.products ?? []} value={selectedSku} onChange={setSelectedSku} />
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><Database className="h-5 w-5" />Material Mapping</CardTitle><CardDescription>Configure the role and scan rules for each Part in the active BOM.</CardDescription></CardHeader><CardContent className="space-y-5">
            <div className="space-y-2"><Label>Material</Label><Select value={selectedPartId} onValueChange={setSelectedPartId}><SelectTrigger><SelectValue placeholder="Select material" /></SelectTrigger><SelectContent>{parts.map((item) => <SelectItem key={item.part.id} value={item.part.id}>{item.part.partNumber} — {item.part.name}</SelectItem>)}</SelectContent></Select></div>
            {selectedPart && <><div className="grid gap-4 md:grid-cols-3"><div className="space-y-2"><Label>Component role</Label><Select value={mapping.componentRole} onValueChange={(componentRole) => setMapping({ ...mapping, componentRole })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['motherboard','antenna','glue_a','glue_b','lens','housing','component'].map((role) => <SelectItem key={role} value={role}>{role}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Process</Label><Select value={mapping.processCode} onValueChange={(processCode: 'boxbuild' | 'potting') => setMapping({ ...mapping, processCode })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="boxbuild">boxbuild</SelectItem><SelectItem value="potting">potting</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>PCBA prefix</Label><Input value={mapping.pcbaPrefix ?? ''} onChange={(event) => setMapping({ ...mapping, pcbaPrefix: event.target.value })} /></div></div><div className="grid gap-3 md:grid-cols-2"><Toggle label="Require LOT Scan" checked={mapping.trackLot} onChange={(trackLot) => setMapping({ ...mapping, trackLot })} /><Toggle label="Require Serial Scan" checked={mapping.trackSerial} onChange={(trackSerial) => setMapping({ ...mapping, trackSerial })} /></div><Button disabled={saving} onClick={() => save({ action: 'material', partId: selectedPart.part.id, ...mapping }, `Saved mapping ${selectedPart.part.partNumber}`)}><Save className="mr-2 h-4 w-4" />Save Mapping</Button></>}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="recipe" className="space-y-4">
          <ModelSelector products={data?.products ?? []} value={selectedSku} onChange={setSelectedSku} />
          <Alert>
            <RefreshCw className="h-4 w-4" />
            <AlertTitle>Automatic MES workstation sync</AlertTitle>
            <AlertDescription>
              Save here once. MES downloads this recipe through Manifest Recipe whenever a Order/PO is loaded; no duplicate entry in MES Settings is required.
            </AlertDescription>
          </Alert>
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5" />Potting Recipe</CardTitle><CardDescription>Stored for {selectedSku || '{boardType}'} and exported in both new and legacy MES field formats.</CardDescription></CardHeader><CardContent className="space-y-5"><div className="grid gap-4 md:grid-cols-3"><NumberField label="Tray capacity" value={recipe.trayCapacity} onChange={(trayCapacity) => setRecipe({ ...recipe, trayCapacity })} /><NumberField label="Potting rounds" value={recipe.pottingRounds} onChange={(pottingRounds) => setRecipe({ ...recipe, pottingRounds, waitBetweenRoundsSec: Array.from({ length: pottingRounds }, (_, index) => recipe.waitBetweenRoundsSec[index] ?? 30) })} /><div className="space-y-2"><Label>Wait per round (seconds)</Label><Input value={recipe.waitBetweenRoundsSec.join(', ')} onChange={(event) => setRecipe({ ...recipe, waitBetweenRoundsSec: event.target.value.split(',').map(Number).filter(Number.isFinite) })} /><p className="text-xs text-muted-foreground">Enter exactly {recipe.pottingRounds} values.</p></div><div className="space-y-2"><Label>Glue A part</Label><Input value={recipe.glueLotAPart} onChange={(event) => setRecipe({ ...recipe, glueLotAPart: event.target.value })} /></div><div className="space-y-2"><Label>Glue B part</Label><Input value={recipe.glueLotBPart} onChange={(event) => setRecipe({ ...recipe, glueLotBPart: event.target.value })} /></div><div className="space-y-2"><Label>Mix ratio</Label><Input value={recipe.mixRatio} onChange={(event) => setRecipe({ ...recipe, mixRatio: event.target.value })} /></div><NumberField label="Minimum wait (hours)" value={recipe.minWaitHours} onChange={(minWaitHours) => setRecipe({ ...recipe, minWaitHours })} /><NumberField label="Minimum wait (seconds)" value={recipe.minWaitSeconds} onChange={(minWaitSeconds) => setRecipe({ ...recipe, minWaitSeconds })} /></div>
            <div className="rounded-lg border bg-muted/40 p-4">
              <p className="mb-3 text-sm font-medium">MES Settings field mapping</p>
              <div className="grid gap-2 text-xs md:grid-cols-3">
                <Info label="tray_capacity" value={String(recipe.trayCapacity)} />
                <Info label="pottingNumber" value={String(recipe.pottingRounds)} />
                <Info label="pottingTimeoutsSec" value={recipe.waitBetweenRoundsSec.join(', ')} />
                <Info label="glue_lot_a_part" value={recipe.glueLotAPart} />
                <Info label="glue_lot_b_part" value={recipe.glueLotBPart} />
                <Info label="mix_ratio" value={recipe.mixRatio} />
              </div>
            </div>
            <Button disabled={saving || !selectedSku || recipe.waitBetweenRoundsSec.length !== recipe.pottingRounds} onClick={() => save({ action: 'recipe', boardType: selectedSku, ...recipe }, `Recipe ${selectedSku} saved and synced to MES`)}><Save className="mr-2 h-4 w-4" />Save & Sync to MES</Button>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="test" className="space-y-4">
          <ModelSelector products={data?.products ?? []} value={selectedSku} onChange={setSelectedSku} />
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><TestTube2 className="h-5 w-5" />API Test</CardTitle><CardDescription>Call endpoints directly using the selected model/Order.</CardDescription></CardHeader><CardContent className="space-y-4"><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => testApi('/api/v1.0/manifest/orders')}>Test Orders</Button>{product?.workOrders[0] && <><Button variant="outline" onClick={() => testApi(`/api/v1.0/manifest/work-orders/${product.workOrders[0].woNumber}?process=potting`)}>Test Order/PO</Button>{bom && <Button variant="outline" onClick={() => testApi(`/api/v1.0/manifest/materials?po=${product.workOrders[0].woNumber}&board_type=${product.sku}&firmware=${bom.version}`)}>Test BOM</Button>}</>}<Button variant="outline" onClick={() => testApi(`/api/v1.0/manifest/recipes?board_type=${selectedSku}&process=potting`)}>Test Recipe</Button><Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button></div><pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-100">{testOutput || 'Select an API to test.'}</pre></CardContent></Card>
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" />Latest Station Events</CardTitle></CardHeader><CardContent className="space-y-2">{data?.events.map((event) => <div key={event.id} className="flex flex-col justify-between gap-1 rounded border p-3 text-sm md:flex-row"><span className="font-medium">{event.entityName}</span><span className="font-mono text-xs text-muted-foreground">{event.entityId.slice(0, 16)}…</span><span className="text-muted-foreground">{new Date(event.createdAt).toLocaleString()}</span></div>)}</CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ModelSelector({ products, value, onChange }: { products: Product[]; value: string; onChange: (value: string) => void }) {
  return <Card><CardContent className="pt-6"><div className="space-y-2"><Label>SKU / Board type</Label><Select value={value} onValueChange={onChange}><SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger><SelectContent>{products.map((product) => <SelectItem key={product.id} value={product.sku}>{product.sku} — {product.modelCode} — {product.name}</SelectItem>)}</SelectContent></Select></div></CardContent></Card>
}
function Info({ label, value }: { label: string; value: string }) { return <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-medium">{value}</p></div> }
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) { return <div className="flex items-center justify-between rounded-lg border p-3"><Label>{label}</Label><Switch checked={checked} onCheckedChange={onChange} /></div> }
function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) { return <div className="space-y-2"><Label>{label}</Label><Input type="number" min={0} value={value} onChange={(event) => onChange(Number(event.target.value))} /></div> }
function Summary({ label, value, tone }: { label: string; value: number; tone: 'blue' | 'green' | 'amber' | 'violet' }) {
  const tones = { blue: 'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30', green: 'border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30', amber: 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30', violet: 'border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950/30' }
  return <Card className={tones[tone]}><CardContent className="pt-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></CardContent></Card>
}
