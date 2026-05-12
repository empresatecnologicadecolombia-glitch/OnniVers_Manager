import Chart from 'chart.js/auto';
import { config } from '../lib/config.js';
import { PAYPAL_PRODUCTS, isPayPalGatewayReady, renderPayPalButtons } from '../lib/paypal.js';
import { SALE_CATEGORIES, appendLocalSale, loadFinancialSales, summarizeSales } from '../lib/sales.js';
import { escapeHtml, qs, qsa, setButtonLoading, showToast } from '../lib/ui.js';

let chartInstance = null;
let activeCategory = 'all';
let cachedSales = [];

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

const filterSales = (sales) => {
  if (activeCategory === 'all') {
    return sales;
  }

  return sales.filter((sale) => sale.category === activeCategory);
};

const renderSalesTable = (sales) => {
  const tableBody = qs('#financial-sales-body');
  if (!tableBody) {
    return;
  }

  const filtered = filterSales(sales);

  if (!filtered.length) {
    tableBody.innerHTML = '<tr><td colspan="4" class="empty-state">Sin ventas para este filtro.</td></tr>';
    return;
  }

  tableBody.innerHTML = filtered
    .map(
      (sale) => `
        <tr>
          <td>${escapeHtml(sale.label)}</td>
          <td>${escapeHtml(sale.title ?? sale.category)}</td>
          <td>${escapeHtml(sale.category)}</td>
          <td>$${sale.amount.toFixed(2)} USD</td>
        </tr>
      `,
    )
    .join('');
};

const updateMetrics = (container, sales) => {
  const summary = summarizeSales(sales);
  qs('#financial-total', container).textContent = `$${summary.total.toFixed(2)} USD`;
  qs('#financial-videos', container).textContent = `$${summary.videos.toFixed(2)} USD`;
  qs('#financial-books', container).textContent = `$${summary.books.toFixed(2)} USD`;
  qs('#financial-assets-3d', container).textContent = `$${summary.assets3d.toFixed(2)} USD`;
};

const paintSales = (container) => {
  const filtered = filterSales(cachedSales);
  updateMetrics(container, cachedSales);
  renderChart(filtered.length ? filtered : cachedSales);
  renderSalesTable(cachedSales);
};

const bindCategoryFilters = (container) => {
  qsa('[data-sale-filter]', container).forEach((button) => {
    button.addEventListener('click', () => {
      activeCategory = button.dataset.saleFilter ?? 'all';
      qsa('[data-sale-filter]', container).forEach((item) => {
        item.classList.toggle('is-active', item === button);
      });
      paintSales(container);
    });
  });
};

const mountPayPalGateway = async (container) => {
  const statusEl = qs('#paypal-gateway-status', container);
  const logEl = qs('#paypal-gateway-log', container);

  if (!isPayPalGatewayReady()) {
    statusEl.textContent = 'Pasarela no disponible';
    return;
  }

  statusEl.textContent = `PayPal ${config.paypalMode} activo`;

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
        appendLocalSale({
          title: product.label,
          amount: product.amount,
          category: product.category,
          paypalOrderId: orderId,
        });

        logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] ${product.category} · ${product.label} $${product.amount.toFixed(2)} · orden ${orderId}\n`;
        showToast(`Venta ${product.category} registrada`, 'success');
        loadSales(container);
      });
    } catch (error) {
      host.innerHTML = '<p class="module-subtitle">No se pudo renderizar el botón.</p>';
      logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] ${product.label}: ${error.message}\n`;
    }
  }
};

const loadSales = async (container) => {
  const sourceEl = qs('#financial-source', container);
  const refreshButton = qs('#financial-refresh', container);

  setButtonLoading(refreshButton, true);

  try {
    const { sales, source } = await loadFinancialSales();
    cachedSales = sales;

    const sourceLabel = {
      paypal: 'Fuente: API PayPal + ventas digitales',
      supabase: 'Fuente: Supabase (compras y tienda)',
      local: 'Fuente: ventas capturadas en este panel',
      demo: 'Fuente: demo local (videos, libros y 3D)',
    };

    sourceEl.textContent = sourceLabel[source] ?? sourceLabel.demo;
    paintSales(container);
  } catch (error) {
    sourceEl.textContent = `Error al cargar ventas: ${error.message}`;
    showToast('No se pudieron cargar las ventas', 'error');
  } finally {
    setButtonLoading(refreshButton, false);
  }
};

const renderDashboard = (container) => {
  const buyerHint = config.paypalSandboxBuyerEmail
    ? `Cuenta comprador sandbox: ${escapeHtml(config.paypalSandboxBuyerEmail)}`
    : 'Sandbox PayPal listo para pruebas de cobro.';

  container.innerHTML = `
    <div class="glass-panel" style="padding: 1rem;">
      <article id="paypal-gateway-panel" class="glass-panel event-card paypal-live-panel">
        <div class="event-card__header">
          <div>
            <h2 class="module-title">Panel PayPal</h2>
            <p class="module-subtitle">Pasarela abierta en Finanzas · ${escapeHtml(config.paypalMode)}</p>
          </div>
          <span id="paypal-gateway-status" class="status-pill">Inicializando…</span>
        </div>
        <p class="module-subtitle">${buyerHint}</p>
        <div class="toolbar">
          <button type="button" id="paypal-open-sandbox" class="btn btn--ghost">Abrir PayPal Sandbox</button>
          <button type="button" id="paypal-open-developer" class="btn btn--ghost">Developer Dashboard</button>
        </div>
        <div class="cards-grid paypal-product-grid">
          ${PAYPAL_PRODUCTS.map(
            (product) => `
              <div class="glass-panel event-card">
                <h4 class="event-card__title">${escapeHtml(product.label)}</h4>
                <p class="module-subtitle">${escapeHtml(product.category)}</p>
                <p class="metric-card__value">$${product.amount.toFixed(2)} USD</p>
                <div id="paypal-button-${product.id}" class="paypal-buttons-host"></div>
              </div>
            `,
          ).join('')}
        </div>
        <pre id="paypal-gateway-log" class="deploy-log" aria-live="polite"></pre>
      </article>

      <div class="module-header" style="margin-top: 1rem;">
        <div>
          <h2 class="module-title">Ventas digitales</h2>
          <p class="module-subtitle" id="financial-source">Cargando ventas…</p>
        </div>
        <div class="toolbar">
          <button type="button" id="financial-refresh" class="btn btn--ghost">Actualizar ventas</button>
        </div>
      </div>

      <div class="toolbar" style="margin-bottom: 1rem;">
        <button type="button" class="nav-tab is-active" data-sale-filter="all">Todos</button>
        ${SALE_CATEGORIES.map(
          (category) => `
            <button type="button" class="nav-tab" data-sale-filter="${escapeHtml(category)}">${escapeHtml(category)}</button>
          `,
        ).join('')}
      </div>

      <div class="metric-grid">
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Ingresos</p>
          <p id="financial-total" class="metric-card__value">$0.00 USD</p>
        </article>
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Videos</p>
          <p id="financial-videos" class="metric-card__value">$0.00 USD</p>
        </article>
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Libros</p>
          <p id="financial-books" class="metric-card__value">$0.00 USD</p>
        </article>
        <article class="glass-panel metric-card">
          <p class="metric-card__label">Elementos 3D</p>
          <p id="financial-assets-3d" class="metric-card__value">$0.00 USD</p>
        </article>
      </div>

      <div class="glass-panel chart-wrap">
        <canvas id="financial-chart" aria-label="Gráfico de ingresos"></canvas>
      </div>
      <div class="data-table-wrap glass-panel" style="margin-top: 1rem;">
        <table class="data-table" aria-label="Historial de ventas">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Monto</th>
            </tr>
          </thead>
          <tbody id="financial-sales-body">
            <tr><td colspan="4" class="empty-state">Cargando…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  qs('#paypal-open-sandbox', container)?.addEventListener('click', () => {
    window.open(config.paypalSandboxUrl, '_blank', 'noopener,noreferrer');
  });

  qs('#paypal-open-developer', container)?.addEventListener('click', () => {
    window.open(config.paypalDeveloperUrl, '_blank', 'noopener,noreferrer');
  });

  qs('#financial-refresh', container)?.addEventListener('click', () => loadSales(container));
  bindCategoryFilters(container);
  loadSales(container);
  mountPayPalGateway(container);
  qs('#paypal-gateway-panel', container)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

export const mountFinancialModule = (container) => {
  renderDashboard(container);
};
