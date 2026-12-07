'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/lib/i18n/language-context';
import {
  CheckCircle2,
  Download,
  Focus,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';

type ScanStatus = 'OK' | 'Error';
type CartonStatus = 'working' | 'full' | 'closed';

interface ScanItem {
  code: string;
  time: string;
  status: ScanStatus;
  message: string;
}

interface Carton {
  id: string;
  cartonCode: string;
  productCode: string;
  poNumber?: string;
  workOrderId?: string;
  workOrderNumber?: string;
  modelCode?: string;
  bomVersion?: string;
  qrRegex: string;
  targetQty: number;
  status: CartonStatus;
  scans: ScanItem[];
  createdAt: string;
  updatedAt: string;
}

interface Shipment {
  id: string;
  batchCode: string;
  exportDate: string;
  customerName: string;
  note: string;
  cartonIds: string[];
  cartonCount: number;
  qrCount: number;
  createdAt: string;
}


interface OrderOption {
  workOrderId: string;
  workOrderNumber: string;
  poId: string | null;
  poNumber: string;
  status: string;
  quantity: number;
  completedQty: number;
  product: ProductOption;
}

interface ProductOption {
  id: string;
  sku: string;
  name: string;
  modelCode: string;
  bomVersion?: string;
  hasBom?: boolean;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildModelQrRegex(modelCode: string) {
  const model = modelCode.trim();
  if (!model) return '^.+$';
  return `^${escapeRegex(model)}[_-][A-Za-z0-9._-]{4,}$`;
}
const STORAGE_KEY = 'msg-mrp:qr-carton-scanner:v1';
const SETTINGS_KEY = 'msg-mrp:qr-carton-settings:v1';


type QrCartonSavedSettings = {
  cartonCodePrefix?: string;
  productCode?: string;
  qrRegex?: string;
  targetQty?: number;
};

function readSavedSettings(): Required<QrCartonSavedSettings> {
  if (typeof window === 'undefined') {
    return { cartonCodePrefix: 'BOX', productCode: '', qrRegex: '^.+$', targetQty: 10 };
  }
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as QrCartonSavedSettings;
    return {
      cartonCodePrefix: String(stored.cartonCodePrefix || 'BOX'),
      productCode: String(stored.productCode || ''),
      qrRegex: String(stored.qrRegex || '^.+$'),
      targetQty: Math.max(1, Number(stored.targetQty || 10)),
    };
  } catch {
    return { cartonCodePrefix: 'BOX', productCode: '', qrRegex: '^.+$', targetQty: 10 };
  }
}

function nowText() {
  return new Date().toLocaleString('en-GB', { hour12: false });
}

function createId() {
  return `carton_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function getCartonStatus(carton: Carton | null): CartonStatus {
  if (!carton) return 'working';
  if (carton.status === 'closed') return 'closed';
  return 'working';
}

function statusText(status: CartonStatus, isVi = false) {
  if (status === 'closed') return isVi ? 'Đã đóng thùng' : 'Closed';
  if (status === 'full') return isVi ? 'Đã đầy' : 'Full';
  return isVi ? 'Đang đóng gói' : 'In progress';
}

function statusClass(status: CartonStatus) {
  if (status === 'closed') return 'bg-slate-100 text-slate-700 border-slate-200';
  if (status === 'full') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

function csvCell(value: unknown) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export default function QrCartonScannerPage() {
  const { language } = useLanguage();
  const isVi = language === 'vi';
  const L = (vi: string, en: string) => (isVi ? vi : en);
  const [cartons, setCartons] = useState<Carton[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [selectedShipmentCartons, setSelectedShipmentCartons] = useState<string[]>([]);
  const [shipmentSearch, setShipmentSearch] = useState('');
  const [shipmentForm, setShipmentForm] = useState({ batchCode: '', exportDate: new Date().toISOString().slice(0, 10), customerName: '', note: '' });
  const [activeCartonId, setActiveCartonId] = useState<string>('');
  const [cartonCode, setCartonCode] = useState('');
  const [productCode, setProductCode] = useState('');
  const [qrRegex, setQrRegex] = useState('^.+$');
  const [targetQty, setTargetQty] = useState(0);
  const [scanValue, setScanValue] = useState('');
  const [isScanProcessing, setIsScanProcessing] = useState(false);
  const [message, setMessage] = useState({ text: 'Ready to scan.', tone: 'neutral' as 'neutral' | 'ok' | 'error' | 'full' });
  const [hydrated, setHydrated] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [orders, setOrders] = useState<OrderOption[]>([]);
  const [selectedPo, setSelectedPo] = useState('');
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState('');
  const [selectedSku, setSelectedSku] = useState('');
  const [productLoadState, setProductLoadState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const scanInputRef = useRef<HTMLInputElement>(null);

  const activeCarton = useMemo(
    () => cartons.find((carton) => carton.id === activeCartonId) ?? null,
    [cartons, activeCartonId]
  );

  const selectedProduct = useMemo(
    () => products.find((product) => product.sku === selectedSku) ?? products.find((product) => product.sku === productCode) ?? null,
    [products, selectedSku, productCode]
  );

  const poNumbers = useMemo(
    () => Array.from(new Set(orders.map((order) => order.poNumber).filter(Boolean))).sort(),
    [orders]
  );

  const poOrders = useMemo(
    () => orders.filter((order) => order.poNumber === selectedPo),
    [orders, selectedPo]
  );

  const selectedOrder = useMemo(
    () => orders.find((order) => order.workOrderId === selectedWorkOrderId) ?? null,
    [orders, selectedWorkOrderId]
  );

  const okCount = activeCarton?.scans.filter((scan) => scan.status === 'OK').length ?? 0;
  const currentStatus = getCartonStatus(activeCarton);
  const scanDisabled = currentStatus === 'closed' || !selectedPo || !selectedWorkOrderId || isScanProcessing;
  const shippedCartonIds = useMemo(() => new Set(shipments.flatMap((shipment) => shipment.cartonIds)), [shipments]);
  const readyToShipCartons = useMemo(() => {
    const query = shipmentSearch.trim().toLowerCase();
    return cartons.filter((carton) => {
      if (getCartonStatus(carton) !== 'closed' || shippedCartonIds.has(carton.id)) return false;
      if (!query) return true;
      return [carton.cartonCode, carton.poNumber, carton.workOrderNumber, carton.productCode]
        .some((value) => String(value || '').toLowerCase().includes(query));
    });
  }, [cartons, shipmentSearch, shippedCartonIds]);
  const selectedShipmentQrCount = useMemo(() => cartons
    .filter((carton) => selectedShipmentCartons.includes(carton.id))
    .reduce((sum, carton) => sum + carton.scans.filter((scan) => scan.status === 'OK').length, 0), [cartons, selectedShipmentCartons]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as { cartons?: Carton[]; shipments?: Shipment[]; activeCartonId?: string };
      const savedCartons = Array.isArray(saved.cartons) ? saved.cartons : [];
      const cartonNumberById = new Map(
        savedCartons.slice().reverse().map((carton, index) => [carton.id, String(index + 1)])
      );
      const normalizedCartons = savedCartons.map((carton) => ({
        ...carton,
        cartonCode: cartonNumberById.get(carton.id) || '1',
      }));
      setCartons(normalizedCartons);
      setShipments(Array.isArray(saved.shipments) ? saved.shipments : []);
      setActiveCartonId(saved.activeCartonId || normalizedCartons[0]?.id || '');
    } catch {
      setCartons([]);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ cartons, shipments, activeCartonId }));
  }, [cartons, shipments, activeCartonId]);


  useEffect(() => {
    let alive = true;
    async function loadProducts() {
      setProductLoadState('loading');
      try {
        const response = await fetch('/api/qr-carton/products', { cache: 'no-store' });
        if (!response.ok) throw new Error('Unable to load BOM/MES2');
        const data = await response.json() as { products?: Array<{ id?: string; sku?: string; name?: string; modelCode?: string; bomVersion?: string | null; hasBom?: boolean }>; orders?: OrderOption[] };
        const items = (data.products || [])
          .filter((item) => item.sku)
          .map((item) => ({
            id: String(item.id || item.sku),
            sku: String(item.sku || ''),
            name: String(item.name || item.sku || ''),
            modelCode: String(item.modelCode || item.sku || ''),
            bomVersion: item.bomVersion || undefined,
            hasBom: Boolean(item.hasBom),
          }));
        if (!alive) return;
        setProducts(items);
        setOrders((data.orders || []).filter((order) => order.poNumber && order.product?.sku));
        setProductLoadState('ok');
      } catch {
        if (!alive) return;
        setProductLoadState('error');
      }
    }
    loadProducts();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!activeCarton) return;
    setCartonCode(activeCarton.cartonCode);
    setProductCode(activeCarton.productCode);
    setSelectedPo(activeCarton.poNumber || '');
    setSelectedWorkOrderId(activeCarton.workOrderId || '');
    setSelectedSku(activeCarton.productCode);
    setQrRegex(activeCarton.qrRegex);
    setTargetQty(activeCarton.targetQty);
  }, [activeCartonId]);

  useEffect(() => {
    if (hydrated && cartons.length === 0) {
      createNewCarton();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, cartons.length]);

  useEffect(() => {
    focusScanner();
  }, [scanDisabled]);

  function focusScanner() {
    window.setTimeout(() => {
      if (!scanDisabled) {
        scanInputRef.current?.focus();
        scanInputRef.current?.select();
      }
    }, 40);
  }

  function patchActiveCarton(updater: (carton: Carton) => Carton) {
    setCartons((items) => items.map((carton) => (carton.id === activeCartonId ? updater(carton) : carton)));
  }


  function applyProduct(product: ProductOption) {
    setSelectedSku(product.sku);
    setProductCode(product.sku);
    setQrRegex(buildModelQrRegex(product.modelCode || product.sku));
    setMessage({ text: `Model ${product.modelCode || product.sku} loaded from MES2/BOM.`, tone: 'ok' });
    focusScanner();
  }

  function applyOrder(order: OrderOption) {
    setSelectedPo(order.poNumber);
    setSelectedWorkOrderId(order.workOrderId);
    applyProduct(order.product);
    if (activeCarton) {
      patchActiveCarton((carton) => ({
        ...carton,
        poNumber: order.poNumber,
        workOrderId: order.workOrderId,
        workOrderNumber: order.workOrderNumber,
        productCode: order.product.sku,
        modelCode: order.product.modelCode,
        bomVersion: order.product.bomVersion || undefined,
        qrRegex: buildModelQrRegex(order.product.modelCode || order.product.sku),
        updatedAt: nowText(),
      }));
    }
    setMessage({ text: `Selected ${order.poNumber} · ${order.product.modelCode || order.product.sku}.`, tone: 'ok' });
  }

  function createNewCarton() {
    const nextCartonNumber = cartons.reduce((max, carton) => {
      const number = Number.parseInt(carton.cartonCode, 10);
      return Number.isFinite(number) ? Math.max(max, number) : max;
    }, 0) + 1;
    const carton: Carton = {
      id: createId(),
      cartonCode: String(nextCartonNumber),
      productCode: selectedOrder?.product.sku || productCode || '',
      poNumber: selectedOrder?.poNumber || selectedPo || '',
      workOrderId: selectedOrder?.workOrderId || '',
      workOrderNumber: selectedOrder?.workOrderNumber || '',
      modelCode: selectedOrder?.product.modelCode || '',
      bomVersion: selectedOrder?.product.bomVersion || undefined,
      qrRegex: selectedOrder ? buildModelQrRegex(selectedOrder.product.modelCode || selectedOrder.product.sku) : (qrRegex || '^.+$'),
      targetQty: 0,
      status: 'working',
      scans: [],
      createdAt: nowText(),
      updatedAt: nowText(),
    };
    setCartons((items) => [carton, ...items]);
    setActiveCartonId(carton.id);
    setTargetQty(0);
    setMessage({ text: 'New carton created. Ready to scan.', tone: 'ok' });
    window.setTimeout(focusScanner, 50);
  }

  function saveCarton() {
    if (!activeCarton) return createNewCarton();
    if (!selectedPo || !selectedWorkOrderId || !cartonCode.trim() || !productCode.trim() || !qrRegex.trim()) {
      setMessage({ text: 'Select a PO and model before saving the carton.', tone: 'error' });
      return focusScanner();
    }
    patchActiveCarton((carton) => ({
      ...carton,
      cartonCode: cartonCode.trim(),
      productCode: productCode.trim(),
      qrRegex: qrRegex.trim(),
      status: carton.status === 'closed' ? 'closed' : 'working',
      updatedAt: nowText(),
    }));
    setMessage({ text: 'Carton information saved.', tone: 'ok' });
    focusScanner();
  }

  function closeCarton() {
    if (!activeCarton) return;
    patchActiveCarton((carton) => ({ ...carton, targetQty: carton.scans.filter((scan) => scan.status === 'OK').length, status: 'closed', updatedAt: nowText() }));
    setTargetQty(okCount);
    setMessage({ text: 'Carton is closed. Additional scans are not allowed.', tone: 'full' });
    focusScanner();
  }

  function validateScan(carton: Carton | null, code: string) {
    if (!carton) return 'No active carton.';
    if (!carton.poNumber || !carton.workOrderId || !carton.productCode) return 'Select a PO and model before scanning.';
    if (getCartonStatus(carton) === 'closed') return 'Carton is closed and cannot accept more scans.';

    let regex: RegExp;
    try {
      regex = new RegExp(carton.qrRegex);
    } catch {
      return 'Invalid product QR pattern.';
    }

    if (!regex.test(code)) return 'QR does not match the product pattern.';
    if (carton.scans.some((scan) => scan.code === code)) return 'Duplicate QR in this carton.';
    return '';
  }

  function handleScan() {
    if (isScanProcessing) return;
    const code = scanValue.trim();
    setScanValue('');
    if (!code) return focusScanner();

    setIsScanProcessing(true);
    setMessage({ text: 'Processing ' + code + '...', tone: 'neutral' });

    window.setTimeout(() => {
      const snapshot = activeCarton
        ? {
            ...activeCarton,
            cartonCode: cartonCode.trim() || activeCarton.cartonCode,
            productCode: productCode.trim() || activeCarton.productCode,
            qrRegex: qrRegex.trim() || activeCarton.qrRegex,
          }
        : null;
      const error = validateScan(snapshot, code);

      if (snapshot) {
        const scan: ScanItem = {
          code,
          time: nowText(),
          status: error ? 'Error' : 'OK',
          message: error || 'Valid',
        };
        const updated: Carton = {
          ...snapshot,
          scans: [scan, ...snapshot.scans],
          status: 'working',
          updatedAt: nowText(),
        };
        setCartons((items) => items.map((carton) => (carton.id === updated.id ? updated : carton)));
        setMessage(error ? { text: error, tone: 'error' } : { text: 'Scan accepted: ' + code, tone: 'ok' });
      }

      setIsScanProcessing(false);
      window.setTimeout(focusScanner, 50);
    }, 1000);
  }

  function clearScans() {
    if (!activeCarton) return;
    patchActiveCarton((carton) => ({ ...carton, scans: [], status: 'working', updatedAt: nowText() }));
    setMessage({ text: 'Scans cleared from the current carton.', tone: 'neutral' });
    focusScanner();
  }


  function deleteCarton(id: string) {
    if (!window.confirm('Delete this carton?')) return;
    setCartons((items) => {
      const next = items.filter((carton) => carton.id !== id);
      if (activeCartonId === id) setActiveCartonId(next[0]?.id || '');
      return next;
    });
  }

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const validRows = cartons
      .slice()
      .sort((a, b) => (Number.parseInt(a.cartonCode, 10) || 0) - (Number.parseInt(b.cartonCode, 10) || 0))
      .flatMap((carton) =>
        carton.scans
          .filter((scan) => scan.status === 'OK')
          .slice()
          .reverse()
          .map((scan) => ({ scan, carton }))
      );

    if (validRows.length === 0) {
      setMessage({ text: 'No valid QR data to export.', tone: 'error' });
      return;
    }

    const rows = validRows.map(({ scan, carton }, index) => {
      const match = scan.time.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      const scanDate = match
        ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]))
        : new Date();
      return [index + 1, scanDate, scan.code, Number.parseInt(carton.cartonCode, 10) || carton.cartonCode];
    });

    const worksheet = XLSX.utils.aoa_to_sheet([
      ['STT', 'Date', 'QRID', 'Box number'],
      ...rows,
    ], { cellDates: true });
    worksheet['!cols'] = [
      { wch: 8 },
      { wch: 14 },
      { wch: 48 },
      { wch: 14 },
    ];
    worksheet['!autofilter'] = { ref: `A1:D${rows.length + 1}` };
    for (let row = 2; row <= rows.length + 1; row += 1) {
      const dateCell = worksheet[`B${row}`];
      if (dateCell) dateCell.z = 'm/d/yyyy';
    }

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'QR Carton');
    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `QR_Carton_${date}.xlsx`, { cellDates: true });
    setMessage({ text: `Exported ${rows.length} QR records.`, tone: 'ok' });
    window.setTimeout(focusScanner, 50);
  }

  function nextShipmentCode() {
    const date = (shipmentForm.exportDate || new Date().toISOString().slice(0, 10)).replaceAll('-', '');
    const sequence = shipments.filter((shipment) => shipment.batchCode.startsWith(`SHIP-${date}-`)).length + 1;
    return `SHIP-${date}-${String(sequence).padStart(3, '0')}`;
  }

  function toggleShipmentCarton(id: string) {
    setSelectedShipmentCartons((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);
  }

  function createShipment() {
    if (selectedShipmentCartons.length === 0) {
      setMessage({ text: 'Select at least one closed carton for shipment.', tone: 'error' });
      return;
    }
    const batchCode = shipmentForm.batchCode.trim() || nextShipmentCode();
    const shipment: Shipment = {
      id: `shipment_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      batchCode,
      exportDate: shipmentForm.exportDate,
      customerName: shipmentForm.customerName.trim(),
      note: shipmentForm.note.trim(),
      cartonIds: [...selectedShipmentCartons],
      cartonCount: selectedShipmentCartons.length,
      qrCount: selectedShipmentQrCount,
      createdAt: nowText(),
    };
    setShipments((items) => [shipment, ...items]);
    setSelectedShipmentCartons([]);
    setShipmentForm((form) => ({ ...form, batchCode: '', customerName: '', note: '' }));
    setMessage({ text: `Shipment ${batchCode} created with ${shipment.cartonCount} cartons and ${shipment.qrCount} QR codes.`, tone: 'ok' });
  }

  async function exportShipment(shipment: Shipment) {
    const XLSX = await import('xlsx');
    const shipmentCartons = cartons.filter((carton) => shipment.cartonIds.includes(carton.id));
    const summaryRows = shipmentCartons.map((carton, index) => [
      index + 1,
      carton.cartonCode,
      carton.poNumber || '',
      carton.workOrderNumber || '',
      carton.productCode,
      carton.scans.filter((scan) => scan.status === 'OK').length,
      carton.updatedAt,
    ]);
    const qrRows = shipmentCartons.flatMap((carton) => carton.scans
      .filter((scan) => scan.status === 'OK')
      .slice().reverse()
      .map((scan) => [carton.cartonCode, carton.poNumber || '', carton.workOrderNumber || '', carton.productCode, scan.code, scan.time]));
    const workbook = XLSX.utils.book_new();
    const summary = XLSX.utils.aoa_to_sheet([
      ['Shipment', shipment.batchCode],
      ['Export Date', shipment.exportDate],
      ['Customer / Order', shipment.customerName],
      ['Note', shipment.note],
      [],
      ['#', 'Carton', 'PO', 'Work Order', 'Product', 'QR Quantity', 'Closed At'],
      ...summaryRows,
    ]);
    summary['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 24 }, { wch: 14 }, { wch: 22 }];
    const details = XLSX.utils.aoa_to_sheet([['Carton', 'PO', 'Work Order', 'Product', 'QRID', 'Scan Time'], ...qrRows]);
    details['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 22 }, { wch: 24 }, { wch: 48 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(workbook, summary, 'Shipment Summary');
    XLSX.utils.book_append_sheet(workbook, details, 'QR Details');
    XLSX.writeFile(workbook, `${shipment.batchCode}.xlsx`);
  }

  function printLabel() {
    if (!activeCarton) return;
    const html = `
      <html>
        <head>
          <title>Carton Label ${activeCarton.cartonCode}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; }
            .label { width: 90mm; min-height: 50mm; border: 2px solid #000; padding: 10mm; }
            h1 { margin: 0 0 10px; font-size: 24px; }
            p { margin: 6px 0; font-size: 14px; }
            strong { display: block; margin-top: 10px; font-size: 28px; }
          </style>
        </head>
        <body>
          <div class="label">
            <h1>${activeCarton.cartonCode}</h1>
            <p>PO: ${activeCarton.poNumber || '-'}</p>
            <p>Work Order: ${activeCarton.workOrderNumber || '-'}</p>
            <p>Product: ${activeCarton.productCode}</p>
            <p>Status: ${statusText(getCartonStatus(activeCarton))}</p>
            <strong>${okCount} / ${activeCarton.targetQty}</strong>
            <p>${nowText()}</p>
          </div>
          <script>window.print(); window.close();</script>
        </body>
      </html>
    `;
    const popup = window.open('', '_blank', 'width=600,height=500');
    popup?.document.write(html);
    popup?.document.close();
  }

  const messageClass = {
    neutral: 'border-slate-200 bg-slate-50 text-slate-700',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    error: 'border-red-200 bg-red-50 text-red-700',
    full: 'border-orange-200 bg-orange-50 text-orange-700',
  }[message.tone];

  const displayMessage =
    message.text === 'Ready to scan.' ? L('Sẵn sàng quét mã QR.', 'Ready to scan.') : message.text;

  return (
    <div data-i18n-skip className="space-y-3 font-sans text-slate-900 dark:text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {L('Vận hành sản xuất', 'Production operations')}
          </div>
          <h1 className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">
            {L('Quét QR Thùng Carton', 'QR Carton Scanner')}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={createNewCarton}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" /> {L('Tạo thùng mới', 'New Carton')}
          </button>
          <button
            onClick={saveCarton}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800"
          >
            <Save className="h-3.5 w-3.5" /> {L('Lưu thùng', 'Save Carton')}
          </button>
          <button
            onClick={closeCarton}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-rose-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-rose-700"
          >
            <PackageCheck className="h-3.5 w-3.5" /> {L('Đóng thùng', 'Close Carton')}
          </button>
        </div>
      </div>

      {/* 1. Production Setup */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              {L('Thiết lập sản xuất', 'Production setup')}
            </div>
            <h2 className="mt-0.5 text-xs font-semibold text-slate-950 dark:text-slate-100">
              {L('1. Chọn PO → 2. Chọn Model → 3. Quét mã QR', '1. Select PO → 2. Select Model → 3. Scan QR')}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {L('Lệnh sản xuất được tự động liên kết theo PO và Model đã chọn.', 'Work Order is linked automatically from the selected PO and model.')}
            </p>
          </div>
          {selectedOrder ? (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              {L('Sẵn sàng', 'Ready')} · <span className="font-mono">{selectedOrder.workOrderNumber}</span>
            </span>
          ) : (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
              {L('Chưa chọn PO / Model', 'PO / Model not selected')}
            </span>
          )}
        </div>
        <div className="grid gap-3 p-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {L('PO sản xuất', 'Production PO')}
            </span>
            <select
              value={selectedPo}
              disabled={okCount > 0 || currentStatus === 'closed'}
              onChange={(event) => {
                const po = event.target.value;
                setSelectedPo(po);
                setSelectedWorkOrderId('');
                setSelectedSku('');
                setProductCode('');
                if (activeCarton) patchActiveCarton((carton) => ({ ...carton, poNumber: po, workOrderId: '', workOrderNumber: '', productCode: '', modelCode: '', bomVersion: undefined, updatedAt: nowText() }));
                setMessage({
                  text: po
                    ? L(`Đã chọn ${po}. Vui lòng chọn Model để tiếp tục.`, `Selected ${po}. Select a model to continue.`)
                    : L('Chọn PO để bắt đầu.', 'Select a PO to begin.'),
                  tone: 'neutral',
                });
              }}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
            >
              <option value="">{productLoadState === 'loading' ? L('Đang tải PO...', 'Loading POs...') : L('Chọn PO', 'Select PO')}</option>
              {poNumbers.map((po) => <option key={po} value={po}>{po}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {L('Model / Mã SKU', 'Model / SKU')}
            </span>
            <select
              value={selectedWorkOrderId}
              disabled={!selectedPo || okCount > 0 || currentStatus === 'closed'}
              onChange={(event) => {
                const order = orders.find((item) => item.workOrderId === event.target.value);
                if (order) applyOrder(order);
              }}
              className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:disabled:bg-slate-800"
            >
              <option value="">{selectedPo ? L('Chọn Model cho PO này', 'Select a model for this PO') : L('Vui lòng chọn PO trước', 'Select PO first')}</option>
              {poOrders.map((order) => (
                <option key={order.workOrderId} value={order.workOrderId}>
                  {order.product.modelCode} · {order.product.sku} · {order.product.name} · {order.workOrderNumber}
                </option>
              ))}
            </select>
          </label>
        </div>
        {productLoadState === 'error' ? (
          <p className="px-3 pb-3 text-xs font-semibold text-red-600">
            {L('Không tải được danh sách PO từ MRP. Vui lòng kiểm tra kết nối.', 'Unable to load POs from MRP. Check the connection.')}
          </p>
        ) : null}
      </section>

      {/* 2. Current Carton */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-800 px-3 py-2 text-white dark:bg-emerald-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
                {L('Thùng hiện tại', 'Current Carton')}
              </h2>
              <p className="text-[11px] text-emerald-100">
                {L('Tóm tắt đóng gói trực tiếp', 'Live packing summary')}
              </p>
            </div>
            <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              {statusText(currentStatus, isVi)}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={exportExcel} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20">
              <Download className="h-3.5 w-3.5" /> {L('Xuất Excel', 'Export Excel')}
            </button>
            <button onClick={printLabel} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20">
              <Printer className="h-3.5 w-3.5" /> {L('In tem nhãn', 'Print Label')}
            </button>
            <button onClick={clearScans} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20">
              <RotateCcw className="h-3.5 w-3.5" /> {L('Xóa lượt quét', 'Clear Scans')}
            </button>
          </div>
        </div>
        <div className="grid divide-y divide-slate-200 dark:divide-slate-800 sm:grid-cols-3 sm:divide-x sm:divide-y-0 xl:grid-cols-6">
          {[
            [L('Mã thùng', 'Carton Code'), cartonCode || '-', true],
            ['PO', activeCarton?.poNumber || '-', true],
            [L('Lệnh SX', 'Work Order'), activeCarton?.workOrderNumber || '-', true],
            [L('Mã sản phẩm', 'Product Code'), productCode || '-', true],
            ['Model / BOM', `${selectedProduct?.modelCode || '-'}${selectedProduct?.bomVersion ? ` · BOM ${selectedProduct.bomVersion}` : ''}`, false],
            [
              currentStatus === 'closed' ? L('SL chốt thùng', 'Final Quantity') : L('SL đã quét', 'Scanned Quantity'),
              String(currentStatus === 'closed' ? activeCarton?.targetQty ?? 0 : okCount),
              true,
            ],
          ].map(([label, value, isMono], index) => (
            <div key={String(label)} className={`min-w-0 px-3 py-2.5 ${index === 5 ? 'bg-emerald-50 dark:bg-emerald-950/30' : ''}`}>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{String(label)}</p>
              <p
                className={`mt-1 truncate text-sm font-semibold ${isMono ? 'font-mono tabular-nums' : ''} ${index === 5 ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-950 dark:text-slate-100'}`}
                title={String(value)}
              >
                {String(value)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. QR Scanning */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-start justify-between gap-3 bg-emerald-800 px-3 py-2 text-white dark:bg-emerald-900">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
              {L('Quét mã QR', 'QR Scanning')}
            </h2>
            <p className="mt-0.5 text-[11px] text-emerald-100">
              {L('Dùng máy quét và nhấn Enter · Ô nhập tự động lấy tiêu điểm sau mỗi lần quét', 'Use the scanner and press Enter · Input refocuses after every scan')}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2 py-1 text-[11px] font-semibold text-white">
            <Focus className="h-3.5 w-3.5" /> {L('Tự động lấy nét', 'Auto focus')}
          </span>
        </div>
        <div className="p-3">
          <div className="relative">
            <Focus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-700 dark:text-emerald-400" />
            <input
              ref={scanInputRef}
              value={scanValue}
              disabled={scanDisabled}
              onChange={(event) => setScanValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleScan();
                }
              }}
              className="h-12 w-full rounded-md border border-emerald-500 bg-white pl-10 pr-4 font-mono text-sm font-semibold text-slate-950 outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              placeholder={L('QUÉT MÃ QR SẢN PHẨM...', 'SCAN PRODUCT QR...')}
              autoFocus
            />
          </div>
          <div className={`mt-2 rounded-md border px-3 py-2 text-xs font-medium ${messageClass}`}>{displayMessage}</div>
          <div className="mt-3 max-h-[300px] overflow-auto rounded-md border border-slate-200 dark:border-slate-800">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  <th className="w-12 border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">#</th>
                  <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Mã QR đã quét', 'Scanned QR')}</th>
                  <th className="w-48 border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Thời gian', 'Time')}</th>
                  <th className="w-56 border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Trạng thái', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {!activeCarton || activeCarton.scans.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-slate-400">
                      {L('Chưa có mã QR nào được quét.', 'No QR scanned.')}
                    </td>
                  </tr>
                ) : (
                  activeCarton.scans.map((scan, index) => (
                    <tr key={`${scan.code}-${scan.time}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{activeCarton.scans.length - index}</td>
                      <td className="max-w-xl break-all border-b border-slate-200 px-3 py-2 font-mono font-medium dark:border-slate-800">{scan.code}</td>
                      <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{scan.time}</td>
                      <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${scan.status === 'OK' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                          {scan.status === 'OK' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                          {scan.status} · {scan.message}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Carton List */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3 bg-emerald-800 px-3 py-2 text-white dark:bg-emerald-900">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
            {L('Danh sách thùng', 'Carton List')}
          </h2>
          <span className="font-mono text-[11px] font-semibold text-emerald-100">
            {cartons.length} {L('thùng', 'cartons')}
          </span>
        </div>
        <div className="overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              <tr>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Mã thùng', 'Carton Code')}</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">PO</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Mã sản phẩm', 'Product Code')}</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Số lượng', 'Quantity')}</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Trạng thái', 'Status')}</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Cập nhật', 'Updated')}</th>
                <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Thao tác', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {cartons.map((carton) => {
                const status = getCartonStatus(carton);
                const count = carton.scans.filter((scan) => scan.status === 'OK').length;
                return (
                  <tr key={carton.id} className={carton.id === activeCartonId ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : undefined}>
                    <td className="border-b border-slate-200 px-3 py-2 font-mono font-semibold dark:border-slate-800">{carton.cartonCode}</td>
                    <td className="border-b border-slate-200 px-3 py-2 font-mono font-semibold dark:border-slate-800">{carton.poNumber || '-'}</td>
                    <td className="border-b border-slate-200 px-3 py-2 font-mono dark:border-slate-800">{carton.productCode || '-'}</td>
                    <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{count} / {carton.targetQty}</td>
                    <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusClass(status)}`}>
                        {statusText(status, isVi)}
                      </span>
                    </td>
                    <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{carton.updatedAt}</td>
                    <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => setActiveCartonId(carton.id)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                          {L('Chọn', 'Select')}
                        </button>
                        <button onClick={() => deleteCarton(carton.id)} className="rounded-md border border-red-200 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400">
                          <Trash2 className="mr-0.5 inline h-3.5 w-3.5" /> {L('Xóa', 'Delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Shipment Management */}
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-800 px-3 py-2 text-white dark:bg-emerald-900">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-white">
              {L('Quản lý xuất hàng (Shipment)', 'Shipment Management')}
            </h2>
            <p className="text-[11px] text-emerald-100">
              {L('Chọn các thùng đã đóng, tạo lô xuất hàng và xuất bảng kê đóng gói (Packing List).', 'Select closed cartons, create a shipment, and export its packing list.')}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <span className="font-mono">{selectedShipmentCartons.length} {L('thùng đã chọn', 'cartons selected')}</span>
            <span className="rounded-md border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-white">{selectedShipmentQrCount} QR</span>
          </div>
        </div>

        <div className="grid gap-0 xl:grid-cols-[1.35fr_1fr]">
          <div className="border-b border-slate-200 p-3 dark:border-slate-800 xl:border-b-0 xl:border-r">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                  {L('Thùng đã đóng chờ xuất hàng', 'Closed cartons ready to ship')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {L('Các thùng đã gán vào lô xuất trước đó sẽ được ẩn tự động.', 'Cartons already assigned to a shipment are excluded.')}
                </p>
              </div>
              <label className="relative block min-w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={shipmentSearch}
                  onChange={(event) => setShipmentSearch(event.target.value)}
                  placeholder={L('Tìm mã thùng, PO, lệnh SX, sản phẩm...', 'Search carton, PO, WO, product...')}
                  className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="max-h-[330px] overflow-auto rounded-md border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  <tr>
                    <th className="w-10 border-b border-slate-200 px-3 py-2 text-center dark:border-slate-800">
                      <input
                        type="checkbox"
                        checked={readyToShipCartons.length > 0 && readyToShipCartons.every((carton) => selectedShipmentCartons.includes(carton.id))}
                        onChange={(event) => setSelectedShipmentCartons(event.target.checked ? Array.from(new Set([...selectedShipmentCartons, ...readyToShipCartons.map((carton) => carton.id)])) : selectedShipmentCartons.filter((id) => !readyToShipCartons.some((carton) => carton.id === id)))}
                      />
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Thùng', 'Carton')}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('PO / Lệnh SX', 'PO / Work Order')}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Sản phẩm', 'Product')}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-right dark:border-slate-800">{L('SL QR', 'QR Qty')}</th>
                    <th className="border-b border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Đóng lúc', 'Closed At')}</th>
                  </tr>
                </thead>
                <tbody>
                  {readyToShipCartons.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                        {L('Chưa có thùng đã đóng nào chờ xuất hàng.', 'No closed cartons waiting for shipment.')}
                      </td>
                    </tr>
                  ) : (
                    readyToShipCartons.map((carton) => (
                      <tr key={carton.id} className={selectedShipmentCartons.includes(carton.id) ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'}>
                        <td className="border-b border-slate-200 px-3 py-2 text-center dark:border-slate-800">
                          <input type="checkbox" checked={selectedShipmentCartons.includes(carton.id)} onChange={() => toggleShipmentCarton(carton.id)} />
                        </td>
                        <td className="border-b border-slate-200 px-3 py-2 font-mono font-semibold dark:border-slate-800">{carton.cartonCode}</td>
                        <td className="border-b border-slate-200 px-3 py-2 font-mono dark:border-slate-800">
                          <div className="font-semibold">{carton.poNumber || '-'}</div>
                          <div className="text-[10px] text-slate-500">{carton.workOrderNumber || '-'}</div>
                        </td>
                        <td className="border-b border-slate-200 px-3 py-2 font-mono dark:border-slate-800">{carton.productCode}</td>
                        <td className="border-b border-slate-200 px-3 py-2 text-right font-mono font-semibold tabular-nums dark:border-slate-800">{carton.scans.filter((scan) => scan.status === 'OK').length}</td>
                        <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{carton.updatedAt}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">{L('Tạo lô xuất hàng', 'Create shipment')}</h3>
            <p className="mb-3 text-[11px] text-slate-500 dark:text-slate-400">
              {L('Mã lô xuất sẽ tự động tạo nếu để trống.', 'The shipment code is generated automatically when left blank.')}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{L('Mã lô xuất', 'Shipment code')}</span>
                <input value={shipmentForm.batchCode} onChange={(event) => setShipmentForm((form) => ({ ...form, batchCode: event.target.value }))} placeholder={nextShipmentCode()} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{L('Ngày xuất', 'Export date')}</span>
                <input type="date" value={shipmentForm.exportDate} onChange={(event) => setShipmentForm((form) => ({ ...form, exportDate: event.target.value }))} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{L('Khách hàng / Đơn hàng', 'Customer / Order')}</span>
                <input value={shipmentForm.customerName} onChange={(event) => setShipmentForm((form) => ({ ...form, customerName: event.target.value }))} placeholder={L('Tên khách hàng hoặc mã đơn bán hàng', 'Customer name or sales order')} className="h-9 w-full rounded-md border border-slate-300 px-3 text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{L('Ghi chú', 'Note')}</span>
                <textarea rows={2} value={shipmentForm.note} onChange={(event) => setShipmentForm((form) => ({ ...form, note: event.target.value }))} placeholder={L('Ghi chú lô xuất hàng', 'Shipment note')} className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900" />
              </label>
            </div>
            <button onClick={createShipment} disabled={selectedShipmentCartons.length === 0} className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300">
              <Truck className="h-4 w-4" /> {L('Tạo lô xuất hàng', 'Create Shipment')}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between px-3 py-2">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-100">{L('Lịch sử xuất hàng', 'Shipment history')}</h3>
            <span className="font-mono text-[11px] font-medium text-slate-500">{shipments.length} {L('lô xuất', 'shipments')}</span>
          </div>
          <div className="overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-slate-100 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  <th className="border-y border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Mã lô', 'Shipment')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Ngày xuất', 'Export Date')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Khách hàng / Đơn hàng', 'Customer / Order')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-right dark:border-slate-800">{L('Số thùng', 'Cartons')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-right dark:border-slate-800">{L('Tổng QR', 'Total QR')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Ngày tạo', 'Created')}</th>
                  <th className="border-y border-slate-200 px-3 py-2 text-left dark:border-slate-800">{L('Thao tác', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {shipments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                      {L('Chưa có lịch sử xuất hàng.', 'No shipment history.')}
                    </td>
                  </tr>
                ) : (
                  shipments.map((shipment) => (
                    <tr key={shipment.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <td className="border-b border-slate-200 px-3 py-2 font-mono font-semibold text-emerald-800 dark:border-slate-800 dark:text-emerald-400">{shipment.batchCode}</td>
                      <td className="border-b border-slate-200 px-3 py-2 font-mono dark:border-slate-800">{shipment.exportDate}</td>
                      <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">{shipment.customerName || '-'}</td>
                      <td className="border-b border-slate-200 px-3 py-2 text-right font-mono font-semibold tabular-nums dark:border-slate-800">{shipment.cartonCount}</td>
                      <td className="border-b border-slate-200 px-3 py-2 text-right font-mono font-semibold tabular-nums dark:border-slate-800">{shipment.qrCount}</td>
                      <td className="border-b border-slate-200 px-3 py-2 font-mono tabular-nums dark:border-slate-800">{shipment.createdAt}</td>
                      <td className="border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                        <button onClick={() => exportShipment(shipment)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                          <Download className="h-3.5 w-3.5" /> {L('Xuất XLSX', 'Export XLSX')}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
