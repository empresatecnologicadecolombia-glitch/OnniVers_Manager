import { getSupabase } from '../lib/supabase.js';
import { hasSupabase } from '../lib/config.js';
import { escapeHtml, qs } from '../lib/ui.js';

const fallbackRooms = [
  { room_name: 'Sala Principal', viewers: 0 },
  { room_name: 'Backstage VIP', viewers: 0 },
];

export const mountTrafficModule = (container) => {
  container.innerHTML = `
    <div class="glass-panel" style="padding: 1rem;">
      <div class="module-header">
        <div>
          <h2 class="module-title">Monitor de Tráfico</h2>
          <p class="module-subtitle">Espectadores conectados en tiempo real por sala de concierto.</p>
        </div>
        <span id="traffic-total" class="status-pill">0 en vivo</span>
      </div>
      <div id="traffic-grid" class="metric-grid"></div>
    </div>
  `;

  const grid = qs('#traffic-grid', container);
  const totalEl = qs('#traffic-total', container);
  let channel = null;

  const paint = (rooms) => {
    const total = rooms.reduce((sum, room) => sum + (room.viewers ?? 0), 0);
    totalEl.textContent = `${total} en vivo`;

    grid.innerHTML = rooms
      .map(
        (room) => `
          <article class="glass-panel metric-card">
            <p class="metric-card__label">${escapeHtml(room.room_name ?? 'Sala')}</p>
            <p class="metric-card__value">${room.viewers ?? 0}</p>
          </article>
        `,
      )
      .join('');
  };

  const loadTraffic = async () => {
    if (!hasSupabase) {
      paint(fallbackRooms);
      return;
    }

    const supabase = getSupabase();
    const { data, error } = await supabase.from('live_traffic').select('room_name, viewers');

    if (error || !data?.length) {
      paint(fallbackRooms);
      return;
    }

    paint(data);
  };

  const subscribe = () => {
    if (!hasSupabase) {
      return;
    }

    const supabase = getSupabase();
    channel = supabase
      .channel('traffic-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_traffic' }, () => {
        loadTraffic();
      })
      .subscribe();
  };

  loadTraffic();
  subscribe();

  const interval = window.setInterval(loadTraffic, 15_000);

  return () => {
    window.clearInterval(interval);
    if (channel) {
      getSupabase()?.removeChannel(channel);
    }
  };
};
