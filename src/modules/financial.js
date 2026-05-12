import Chart from 'chart.js/auto';
import { config, hasPayPalApi } from '../lib/config.js';
import { isFinancialUnlocked, lockFinancial, unlockFinancial } from '../lib/auth.js';
import {
  PAYPAL_PRODUCTS,
  fetchPayPalSales,
  isPayPalGatewayReady,
  renderPayPalButtons,
} from '../lib/paypal.js';
import { escapeHtml, openModal, qs, setButtonLoading, showToast } from '../lib/ui.js';

const SAMPLE_SALES = [
  { label: 'Lun', amount: 5, type: 'Libro' },
  { label: 'Mar', amount: 8, type: 'Concierto' },
  { label: 'Mié', amount: 12, type: 'Libro' },
  { label: 'Jue', amount: 15, type: 'Concierto' },
  { label: 'Vie', amount: 7, type: 'Libro' },
  { label: 'Sáb', amount: 11, type: 'Concierto' },
  { label: 'Dom', amount: 9, type: 'Libro' },
];

let chartInstance = null;

const summarizeSales = (sales) => {
  const total = sales.reduce((sum, sale) => sum + sale.amount, 0);
  const books = sales.filter((sale) => sale.type === 'Libro').reduce((sum, sale) => sum + sale.amount, 0);
  const concerts = sales
    .filter((sale) => sale.type === 'Concierto' || sale.type === 'Premium')
    .reduce((sum, sale) => sum + sale.amount, 0);

  return { total, books, concerts };
};

const renderChart = (sales) => {
  const canvas = qs('#financial-chart');
  if (!canvas) {
    return;
  }

  chartInstance?.destroy();
  chartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: sales.map((sale) => sale.label),
      datasets: [
        {
          label: 'Ingresos USD',
          data: sales.map((sale) => sale.amount),
          backgroundColor: 'rgba(0, 212, 255, 0.45)',
          borderColor: 'rgba(168, 85, 247, 0.9)',
          borderWidth: 1,
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          suggestedMax: 15,
          ticks: {
            callback: (value) => `$${value}`,
            color: '#8b9bb8',
          },
          grid: { color: 'rgba(255,255,255,0.08)' },
        },
        x: {
          ticks: { color: '#8b9bb8' },
          grid: { display: false },
        },
      },
      plugins: {
        legend: { labels: { color: '#eef4ff' } },
      },
    },
  });
};

const renderSalesTable = (sales) => {
  const tableBody = qs('#financial-sales-body');
  if (!tableBody) {
    return;
  }

  if (!sales.length) {
    tableBody.innerHTML = '<tr><td colspan="3" class="empty-state">Sin ventas en el periodo.</td></tr>';
    return;
  }

  tableBody.innerHTML = sales
    .map(
      (sale) => `
        <tr>
          <td>${escapeHtml(sale.label)}</td>
          <td>${escapeHtml(sale.type)}</td>
          <td>$${sale.amount.toFixed(2)} USD</td>
        </tr>
      `,
    )
    .join('');
};

const mountPayPalGateway = async (container) => {
  const statusEl = qs('#paypal-gateway-status', container);
  const logEl = qs('#paypal-gateway-log', container);

  if (!isPayPalGatewayReady()) {
    statusEl.textContent = 'Pasarela no disponible';
    return;
  }

  statusEl.textContent = `Sandbox ${config.paypalMode} · SDK listo`;

  for (const product of PAYPAL_PRODUCTS) {
    const host = qs(`#paypal-button-${product.id}`, container);
    if (!host) {
      continue;
    }

    try {
      await renderPayPalButtons(host, product, (capture, error) => {
        if (error) {
          logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Error: ${error.message ?? error}\n`;
          showToast('Error en el pago PayPal', 'error');
          return;
        }

        const orderId = capture?.id ?? 'sin-id';
        logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Cobro ${product.label} $${product.amount.toFixed(2)} · orden ${orderId}\n`;
        showToast(`Pago ${product.label} capturado`, 'success');
      });
    } catch (error) {
      host.innerHTML = `<p class="module-subtitle">No se pudo renderizar el botón.</p>`;
      logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] ${product.label}: ${error.message}\n`;
    }
  }
};

const loadSales = async (container) => {
  const sourceEl = qs('#financial-source', container);
  const refreshButton = qs('#financial-refresh', container);

  setButtonLoading(refreshButton, true);

  try {
    const remoteSales = hasPayPalApi ? await fetchPayPalSales() : null;
    const sales = remoteSales?.length ? remoteSales : SAMPLE_SALES;
    const summary = summarizeSales(sales);

    qs('#financial-total', container).textContent = `$${summary.total.toFixed(2)} USD`;
    qs('#financial-books', container).textContent = `$${summary.books.toFixed(2)} USD`;
    qs('#financial-concerts', container).textContent = `$${summary.concerts.toFixed(2)} USD`;
    sourceEl.textContent = remoteSales?.length
      ? 'Fuente: API PayPal (últimos 30 días)'
      : 'Fuente: demo local ($5–$15 USD)';

    renderChart(sales);
    renderSalesTable(sales);
  } catch (error) {
    sourceEl.textContent = `API PayPal: ${error.message}`;
    showToast('No se pudo sincronizar PayPal', 'error');
    const summary = summarizeSales(SAMPLE_SALES);
    qs('#financial-total', container).textContent = `$${summary.total.toFixed(2)} USD`;
    qs('#financial-books', container).textContent = `$${summary.books.toFixed(2)} USD`;
    qs('#financial-concerts', container).textContent = `$${summary.concerts.toFixed(2)} USD`;
    renderChart(SAMPLE_SALES);
    renderSalesTable(SAMPLE_SALES);
  } finally {
    setButtonLoading(refreshButton, false);
  }
};

const renderDashboard = (container) => {
  const buyerHint = config.paypalSandboxBuyerEmail
    ? `Cuenta comprador sandbox: ${escapeHtml(config.paypalSandboxBuyerEmail)}`
    : 'Configura VITE_PAYPAL_SANDBOX_BUYER_EMAIL para recordar la cuenta de prueba.';

  container.innerHTML = `
    <div class="glass-panel" style="padding: 1rem;">
      <div class="module-header">
        <div>
          <h2 class="module-title">Panel Financiero PayPal</h2>
          <p class="module-subtitle" id="financial-source">Cargando ventas…</p>
        </div>
        <div class="toolbar">
          <button type="button" id="financial-refresh" class="btn btn--ghost">Sincronizar API</button>
          <button type="button" id="financial-lock" class="btn btn--ghost">Cerrar sesión</button>
        </div>
      </div>

      <article class="glass-panel event-card" style="margin-bottom: 1rem;">
        <div class="event-card__header">
          <h3 class="event-card__title">Pasarela PayPal</h3>
          <span id="paypal-gateway-status" class="status-pill">Inicializando…</span>
        </div>
        <p class="module-subtitle">${buyerHint}</p>
        <div class="cards-grid paypal-product-grid">
          ${PAYPAL_PRODUCTS.map(
            (product) => `
              <div class="glass-panel event-card">
                <h4 class="event-card__title">${escapeHtml(product.label)}</h4>
                <p class="metric-card__value">$${product.amount.toFixed(2)} USD</p>
                <div id="paypal-button-${product.id}" class="paypal-buttons-host"></div>
              </div>
            `,
          ).join('')}
        </div>
        <pre id="paypal-gateway-log" class="deploy-log" aria-live="polite"></pre>
      </article>

      <div class="metric-grid">
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Ingresos</p>
          <p id="financial-total" class="metric-card__value">$0.00 USD</p>
        </article>
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Libros</p>
          <p id="financial-books" class="metric-card__value">$0.00 USD</p>
        </article>
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Conciertos</p>
          <p id="financial-concerts" class="metric-card__value">$0.00 USD</p>
        </article>
      </div>
      <div class="glass-panel chart-wrap">
        <canvas id="financial-chart" aria-label="Gráfico de ingresos"></canvas>
      </div>
      <div class="data-table-wrap glass-panel" style="margin-top: 1rem;">
        <table class="data-table" aria-label="Historial de ventas">
          <thead>
            <tr>
              <th>Periodo</th>
              <th>Tipo</th>
              <th>Monto</th>
            </tr>
          </thead>
          <tbody id="financial-sales-body">
            <tr><td colspan="3" class="empty-state">Cargando…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  qs('#financial-lock', container)?.addEventListener('click', () => {
    lockFinancial();
    mountFinancialModule(container);
  });

  qs('#financial-refresh', container)?.addEventListener('click', () => loadSales(container));
  loadSales(container);
  mountPayPalGateway(container);
};

const showLoginModal = (container) => {
  openModal({
    title: 'Acceso Financiero',
    confirmLabel: 'Entrar',
    bodyHtml: `
      <div class="field">
        <label for="financial-user">Usuario</label>
        <input id="financial-user" type="text" value="${escapeHtml(config.financialUsername)}" autocomplete="username" />
      </div>
      <div class="field">
        <label for="financial-pass">Contraseña maestra</label>
        <input id="financial-pass" type="password" autocomplete="current-password" />
      </div>
    `,
    onConfirm: () => {
      const username = qs('#financial-user')?.value ?? '';
      const password = qs('#financial-pass')?.value ?? '';

      if (!unlockFinancial(username, password)) {
        showToast('Credenciales inválidas', 'error');
        return false;
      }

      mountFinancialModule(container);
      showToast('Acceso financiero concedido', 'success');
    },
  });
};

export const mountFinancialModule = (container) => {
  if (!isFinancialUnlocked()) {
    container.innerHTML = `
      <div class="glass-panel deploy-stage">
        <h2 class="module-title">Módulo Financiero</h2>
        <p class="module-subtitle">Sección protegida. Solo ${escapeHtml(config.financialUsername)}.</p>
        <button type="button" id="financial-open-login" class="btn">Abrir acceso</button>
      </div>
    `;

    qs('#financial-open-login', container)?.addEventListener('click', () => showLoginModal(container));
    return;
  }

  renderDashboard(container);
};
