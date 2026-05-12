export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];

export const escapeHtml = (value = '') =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const formatDate = (value) => {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const setButtonLoading = (button, isLoading) => {
  if (!button) {
    return;
  }

  button.classList.toggle('is-loading', isLoading);
  button.disabled = isLoading;
};

export const showToast = (message, type = 'success') => {
  const root = qs('#toast-root');
  if (!root) {
    return;
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  root.append(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 4200);
};

export const openModal = ({ title, bodyHtml, onConfirm, confirmLabel = 'Confirmar' }) => {
  const root = qs('#modal-root');
  if (!root) {
    return () => {};
  }

  root.innerHTML = `
    <div class="glass-panel modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <h2 id="modal-title" class="modal__title">${escapeHtml(title)}</h2>
      <div class="modal__body">${bodyHtml}</div>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-action="cancel">Cancelar</button>
        <button type="button" class="btn" data-action="confirm">${escapeHtml(confirmLabel)}</button>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };

  qs('[data-action="cancel"]', root)?.addEventListener('click', close);
  qs('[data-action="confirm"]', root)?.addEventListener('click', async () => {
    const result = await onConfirm?.();
    if (result !== false) {
      close();
    }
  });

  return close;
};
