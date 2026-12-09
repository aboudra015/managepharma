// Petits outils d'affichage partagés par tous les écrans.

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const fcfa = (n) => `${nf.format(Math.round(n || 0)).replace(/ | /g, ' ')} FCFA`;
export const num = (n) => nf.format(Math.round(n || 0)).replace(/ | /g, ' ');

// Dates : on travaille en date locale (jamais toISOString pour "aujourd'hui").
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
export const dayOf = (isoDateTime) => { const d = new Date(isoDateTime); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dateFr = (iso) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
export const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);

// Toute valeur venant des données passe par esc() avant d'entrer dans du HTML.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}

// Fenêtre modale maison (alert/confirm sont bloqués dans certains navigateurs).
export function modal(title, bodyHtml, { wide = false, onOpen, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="Fermer">✕</button></header>
    <div class="modal-body">${bodyHtml}</div></div>`;
  const close = () => { if (!wrap.isConnected) return; wrap.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  const body = $('.modal-body', wrap);
  onOpen?.(body, close);
  $('input,select,textarea,button:not([data-close])', body)?.focus();
  return { body, close };
}

export function confirmer(question, onYes, { danger = false, label = 'Confirmer' } = {}) {
  modal('Confirmation', `<p>${esc(question)}</p><div class="actions"><button class="btn ghost" data-close>Annuler</button>
    <button class="btn ${danger ? 'danger' : ''}" id="ok">${esc(label)}</button></div>`, {
    onOpen: (b, close) => { $('#ok', b).onclick = () => { close(); onYes(); }; },
  });
}

// Lit un formulaire en objet ; les champs type=number deviennent des nombres.
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim();
  }
  return o;
}

export const options = (list, selected, { empty } = {}) =>
  (empty ? `<option value="">${esc(empty)}</option>` : '') +
  list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');

export const pill = (txt, kind) => `<span class="pill ${kind}">${esc(txt)}</span>`;

export function empty(msg) { return `<div class="empty">${esc(msg)}</div>`; }

// Copie dans le presse-papiers, avec repli si refusé.
export async function copier(text) {
  try { await navigator.clipboard.writeText(text); toast('Copié dans le presse-papiers'); }
  catch { toast('Copie refusée par le navigateur', 'warn'); }
}

export function telecharger(nom, contenu, type = 'application/json') {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenu], { type }));
    a.download = nom;
    document.body.append(a); a.click(); a.remove();
  } catch { toast('Téléchargement refusé ici : utilisez « Copier »', 'warn'); }
}

export function imprimer() {
  try { window.print(); } catch { toast('Impression indisponible dans cet aperçu', 'warn'); }
}
