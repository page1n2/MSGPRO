'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Boxes, CalendarDays, CheckCircle2, Copy, Loader2, MapPin, PackageSearch, Printer, QrCode, ScanLine, Search, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { BarcodeScanner } from '@/components/mobile/barcode-scanner';

type MaterialLotItem = {
  id: string;
  lotNumber: string;
  locationCode: string;
  status: string;
  qtyOnHand: number;
  part?: { partNumber?: string; name?: string };
  purchaseOrder?: { poNumber?: string };
  warehouse?: { code?: string; name?: string };
  receivedDate?: string;
};

type LabelResponse = {
  label: {
    partNumber: string;
    rawMaterial: string;
    lot: string;
    po: string;
    date: string;
    qty: number;
  };
  partQrDataUrl: string;
  lotQrDataUrl: string;
  qrPayload: string;
  barcodeValue: string;
};

export default function LotLabelPage() {
  const searchParams = useSearchParams();
  const partIdFromUrl = searchParams.get('partId') || '';
  const partNumberFromUrl = searchParams.get('partNumber') || '';
  const lotNumberFromUrl = searchParams.get('lotNumber') || '';
  const [partQuery, setPartQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'part' | 'lot'>('part');
  const [loadingLots, setLoadingLots] = useState(false);
  const [lots, setLots] = useState<MaterialLotItem[]>([]);
  const [selectedPartNumber, setSelectedPartNumber] = useState('');
  const [selectedLotId, setSelectedLotId] = useState('');
  const [loadingLabel, setLoadingLabel] = useState(false);
  const [labelData, setLabelData] = useState<LabelResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [printCopies, setPrintCopies] = useState(1);

  const groupedByPart = useMemo(() => {
    const groups = new Map<string, MaterialLotItem[]>();
    for (const lot of lots) {
      const key = lot.part?.partNumber || 'N/A';
      const list = groups.get(key) || [];
      list.push(lot);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).map(([partNumber, partLots]) => ({ partNumber, lots: partLots }));
  }, [lots]);

  const visibleLots = useMemo(() => {
    if (!selectedPartNumber) return [];
    return groupedByPart.find((g) => g.partNumber === selectedPartNumber)?.lots || [];
  }, [groupedByPart, selectedPartNumber]);

  const selectedLot = useMemo(
    () => visibleLots.find((lot) => lot.id === selectedLotId) || null,
    [visibleLots, selectedLotId]
  );

  const printColumns = printCopies <= 2 ? 1 : printCopies <= 12 ? 2 : printCopies <= 30 ? 3 : printCopies <= 60 ? 4 : 5;
  const printRows = Math.ceil(printCopies / printColumns);

  const searchLots = async (queryOverride?: string, partIdOverride?: string) => {
    setError(null);
    setLoadingLots(true);
    setLabelData(null);
    try {
      const query = encodeURIComponent((queryOverride ?? partQuery).trim());
      const partIdQuery = encodeURIComponent((partIdOverride ?? partIdFromUrl).trim());
      const url = partIdQuery
        ? `/api/material-lots?partId=${partIdQuery}`
        : searchMode === 'lot'
          ? `/api/material-lots?lot=${query}`
          : `/api/material-lots?partNumber=${query}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLots([]);
        setSelectedPartNumber('');
        setError(json.error || 'LOT not found');
        return;
      }

      const loadedLots = (json.data || []) as MaterialLotItem[];
      setLots(loadedLots);
      if (loadedLots.length === 0) {
        setSelectedPartNumber('');
        setError('No matching LOT found');
        return;
      }

      const firstPartNumber = loadedLots[0]?.part?.partNumber || 'N/A';
      setSelectedPartNumber(firstPartNumber);
    } catch {
      setError('Connection error while searching for LOT');
      setLots([]);
      setSelectedPartNumber('');
    } finally {
      setLoadingLots(false);
    }
  };

  const loadLabelByLotId = async (lotId: string) => {
    if (!lotId) return;
    setError(null);
    setLoadingLabel(true);
    try {
      const res = await fetch(`/api/material-lots/${lotId}/label`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLabelData(null);
        setError(json.error || 'Unable to load the LOT label');
        return;
      }
      setLabelData(json.data);
    } catch {
      setLabelData(null);
      setError('Connection error while generating QR codes');
    } finally {
      setLoadingLabel(false);
    }
  };

  useEffect(() => {
    setPartQuery(partNumberFromUrl);
    void searchLots(partNumberFromUrl, partIdFromUrl);
  }, [partIdFromUrl, partNumberFromUrl]);

  useEffect(() => {
    if (visibleLots.length === 0) return;
    const currentStillVisible = visibleLots.some((x) => x.id === selectedLotId);
    if (currentStillVisible) return;

    const requestedLot = lotNumberFromUrl
      ? visibleLots.find((lot) => lot.lotNumber === lotNumberFromUrl)
      : undefined;
    const nextLotId = requestedLot?.id || visibleLots[0].id;
    setSelectedLotId(nextLotId);
    void loadLabelByLotId(nextLotId);
  }, [visibleLots, selectedLotId, lotNumberFromUrl]);

  const extractBarcodeValue = (raw: string): string => {
    const trimmed = raw.trim();
    try {
      const parsed = JSON.parse(trimmed) as { barcodeValue?: string };
      if (parsed?.barcodeValue) return parsed.barcodeValue;
    } catch {
      // treat as direct barcode value
    }
    return trimmed;
  };

  const handleQrScan = async (raw: string) => {
    setShowScanner(false);
    setError(null);
    setLoadingLabel(true);
    setLabelData(null);
    try {
      const barcodeValue = extractBarcodeValue(raw);
      const res = await fetch('/api/qr/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barcodeValue, scanContext: 'LOT_LABEL' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.found) {
        setError('The QR code is invalid or not linked');
        return;
      }

      const entityType = json?.definition?.entityType;
      const entityId = json?.definition?.entityId as string | undefined;
      if (entityType !== 'MATERIAL_LOT' || !entityId) {
        setError('This QR code does not belong to a Material Lot');
        return;
      }

      const scannedPartNumber = lots.find((x) => x.id === entityId)?.part?.partNumber;
      if (scannedPartNumber) setSelectedPartNumber(scannedPartNumber);
      setSelectedLotId(entityId);
      await loadLabelByLotId(entityId);
    } catch {
      setError('Failed to scan or resolve the QR code');
    } finally {
      setLoadingLabel(false);
    }
  };

  const totalQuantity = lots.reduce((sum, lot) => sum + Number(lot.qtyOnHand || 0), 0);
  const statusTone = (status: string) => {
    const value = status.toUpperCase();
    if (['AVAILABLE', 'RELEASED', 'ACTIVE', 'PASSED'].includes(value)) return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
    if (['PENDING', 'HOLD', 'QUARANTINE'].includes(value)) return 'bg-amber-50 text-amber-700 ring-amber-200';
    return 'bg-slate-100 text-slate-700 ring-slate-200';
  };

  return (
    <div className="min-h-screen bg-slate-50/70 p-3 md:p-5">
      <div className="mx-auto max-w-[1500px] space-y-4">
        <header className="flex flex-col justify-between gap-3 rounded-xl border bg-white p-4 shadow-sm md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600 text-white"><PackageSearch className="h-5 w-5" /></span>
            <div><h1 className="text-xl font-bold tracking-tight text-slate-950">Inventory QR Lookup</h1><p className="text-sm text-slate-500">Find material lots, verify stock and print traceability labels.</p></div>
          </div>
          <Link href="/inventory" className="inline-flex h-9 items-center justify-center gap-2 rounded-md border bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" />Back to Inventory</Link>
        </header>

        <section className="rounded-xl border bg-white shadow-sm">
          <div className="border-b px-4 py-3"><h2 className="font-semibold text-slate-900">Search inventory</h2><p className="text-xs text-slate-500">Search by exact or partial Part/LOT number, or scan a Material LOT QR.</p></div>
          <div className="grid gap-3 p-4 lg:grid-cols-[170px_1fr_auto_auto]">
            <select value={searchMode} onChange={(event) => setSearchMode(event.target.value as 'part' | 'lot')} className="h-11 rounded-md border bg-white px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500">
              <option value="part">Part Number</option><option value="lot">LOT Number</option>
            </select>
            <div className="relative"><Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" /><input className="h-11 w-full rounded-md border pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500" placeholder={searchMode === 'part' ? 'Enter Part Number or part of it' : 'Enter LOT Number or part of it'} value={partQuery} onChange={(event) => setPartQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void searchLots(); }} /></div>
            <button className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50" onClick={() => void searchLots()} disabled={loadingLots || !partQuery.trim()}>{loadingLots ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{loadingLots ? 'Searching' : 'Search'}</button>
            <button className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100" onClick={() => setShowScanner(true)}><ScanLine className="h-4 w-4" />Scan LOT QR</button>
          </div>
        </section>

        {error && <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"><X className="h-4 w-4" />{error}</div>}

        {lots.length > 0 && <>
          <div className="grid gap-3 sm:grid-cols-3">
            <SummaryCard icon={<Boxes className="h-5 w-5" />} label="Matching Parts" value={String(groupedByPart.length)} tone="blue" />
            <SummaryCard icon={<QrCode className="h-5 w-5" />} label="Material LOTs" value={String(lots.length)} tone="violet" />
            <SummaryCard icon={<CheckCircle2 className="h-5 w-5" />} label="Total On Hand" value={new Intl.NumberFormat('en-US').format(totalQuantity)} tone="green" />
          </div>

          <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b px-4 py-3 md:flex-row md:items-center"><div><h2 className="font-semibold text-slate-900">Search results</h2><p className="text-xs text-slate-500">Select a Part to display its available LOTs.</p></div><span className="text-xs font-medium text-slate-500">{groupedByPart.length} part(s) · {lots.length} lot(s)</span></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-100 text-left text-xs uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">Part Number</th><th>Part Name</th><th className="text-right">LOTs</th><th className="text-right">On Hand</th><th className="px-4 text-right">Action</th></tr></thead><tbody>{groupedByPart.map((group) => { const first = group.lots[0]; const qty = group.lots.reduce((sum, lot) => sum + Number(lot.qtyOnHand || 0), 0); const active = selectedPartNumber === group.partNumber; return <tr key={group.partNumber} onClick={() => { setSelectedPartNumber(group.partNumber); setSelectedLotId(''); setLabelData(null); }} className={`cursor-pointer border-t transition-colors ${active ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}><td className="px-4 py-3 font-mono font-semibold text-emerald-700">{group.partNumber}</td><td>{first.part?.name || '-'}</td><td className="text-right font-medium">{group.lots.length}</td><td className="text-right font-semibold">{new Intl.NumberFormat('en-US').format(qty)}</td><td className="px-4 text-right"><button className={`rounded-md px-3 py-1.5 text-xs font-semibold ${active ? 'bg-emerald-600 text-white' : 'border bg-white text-slate-700'}`}>{active ? 'Selected' : 'View LOTs'}</button></td></tr>; })}</tbody></table></div>
          </section>

          {visibleLots.length > 0 && <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
            <div className="border-b px-4 py-3"><h2 className="font-semibold text-slate-900">LOT inventory · <span className="font-mono text-emerald-700">{selectedPartNumber}</span></h2><p className="text-xs text-slate-500">Select a LOT to generate and preview its traceability label.</p></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-sm"><thead className="bg-slate-100 text-left text-xs uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">LOT Number</th><th>PO</th><th>Warehouse / Location</th><th>Status</th><th>Received</th><th className="text-right">On Hand</th><th className="px-4 text-right">QR Label</th></tr></thead><tbody>{visibleLots.map((lot) => { const active = selectedLotId === lot.id; return <tr key={lot.id} className={`border-t ${active ? 'bg-blue-50' : 'hover:bg-slate-50'}`}><td className="px-4 py-3 font-mono font-semibold">{lot.lotNumber}</td><td>{lot.purchaseOrder?.poNumber || '-'}</td><td><div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-400" /><span>{lot.warehouse?.code || lot.locationCode || '-'}</span></div><span className="text-xs text-slate-500">{lot.locationCode || lot.warehouse?.name || ''}</span></td><td><span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ring-1 ring-inset ${statusTone(lot.status)}`}>{lot.status}</span></td><td>{lot.receivedDate ? <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-slate-400" />{new Date(lot.receivedDate).toLocaleDateString('en-GB')}</span> : '-'}</td><td className="text-right text-base font-bold">{new Intl.NumberFormat('en-US').format(lot.qtyOnHand)}</td><td className="px-4 text-right"><button onClick={() => { setSelectedLotId(lot.id); void loadLabelByLotId(lot.id); }} className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"><QrCode className="h-3.5 w-3.5" />{loadingLabel && active ? 'Loading' : 'View QR'}</button></td></tr>; })}</tbody></table></div>
          </section>}
        </>}

        {!loadingLots && !error && lots.length === 0 && <div className="rounded-xl border border-dashed bg-white py-16 text-center"><PackageSearch className="mx-auto h-10 w-10 text-slate-300" /><h3 className="mt-3 font-semibold text-slate-800">Search inventory by Part or LOT</h3><p className="mt-1 text-sm text-slate-500">Results will show stock quantity, warehouse location, status and QR labels.</p></div>}

        {showScanner && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"><div className="w-full max-w-xl overflow-hidden rounded-xl bg-white shadow-2xl"><div className="flex items-center justify-between border-b px-4 py-3"><div><h2 className="font-semibold text-slate-900">Scan Material LOT QR</h2><p className="text-xs text-slate-500">Place the QR code inside the scanner frame.</p></div><button aria-label="Close scanner" className="rounded-md p-2 hover:bg-slate-100" onClick={() => setShowScanner(false)}><X className="h-5 w-5" /></button></div><div className="p-4"><BarcodeScanner onScan={handleQrScan} onClose={() => setShowScanner(false)} continuous={false} className="h-[420px]" /></div></div></div>}

        {labelData && <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex flex-col justify-between gap-3 border-b pb-4 md:flex-row md:items-center"><div><h2 className="font-semibold text-slate-900">QR label preview</h2><p className="text-sm text-slate-500"><span className="font-mono font-medium text-slate-800">{labelData.label.partNumber}</span> · LOT {labelData.label.lot} · Qty {labelData.label.qty}</p></div><div className="flex items-center gap-2"><label htmlFor="lot-label-copies" className="text-sm font-medium">Copies</label><input id="lot-label-copies" type="number" min={1} max={100} value={printCopies} onChange={(event) => setPrintCopies(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="h-9 w-20 rounded-md border px-3 text-sm" /></div></div>
          <div className="overflow-auto rounded-lg border bg-slate-100 p-4"><div id="lot-label-print-area" style={{ gridTemplateColumns: `repeat(${printColumns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${printRows}, minmax(0, 1fr))` }}>{Array.from({ length: printCopies }, (_, index) => <div className="material-lot-label" key={index}><div className="lot-label-content"><div className="lot-label-qr-frame"><img src={labelData.partQrDataUrl} alt={`QR Part ${labelData.label.partNumber}`} /></div><div className="lot-label-qr-frame"><img src={labelData.lotQrDataUrl} alt={`QR LOT ${labelData.label.lot}`} /></div></div></div>)}</div></div>
          <div className="flex flex-wrap gap-2"><button className="inline-flex h-10 items-center gap-2 rounded-md bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700" onClick={() => window.print()}><Printer className="h-4 w-4" />Print A4 Page</button><button className="inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-slate-50" onClick={() => navigator.clipboard.writeText(labelData.qrPayload)}><Copy className="h-4 w-4" />Copy QR payload</button></div>
        </section>}

        <style jsx global>{`
          .material-lot-label{position:relative;box-sizing:border-box;min-width:0;min-height:0;overflow:hidden;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}.lot-label-content{position:absolute;inset:0;display:flex;justify-content:center;align-items:center;gap:5%;padding:4%}.lot-label-qr-frame{box-sizing:border-box;width:min(42%,75mm);max-height:90%;aspect-ratio:1/1;background:#fff}.lot-label-qr-frame img{display:block;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}#lot-label-print-area{box-sizing:border-box;display:grid;width:210mm;height:297mm;overflow:hidden;background:#fff}@page{size:A4 portrait;margin:0}@media print{html,body{width:210mm!important;height:297mm!important;margin:0!important;padding:0!important;background:#fff!important}body *{visibility:hidden!important}#lot-label-print-area,#lot-label-print-area *{visibility:visible!important}#lot-label-print-area{position:absolute!important;inset:0 auto auto 0!important;width:210mm!important;height:297mm!important;margin:0!important;padding:0!important}.material-lot-label{margin:0!important;border:0!important;box-shadow:none!important}}
        `}</style>
      </div>
    </div>
  );
}

function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: 'blue' | 'violet' | 'green' }) {
  const colors = { blue: 'bg-blue-50 text-blue-700', violet: 'bg-violet-50 text-violet-700', green: 'bg-emerald-50 text-emerald-700' };
  return <div className="flex items-center gap-3 rounded-xl border bg-white p-4 shadow-sm"><span className={`flex h-10 w-10 items-center justify-center rounded-lg ${colors[tone]}`}>{icon}</span><div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="text-2xl font-bold text-slate-950">{value}</p></div></div>;
}
