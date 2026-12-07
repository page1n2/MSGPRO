'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, Save } from 'lucide-react';

const SETTINGS_KEY = 'msg-mrp:qr-carton-settings:v1';

type ProductOption = {
  id: string;
  sku: string;
  name: string;
  modelCode: string;
  bomVersion?: string | null;
  hasBom?: boolean;
};

type QrCartonSettings = {
  cartonCodePrefix: string;
  productCode: string;
  qrRegex: string;
  targetQty: number;
};

const defaultSettings: QrCartonSettings = {
  cartonCodePrefix: 'BOX',
  productCode: '',
  qrRegex: '^.+$',
  targetQty: 10,
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildModelQrRegex(modelCode: string) {
  const model = modelCode.trim();
  if (!model) return '^.+$';
  return `^${escapeRegex(model)}[_-][A-Za-z0-9._-]{4,}$`;
}

export function QrCartonSettingsPanel() {
  const [settings, setSettings] = useState<QrCartonSettings>(defaultSettings);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [selectedSku, setSelectedSku] = useState('');
  const [loadState, setLoadState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [saved, setSaved] = useState(false);

  const selectedProduct = useMemo(
    () => products.find((product) => product.sku === selectedSku) ?? products.find((product) => product.sku === settings.productCode) ?? null,
    [products, selectedSku, settings.productCode]
  );

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<QrCartonSettings>;
      const next = {
        ...defaultSettings,
        ...stored,
        targetQty: Math.max(1, Number(stored.targetQty || defaultSettings.targetQty)),
      };
      setSettings(next);
      setSelectedSku(next.productCode || '');
    } catch {
      setSettings(defaultSettings);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadProducts() {
      setLoadState('loading');
      try {
        const response = await fetch('/api/qr-carton/products', { cache: 'no-store' });
        if (!response.ok) throw new Error('Không tải được BOM/MES2');
        const data = await response.json() as { products?: ProductOption[] };
        if (!alive) return;
        setProducts((data.products || []).filter((product) => product.sku));
        setLoadState('ok');
      } catch {
        if (!alive) return;
        setLoadState('error');
      }
    }
    loadProducts();
    return () => { alive = false; };
  }, []);

  function update(patch: Partial<QrCartonSettings>) {
    setSaved(false);
    setSettings((current) => ({ ...current, ...patch }));
  }

  function applyProduct(product: ProductOption) {
    setSelectedSku(product.sku);
    update({
      productCode: product.sku,
      qrRegex: buildModelQrRegex(product.modelCode || product.sku),
    });
  }

  function saveSettings() {
    const normalized = {
      cartonCodePrefix: settings.cartonCodePrefix.trim() || 'BOX',
      productCode: settings.productCode.trim(),
      qrRegex: settings.qrRegex.trim() || '^.+$',
      targetQty: Math.max(1, Number(settings.targetQty) || 1),
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
    setSettings(normalized);
    setSaved(true);
  }

  return (
    <div id="qr-carton-settings" className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 shadow-sm">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-blue-800">
            <PackageCheck className="h-5 w-5" />
            Cài đặt thùng
          </h2>
          <p className="mt-1 text-sm text-slate-600">Cấu hình mặc định cho màn quét QR sản phẩm vào thùng.</p>
        </div>
        <button onClick={saveSettings} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
          <Save className="h-4 w-4" /> Lưu cài đặt
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase text-slate-500">Chọn sản phẩm từ BOM / MES2</span>
          <select
            value={selectedSku}
            onChange={(event) => {
              const product = products.find((item) => item.sku === event.target.value);
              if (product) applyProduct(product);
              else setSelectedSku('');
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
          >
            <option value="">{loadState === 'loading' ? 'Đang tải BOM/MES2...' : 'Chọn SKU / Model'}</option>
            {products.map((product) => (
              <option key={product.sku} value={product.sku}>
                {product.sku} · {product.modelCode} · {product.name}{product.bomVersion ? ` · BOM ${product.bomVersion}` : ''}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-slate-500">
            {loadState === 'error' ? 'Không tải được BOM/MES2, vẫn có thể nhập tay.' : 'Chọn sản phẩm để tự sinh regex theo model.'}
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase text-slate-500">Prefix mã thùng</span>
          <input value={settings.cartonCodePrefix} onChange={(event) => update({ cartonCodePrefix: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase text-slate-500">Mã sản phẩm mặc định</span>
          <input value={settings.productCode} onChange={(event) => update({ productCode: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase text-slate-500">Số lượng trong thùng</span>
          <input type="number" min={1} value={settings.targetQty} onChange={(event) => update({ targetQty: Math.max(1, Number(event.target.value) || 1) })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
        </label>

        <label className="block md:col-span-2">
          <span className="mb-1.5 block text-xs font-bold uppercase text-slate-500">Regex QR sản phẩm</span>
          <input value={settings.qrRegex} onChange={(event) => update({ qrRegex: event.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm font-semibold text-slate-950 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
        <span>Gợi ý regex:</span>
        {[buildModelQrRegex(selectedProduct?.modelCode || settings.productCode), '^.+$', '^[A-Z0-9-]+$', '^SP-[A-Z0-9]+-[0-9]{6,}$'].map((regex) => (
          <button key={regex} onClick={() => update({ qrRegex: regex })} className="rounded-full border border-slate-300 bg-white px-3 py-1 font-mono hover:border-blue-400 hover:text-blue-700">
            {regex}
          </button>
        ))}
      </div>

      {saved ? (
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" /> Đã lưu. Thùng mới sẽ dùng cấu hình này.
        </div>
      ) : null}
    </div>
  );
}
