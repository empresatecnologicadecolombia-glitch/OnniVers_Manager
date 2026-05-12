import { getSupabase } from '../lib/supabase.js';
import { hasSupabase } from '../lib/config.js';
import { escapeHtml, qs, qsa, showToast } from '../lib/ui.js';

const LOCAL_KEY = 'onni_prize_room_events';

const defaultEvents = () => [
  {
    id: crypto.randomUUID(),
    room_name: 'Sala Principal',
    event_at: '',
    stream_key: '',
    video_url: '',
    is_active: false,
  },
];

const readLocalEvents = () => {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) {
      return defaultEvents();
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length ? parsed : defaultEvents();
  } catch {
    return defaultEvents();
  }
};

const writeLocalEvents = (events) => {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(events));
};

const toDatetimeLocal = (value) => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
};

const renderCard = (event) => `
  <article class="glass-panel event-card" data-event-id="${escapeHtml(event.id)}">
    <div class="event-card__header">
      <h3 class="event-card__title">${escapeHtml(event.room_name || 'Nueva sala')}</h3>
      <label class="toggle" title="Activar en la app Android">
        <input type="checkbox" data-field="is_active" ${event.is_active ? 'checked' : ''} />
        <span class="toggle__track"></span>
      </label>
    </div>
    <div class="field">
      <label>Nombre de la Sala / Artista</label>
      <input data-field="room_name" value="${escapeHtml(event.room_name ?? '')}" placeholder="Artista o sala" />
    </div>
    <div class="field">
      <label>Fecha y Hora del evento</label>
      <input data-field="event_at" type="datetime-local" value="${escapeHtml(toDatetimeLocal(event.event_at))}" />
    </div>
    <div class="field">
      <label>Campo Maestro (Stream Key OBS)</label>
      <input data-field="stream_key" value="${escapeHtml(event.stream_key ?? '')}" placeholder="Pega la Stream Key" />
    </div>
    <div class="field">
      <label>Video / enlace promocional</label>
      <input data-field="video_url" value="${escapeHtml(event.video_url ?? '')}" placeholder="https://…" />
    </div>
    <div class="toolbar">
      <button type="button" class="btn btn--ghost" data-action="remove">Eliminar</button>
      <button type="button" class="btn" data-action="save">Guardar tarjeta</button>
    </div>
    <p class="module-subtitle">Estado Android: ${event.is_active ? 'Activa para usuarios finales' : 'Inactiva'}</p>
  </article>
`;

export const mountPrizeRoomModule = (container) => {
  container.innerHTML = `
    <div class="module-header">
      <div>
        <h2 class="module-title">Sala de Premios</h2>
        <p class="module-subtitle">Conciertos y asociados · control de Stream Key y activación en Android.</p>
      </div>
      <button type="button" id="prize-add-card" class="btn">Nueva tarjeta</button>
    </div>
    <div id="prize-cards" class="cards-grid"></div>
  `;

  const cardsRoot = qs('#prize-cards', container);
  let events = readLocalEvents();
  let channel = null;

  const persist = async (nextEvents) => {
    events = nextEvents;
    writeLocalEvents(events);

    if (!hasSupabase) {
      return;
    }

    const supabase = getSupabase();
    const { error } = await supabase.from('prize_room_events').upsert(
      events.map((event) => ({
        id: event.id,
        room_name: event.room_name,
        event_at: event.event_at || null,
        stream_key: event.stream_key,
        video_url: event.video_url,
        is_active: event.is_active,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'id' },
    );

    if (error) {
      showToast(`Supabase: ${error.message}`, 'error');
    }
  };

  const paint = () => {
    cardsRoot.innerHTML = events.map(renderCard).join('');

    qsa('[data-event-id]', cardsRoot).forEach((card) => {
      const eventId = card.dataset.eventId;

      card.addEventListener('change', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) {
          return;
        }

        const field = target.dataset.field;
        if (!field) {
          return;
        }

        const next = events.map((item) => {
          if (item.id !== eventId) {
            return item;
          }

          return {
            ...item,
            [field]: field === 'is_active' ? target.checked : target.value,
          };
        });

        events = next;

        if (field === 'is_active') {
          persist(next);
          paint();
          showToast(target.checked ? 'Tarjeta activada en Android' : 'Tarjeta desactivada', 'success');
        }
      });

      qs('[data-action="save"]', card)?.addEventListener('click', async () => {
        const snapshot = events.map((item) => {
          if (item.id !== eventId) {
            return item;
          }

          const fields = qsa('[data-field]', card);
          const updated = { ...item };
          fields.forEach((field) => {
            const key = field.dataset.field;
            if (!key) {
              return;
            }

            if (field instanceof HTMLInputElement && field.type === 'checkbox') {
              updated[key] = field.checked;
            } else if (field instanceof HTMLInputElement) {
              updated[key] = field.value;
            }
          });

          return updated;
        });

        await persist(snapshot);
        events = snapshot;
        paint();
        showToast('Tarjeta guardada', 'success');
      });

      qs('[data-action="remove"]', card)?.addEventListener('click', async () => {
        const snapshot = events.filter((item) => item.id !== eventId);
        await persist(snapshot);
        events = snapshot;
        paint();
      });
    });
  };

  const loadFromSupabase = async () => {
    if (!hasSupabase) {
      paint();
      return;
    }

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('prize_room_events')
      .select('*')
      .order('event_at', { ascending: true });

    if (!error && data?.length) {
      events = data;
      writeLocalEvents(events);
    }

    paint();

    channel = supabase
      .channel('prize-room-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'prize_room_events' }, () => {
        loadFromSupabase();
      })
      .subscribe();
  };

  qs('#prize-add-card', container)?.addEventListener('click', async () => {
    const snapshot = [
      ...events,
      {
        id: crypto.randomUUID(),
        room_name: '',
        event_at: '',
        stream_key: '',
        video_url: '',
        is_active: false,
      },
    ];

    await persist(snapshot);
    paint();
  });

  loadFromSupabase();

  return () => {
    if (channel) {
      getSupabase()?.removeChannel(channel);
    }
  };
};
