import { config, hasVercelHook } from '../lib/config.js';
import { qs, setButtonLoading, showToast } from '../lib/ui.js';

const appendLog = (logEl, message) => {
  const stamp = new Date().toLocaleTimeString('es-MX');
  logEl.textContent += `[${stamp}] ${message}\n`;
  logEl.scrollTop = logEl.scrollHeight;
};

export const mountDeployModule = (container) => {
  container.innerHTML = `
    <div class="glass-panel deploy-stage">
      <div>
        <h2 class="module-title">Despliegue Vercel</h2>
        <p class="module-subtitle">Dispara el redeploy del sitio principal de OnniVerso al instante.</p>
      </div>
      <button type="button" id="deploy-button" class="btn btn--hero">DEPLOVAR ACTUALIZACIÓN</button>
      <pre id="deploy-log" class="deploy-log" aria-live="polite"></pre>
    </div>
  `;

  const button = qs('#deploy-button', container);
  const logEl = qs('#deploy-log', container);

  button.addEventListener('click', async () => {
    if (!hasVercelHook) {
      showToast('Configura VITE_VERCEL_DEPLOY_HOOK en .env', 'error');
      appendLog(logEl, 'Falta el Deploy Hook de Vercel.');
      return;
    }

    setButtonLoading(button, true);
    appendLog(logEl, 'Enviando solicitud al Deploy Hook…');

    try {
      const response = await fetch(config.vercelDeployHook, { method: 'POST' });
      const payload = await response.text();

      if (!response.ok) {
        throw new Error(payload || `HTTP ${response.status}`);
      }

      appendLog(logEl, `Redeploy iniciado. Respuesta: ${payload || 'OK'}`);
      showToast('Redeploy de OnniVerso iniciado', 'success');
    } catch (error) {
      appendLog(logEl, `Error: ${error.message}`);
      showToast('No se pudo iniciar el redeploy', 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
};
