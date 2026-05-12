import { config, hasSupabase } from '../lib/config.js';
import { getSupabase } from '../lib/supabase.js';
import { escapeHtml, qs, setButtonLoading, showToast } from '../lib/ui.js';

const openExternal = (url) => {
  if (!url) {
    return;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
};

export const mountIntegrationsModule = (container) => {
  container.innerHTML = `
    <div class="module-header">
      <div>
        <h2 class="module-title">Integraciones</h2>
        <p class="module-subtitle">Supabase y GitHub con controles separados.</p>
      </div>
    </div>
    <div class="cards-grid">
      <article class="glass-panel event-card integration-card">
        <div class="event-card__header">
          <h3 class="event-card__title">Supabase</h3>
          <span id="integrations-supabase-pill" class="status-pill">Comprobando…</span>
        </div>
        <p class="module-subtitle">Proyecto <code>${escapeHtml(config.supabaseProjectId || 'sin ref')}</code> · API y realtime.</p>
        <div class="toolbar integration-actions">
          <button type="button" class="btn" id="integrations-supabase-check">Verificar API</button>
          <button type="button" class="btn btn--ghost" id="integrations-supabase-dashboard">Abrir Dashboard</button>
        </div>
        <pre id="integrations-supabase-log" class="deploy-log" aria-live="polite"></pre>
      </article>
      <article class="glass-panel event-card integration-card">
        <div class="event-card__header">
          <h3 class="event-card__title">GitHub</h3>
          <span id="integrations-github-pill" class="status-pill">Comprobando…</span>
        </div>
        <p class="module-subtitle">Repo <code>${escapeHtml(config.githubRepo || 'sin repo')}</code> · integración con Supabase.</p>
        <div class="toolbar integration-actions">
          <button type="button" class="btn" id="integrations-github-supabase">Integración en Supabase</button>
          <button type="button" class="btn btn--ghost" id="integrations-github-repo">Abrir Repositorio</button>
        </div>
        <pre id="integrations-github-log" class="deploy-log" aria-live="polite"></pre>
      </article>
    </div>
  `;

  const supabasePill = qs('#integrations-supabase-pill', container);
  const githubPill = qs('#integrations-github-pill', container);
  const supabaseLog = qs('#integrations-supabase-log', container);
  const githubLog = qs('#integrations-github-log', container);

  const appendLog = (logEl, message) => {
    const stamp = new Date().toLocaleTimeString('es-MX');
    logEl.textContent += `[${stamp}] ${message}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  };

  const setPill = (pill, online, onlineLabel, offlineLabel) => {
    pill.textContent = online ? onlineLabel : offlineLabel;
    pill.classList.toggle('is-offline', !online);
  };

  const refreshSupabaseStatus = async () => {
    if (!hasSupabase) {
      setPill(supabasePill, false, '', 'Sin credenciales');
      appendLog(supabaseLog, 'Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.');
      return;
    }

    const supabase = getSupabase();
    const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });

    if (error) {
      setPill(supabasePill, false, '', 'API con error');
      appendLog(supabaseLog, `Error API: ${error.message}`);
      return;
    }

    setPill(supabasePill, true, 'API conectada', 'API desconectada');
    appendLog(supabaseLog, 'Conexión REST a profiles correcta.');
  };

  const refreshGithubStatus = async () => {
    if (!config.githubRepo) {
      setPill(githubPill, false, '', 'Repo no configurado');
      appendLog(githubLog, 'Define VITE_GITHUB_REPO en .env.');
      return;
    }

    try {
      const response = await fetch(`https://api.github.com/repos/${config.githubRepo}`, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = await response.json();
      setPill(githubPill, true, 'Repo accesible', 'Repo no accesible');
      appendLog(githubLog, `Repositorio activo: ${payload.full_name} (${payload.default_branch}).`);
    } catch (error) {
      setPill(githubPill, false, '', 'Repo no accesible');
      appendLog(githubLog, `No se pudo validar el repo: ${error.message}`);
    }
  };

  qs('#integrations-supabase-check', container)?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true);
    supabaseLog.textContent = '';
    await refreshSupabaseStatus();
    setButtonLoading(button, false);
    showToast('Chequeo Supabase completado', 'success');
  });

  qs('#integrations-supabase-dashboard', container)?.addEventListener('click', () => {
    openExternal(config.supabaseDashboardUrl);
  });

  qs('#integrations-github-supabase', container)?.addEventListener('click', () => {
    openExternal(config.supabaseGithubIntegrationUrl);
    appendLog(githubLog, 'Abriendo integración GitHub en Supabase…');
  });

  qs('#integrations-github-repo', container)?.addEventListener('click', () => {
    openExternal(config.githubRepoUrl);
    appendLog(githubLog, 'Abriendo repositorio en GitHub…');
  });

  refreshSupabaseStatus();
  refreshGithubStatus();
};
