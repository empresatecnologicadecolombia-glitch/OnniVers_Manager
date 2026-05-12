import { getSupabase } from '../lib/supabase.js';
import { hasSupabase } from '../lib/config.js';
import { escapeHtml, formatDate, qs } from '../lib/ui.js';

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

const resolveUsername = (profile) =>
  profile.full_name ?? profile.username ?? profile.user_name ?? profile.display_name ?? 'Sin nombre';

const isLiveStatusOnline = (value) => {
  if (!value) {
    return false;
  }

  const normalized = String(value).trim().toLowerCase();
  return normalized === 'en línea' || normalized === 'en linea' || normalized === 'online' || normalized === 'live';
};

const resolveOnline = (profile) => {
  if (profile.is_live === true) {
    return true;
  }

  if (isLiveStatusOnline(profile.live_status)) {
    return true;
  }

  const explicit = profile.is_online ?? profile.online;
  if (typeof explicit === 'boolean') {
    return explicit;
  }

  const heartbeat = profile.last_seen ?? profile.last_active ?? profile.updated_at;
  if (!heartbeat) {
    return false;
  }

  return Date.now() - new Date(heartbeat).getTime() < ONLINE_WINDOW_MS;
};

const resolveActivityAt = (profile) => profile.updated_at ?? profile.created_at ?? profile.registered_at;

const renderRows = (profiles) => {
  if (!profiles.length) {
    return '<tr><td colspan="4" class="empty-state">No hay usuarios que coincidan con el filtro.</td></tr>';
  }

  return profiles
    .map((profile) => {
      const online = resolveOnline(profile);
      const statusClass = online ? 'status-dot--online' : 'status-dot--offline';
      const statusLabel = profile.live_status?.trim() || (online ? 'Online' : 'Offline');

      return `
        <tr>
          <td>
            <span class="status-dot ${statusClass}" aria-hidden="true"></span>
            ${escapeHtml(statusLabel)}
          </td>
          <td>${escapeHtml(resolveUsername(profile))}</td>
          <td>${escapeHtml(formatDate(resolveActivityAt(profile)))}</td>
          <td>${escapeHtml(profile.id ?? '—')}</td>
        </tr>
      `;
    })
    .join('');
};

export const mountUsersModule = (container) => {
  container.innerHTML = `
    <div class="glass-panel" style="padding: 1rem;">
      <div class="module-header">
        <div>
          <h2 class="module-title">Usuarios en tiempo real</h2>
          <p class="module-subtitle">API Supabase · tabla <code>profiles</code> · canal realtime activo.</p>
        </div>
        <div class="toolbar">
          <span id="users-live-count" class="status-pill">0 usuarios</span>
          <div class="field">
            <label for="users-search">Buscar usuario</label>
            <input id="users-search" type="search" placeholder="Nombre de usuario" autocomplete="off" />
          </div>
          <div class="field">
            <label for="users-date">Última actividad</label>
            <input id="users-date" type="date" />
          </div>
        </div>
      </div>
      <div class="data-table-wrap glass-panel">
        <table class="data-table" aria-label="Usuarios">
          <thead>
            <tr>
              <th>Estado</th>
              <th>Usuario</th>
              <th>Última actividad</th>
              <th>ID</th>
            </tr>
          </thead>
          <tbody id="users-table-body">
            <tr><td colspan="4" class="empty-state">Cargando perfiles…</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const tableBody = qs('#users-table-body', container);
  const countEl = qs('#users-live-count', container);
  const searchInput = qs('#users-search', container);
  const dateInput = qs('#users-date', container);
  let profiles = [];
  let channel = null;
  let statusTimer = null;

  const applyFilters = () => {
    const query = searchInput.value.trim().toLowerCase();
    const dateValue = dateInput.value;

    const filtered = profiles.filter((profile) => {
      const username = resolveUsername(profile).toLowerCase();
      const matchesName = !query || username.includes(query);

      const activityAt = resolveActivityAt(profile);
      const matchesDate =
        !dateValue ||
        (activityAt && new Date(activityAt).toISOString().slice(0, 10) === dateValue);

      return matchesName && matchesDate;
    });

    const onlineCount = filtered.filter((profile) => resolveOnline(profile)).length;
    countEl.textContent = `${filtered.length} usuarios · ${onlineCount} en línea`;
    tableBody.innerHTML = renderRows(filtered);
  };

  const loadProfiles = async () => {
    if (!hasSupabase) {
      tableBody.innerHTML =
        '<tr><td colspan="4" class="empty-state">Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu archivo .env.</td></tr>';
      countEl.textContent = 'Sin conexión';
      return;
    }

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, live_status, updated_at')
      .order('updated_at', { ascending: false });

    if (error) {
      tableBody.innerHTML = `<tr><td colspan="4" class="empty-state">Error al cargar profiles: ${escapeHtml(error.message)}</td></tr>`;
      countEl.textContent = 'Error de API';
      return;
    }

    profiles = data ?? [];
    applyFilters();
  };

  const subscribeRealtime = () => {
    if (!hasSupabase) {
      return;
    }

    const supabase = getSupabase();
    channel = supabase
      .channel('profiles-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadProfiles();
      })
      .subscribe();
  };

  searchInput.addEventListener('input', applyFilters);
  dateInput.addEventListener('change', applyFilters);

  loadProfiles();
  subscribeRealtime();
  statusTimer = window.setInterval(applyFilters, 30_000);

  return () => {
    window.clearInterval(statusTimer);
    if (channel) {
      getSupabase()?.removeChannel(channel);
    }
  };
};
