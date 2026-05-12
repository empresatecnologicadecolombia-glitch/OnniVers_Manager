import { getSupabase } from './supabase.js';
import { hasSupabase } from './config.js';
import { fetchPayPalSales } from './paypal.js';

export const SALE_CATEGORIES = ['Video', 'Libro', 'Elemento 3D'];

const LOCAL_SALES_KEY = 'onni_financial_sales_v1';

const toLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const normalizeSaleCategory = (value = '') => {
  const normalized = String(value).trim().toLowerCase();

  if (['video', 'videos', 'concierto', 'curso', 'cursos', 'ticket', 'stream'].some((token) => normalized.includes(token))) {
    return 'Video';
  }

  if (['libro', 'libros', 'biblioteca', 'ebook', 'book'].some((token) => normalized.includes(token))) {
    return 'Libro';
  }

  if (['3d', 'skin', 'elemento', 'modelo', 'avatar', 'premium'].some((token) => normalized.includes(token))) {
    return 'Elemento 3D';
  }

  return 'Video';
};

export const categoryFromAmount = (amount) => {
  if (amount <= 6) {
    return 'Libro';
  }

  if (amount <= 12) {
    return 'Video';
  }

  return 'Elemento 3D';
};

const readLocalSales = () => {
  try {
    const raw = localStorage.getItem(LOCAL_SALES_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalSales = (sales) => {
  localStorage.setItem(LOCAL_SALES_KEY, JSON.stringify(sales));
};

export const appendLocalSale = (sale) => {
  const next = [
    {
      id: sale.id ?? crypto.randomUUID(),
      title: sale.title ?? 'Venta PayPal',
      amount: sale.amount,
      category: sale.category,
      at: sale.at ?? new Date().toISOString(),
      source: sale.source ?? 'paypal',
      paypalOrderId: sale.paypalOrderId ?? null,
    },
    ...readLocalSales(),
  ].slice(0, 200);

  writeLocalSales(next);
  return next[0];
};

const mapPayPalSale = (sale) => ({
  id: sale.id,
  title: sale.title ?? `Venta ${sale.type}`,
  amount: sale.amount,
  category: normalizeSaleCategory(sale.type ?? sale.customId ?? sale.title ?? ''),
  label: sale.label ?? toLabel(sale.at),
  at: sale.at,
  source: 'paypal',
  paypalOrderId: sale.paypalOrderId ?? sale.id,
});

const fetchSupabaseSales = async () => {
  if (!hasSupabase) {
    return [];
  }

  const supabase = getSupabase();
  const sales = [];

  const compras = await supabase
    .from('compras')
    .select('id, monto, status, created_at, paypal_order_id, evento_virtual_id')
    .eq('status', 'paid')
    .order('created_at', { ascending: false })
    .limit(100);

  if (!compras.error && compras.data?.length) {
    compras.data.forEach((row) => {
      sales.push({
        id: row.id,
        title: 'Evento virtual',
        amount: Number(row.monto ?? 0),
        category: 'Video',
        label: toLabel(row.created_at),
        at: row.created_at,
        source: 'supabase',
        paypalOrderId: row.paypal_order_id,
      });
    });
  }

  const storeItems = await supabase
    .from('store_items')
    .select('id, item_type, title, sale_price, created_at')
    .order('created_at', { ascending: false })
    .limit(100);

  if (!storeItems.error && storeItems.data?.length) {
    storeItems.data.forEach((row) => {
      const category = row.item_type === 'biblioteca' ? 'Libro' : 'Video';
      sales.push({
        id: row.id,
        title: row.title ?? 'Producto tienda',
        amount: Number(row.sale_price ?? 0),
        category,
        label: toLabel(row.created_at),
        at: row.created_at,
        source: 'supabase',
        paypalOrderId: null,
      });
    });
  }

  return sales;
};

const demoSales = () => [
  { id: 'demo-1', title: 'Sala Canserbero 360', amount: 10, category: 'Video', label: 'Lun 18:00', at: new Date().toISOString(), source: 'demo' },
  { id: 'demo-2', title: 'Libro OnniVerso Vol.1', amount: 5, category: 'Libro', label: 'Mar 12:30', at: new Date().toISOString(), source: 'demo' },
  { id: 'demo-3', title: 'Skin neón avatar', amount: 15, category: 'Elemento 3D', label: 'Mié 20:10', at: new Date().toISOString(), source: 'demo' },
  { id: 'demo-4', title: 'Curso streaming', amount: 12, category: 'Video', label: 'Jue 16:45', at: new Date().toISOString(), source: 'demo' },
  { id: 'demo-5', title: 'Colección PDF', amount: 7, category: 'Libro', label: 'Vie 09:15', at: new Date().toISOString(), source: 'demo' },
  { id: 'demo-6', title: 'Modelo 3D lobby', amount: 14, category: 'Elemento 3D', label: 'Sáb 21:00', at: new Date().toISOString(), source: 'demo' },
];

export const summarizeSales = (sales) => {
  const total = sales.reduce((sum, sale) => sum + sale.amount, 0);
  const videos = sales.filter((sale) => sale.category === 'Video').reduce((sum, sale) => sum + sale.amount, 0);
  const books = sales.filter((sale) => sale.category === 'Libro').reduce((sum, sale) => sum + sale.amount, 0);
  const assets3d = sales.filter((sale) => sale.category === 'Elemento 3D').reduce((sum, sale) => sum + sale.amount, 0);

  return { total, videos, books, assets3d };
};

export const loadFinancialSales = async () => {
  const localSales = readLocalSales();
  const supabaseSales = await fetchSupabaseSales();
  let paypalSales = [];

  try {
    const remotePayPal = await fetchPayPalSales();
    if (remotePayPal?.length) {
      paypalSales = remotePayPal.map(mapPayPalSale);
    }
  } catch {
    paypalSales = [];
  }

  const merged = [...paypalSales, ...supabaseSales, ...localSales];
  if (merged.length) {
    return {
      sales: merged.sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime()),
      source: paypalSales.length ? 'paypal' : supabaseSales.length ? 'supabase' : 'local',
    };
  }

  return { sales: demoSales(), source: 'demo' };
};
