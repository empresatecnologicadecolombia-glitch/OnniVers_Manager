import { loadScript } from '@paypal/paypal-js';
import { config, hasPayPalApi } from './config.js';

export const PAYPAL_PRODUCTS = [
  { id: 'libro', label: 'Libro', amount: 5 },
  { id: 'concierto', label: 'Concierto', amount: 10 },
  { id: 'premium', label: 'Premium', amount: 15 },
];

const getApiBase = () =>
  config.paypalMode === 'production' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

const getSdkClientId = () => {
  if (config.paypalClientId) {
    return config.paypalClientId;
  }

  return config.paypalMode === 'sandbox' ? 'test' : '';
};

export const isPayPalGatewayReady = () => Boolean(getSdkClientId());

export const loadPayPalGateway = async () => {
  const clientId = getSdkClientId();
  if (!clientId) {
    return null;
  }

  return loadScript({
    clientId,
    currency: 'USD',
    intent: 'capture',
    components: 'buttons',
  });
};

const getAccessToken = async () => {
  const credentials = btoa(`${config.paypalClientId}:${config.paypalClientSecret}`);
  const response = await fetch(`${getApiBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    throw new Error(`OAuth PayPal HTTP ${response.status}`);
  }

  const payload = await response.json();
  return payload.access_token;
};

const inferSaleType = (amount) => {
  if (amount <= 6) {
    return 'Libro';
  }

  if (amount <= 12) {
    return 'Concierto';
  }

  return 'Premium';
};

const toChartLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('es-MX', { weekday: 'short' });
};

export const fetchPayPalSales = async () => {
  if (!hasPayPalApi) {
    return null;
  }

  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 30);

  const params = new URLSearchParams({
    start_date: start.toISOString(),
    end_date: end.toISOString(),
    fields: 'all',
    page_size: '100',
    transaction_status: 'S',
  });

  const token = await getAccessToken();
  const response = await fetch(`${getApiBase()}/v1/reporting/transactions?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Reporting PayPal HTTP ${response.status}`);
  }

  const payload = await response.json();
  const rows = payload.transaction_details ?? [];

  return rows
    .map((row) => {
      const info = row.transaction_info ?? {};
      const amount = Number.parseFloat(info.transaction_amount?.value ?? '0');
      if (!Number.isFinite(amount) || amount <= 0) {
        return null;
      }

      return {
        id: info.transaction_id ?? crypto.randomUUID(),
        label: toChartLabel(info.transaction_initiation_date ?? info.transaction_updated_date),
        amount,
        type: inferSaleType(amount),
        at: info.transaction_initiation_date ?? info.transaction_updated_date ?? null,
      };
    })
    .filter(Boolean)
    .sort((left, right) => new Date(right.at).getTime() - new Date(left.at).getTime());
};

export const renderPayPalButtons = async (container, product, onApproved) => {
  const paypal = await loadPayPalGateway();
  if (!paypal?.Buttons || !container) {
    throw new Error('No se pudo cargar el SDK de PayPal');
  }

  container.innerHTML = '';

  return paypal.Buttons({
    fundingSource: paypal.FUNDING?.PAYPAL,
    style: {
      layout: 'vertical',
      color: 'gold',
      shape: 'pill',
      label: 'pay',
    },
    createOrder: (_data, actions) =>
      actions.order.create({
        purchase_units: [
          {
            description: `${product.label} OnniVerso`,
            custom_id: product.id,
            amount: {
              currency_code: 'USD',
              value: product.amount.toFixed(2),
            },
          },
        ],
      }),
    onApprove: async (_data, actions) => {
      const capture = await actions.order.capture();
      onApproved?.(capture);
    },
    onError: (error) => {
      onApproved?.(null, error);
    },
  }).render(container);
};
