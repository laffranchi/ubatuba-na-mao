/** One message at a time; with `action` it stays until used. */
export function toast(message, action) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.append(message);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn primary small-btn';
    button.textContent = action.label;
    button.addEventListener('click', () => { el.remove(); action.run(); });
    el.append(button);
  }
  (document.querySelector('dialog[open]') || document.body).append(el);
  if (!action) setTimeout(() => el.remove(), 3200);
  return el;
}
