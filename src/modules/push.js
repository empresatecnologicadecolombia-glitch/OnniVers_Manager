import { config, hasPushApi, hasSupabase } from '../lib/config.js';
import { getSupabase } from '../lib/supabase.js';
import { qs, setButtonLoading, showToast } from '../lib/ui.js';

export const mountPushModule = (container) => {
  container.innerHTML = `
    <div class="glass-panel" style="padding: 1rem; max-width: 760px;">
      <div class="module-header">
        <div>
          <h2 class="module-title">Notificador Push</h2>
          <p class="module-subtitle">Envía un mensaje a todos los dispositivos con la app OnniVerso.</p>
        </div>
      </div>
      <div class="field">
        <label for="push-title">Título</label>
        <input id="push-title" type="text" placeholder="OnniVerso Live" />
      </div>
      <div class="field" style="margin-top: 0.75rem;">
        <label for="push-message">Mensaje</label>
        <textarea id="push-message" rows="4" placeholder="¡El concierto empieza en 5 minutos!"></textarea>
      </div>
      <div class="toolbar" style="margin-top: 1rem;">
        <button type="button" id="push-send" class="btn">Enviar notificación</button>
      </div>
      <pre id="push-log" class="deploy-log" style="margin-top: 1rem;" aria-live="polite"></pre>
    </div>
  `;

  const button = qs('#push-send', container);
  const logEl = qs('#push-log', container);

  button.addEventListener('click', async () => {
    const title = qs('#push-title', container)?.value?.trim() ?? 'OnniVerso';
    const message = qs('#push-message', container)?.value?.trim() ?? '';

    if (!message) {
      showToast('Escribe un mensaje antes de enviar', 'error');
      return;
    }

    setButtonLoading(button, true);

    try {
      if (hasPushApi) {
        const response = await fetch(config.pushApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, message }),
        });

        if (!response.ok) {
          throw new Error(`Push API HTTP ${response.status}`);
        }

        logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Enviado vía API personalizada.\n`;
      } else if (hasSupabase) {
        const supabase = getSupabase();
        const { error } = await supabase.from('push_broadcasts').insert({
          title,
          message,
          sent_at: new Date().toISOString(),
        });

        if (error) {
          throw new Error(error.message);
        }

        logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Encolado en Supabase push_broadcasts.\n`;
      } else {
        logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Demo local: ${title} — ${message}\n`;
      }

      showToast('Notificación enviada', 'success');
    } catch (error) {
      logEl.textContent += `[${new Date().toLocaleTimeString('es-MX')}] Error: ${error.message}\n`;
      showToast('No se pudo enviar la notificación', 'error');
    } finally {
      setButtonLoading(button, false);
    }
  });
};
