import { config, hasGithubRepo, hasSupabase } from './lib/config.js';
import { getSupabase } from './lib/supabase.js';
import { qsa, qs } from './lib/ui.js';
import { mountUsersModule } from './modules/users.js';
import { mountDeployModule } from './modules/deploy.js';
import { mountPrizeRoomModule } from './modules/prize-room.js';
import { mountFinancialModule } from './modules/financial.js';
import { mountTrafficModule } from './modules/traffic.js';
import { mountPushModule } from './modules/push.js';
import { mountIntegrationsModule } from './modules/integrations.js';

const cleanups = new Map();

const modules = {
  users: mountUsersModule,
  deploy: mountDeployModule,
  'prize-room': mountPrizeRoomModule,
  financial: mountFinancialModule,
  traffic: mountTrafficModule,
  push: mountPushModule,
  integrations: mountIntegrationsModule,
};

const setSupabaseStatus = (online, label) => {
  const pill = qs('#supabase-status');
  if (!pill) {
    return;
  }

  pill.textContent = label ?? (online ? 'Supabase en vivo' : 'Supabase sin conexión');
  pill.classList.toggle('is-offline', !online);
};

const setGithubStatus = (online, label) => {
  const pill = qs('#github-status');
  if (!pill) {
    return;
  }

  pill.textContent = label ?? (online ? 'GitHub listo' : 'GitHub pendiente');
  pill.classList.toggle('is-offline', !online);
};

const activateModule = (moduleId) => {
  qsa('.nav-tab').forEach((tab) => {
    const isActive = tab.dataset.module === moduleId;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  qsa('.module-panel').forEach((panel) => {
    const isActive = panel.id === `module-${moduleId}`;
    panel.classList.toggle('is-active', isActive);
    panel.hidden = !isActive;
  });

  const mount = modules[moduleId];
  const panel = qs(`#module-${moduleId}`);
  if (!mount || !panel) {
    return;
  }

  cleanups.get(moduleId)?.();
  cleanups.delete(moduleId);

  const cleanup = mount(panel);
  if (typeof cleanup === 'function') {
    cleanups.set(moduleId, cleanup);
  }
};

const bindNavigation = () => {
  qsa('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const moduleId = tab.dataset.module;
      if (moduleId) {
        activateModule(moduleId);
      }
    });
  });
};

const refreshGithubStatus = async () => {
  if (!hasGithubRepo) {
    setGithubStatus(false, 'GitHub sin repo');
    return;
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${config.githubRepo}`, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    setGithubStatus(true, `GitHub · ${config.githubRepo}`);
  } catch {
    setGithubStatus(false, 'GitHub no accesible');
  }
};

const bootstrap = () => {
  bindNavigation();
  activateModule('users');
  refreshGithubStatus();

  if (!hasSupabase) {
    setSupabaseStatus(false, 'Supabase sin credenciales');
    return;
  }

  const supabase = getSupabase();
  setSupabaseStatus(true, 'Supabase conectando…');

  supabase
    .channel('manager-heartbeat')
    .on('system', {}, (payload) => {
      if (payload?.extension === 'postgres_changes') {
        setSupabaseStatus(true);
      }
    })
    .subscribe((status) => {
      setSupabaseStatus(status === 'SUBSCRIBED', status === 'SUBSCRIBED' ? 'Supabase en vivo' : 'Supabase reconectando…');
    });
};

bootstrap();
