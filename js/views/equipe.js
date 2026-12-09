// Équipe : comptes, rôles, codes PIN et journal d'audit.
import * as db from '../store.js';
import * as m from '../metier.js';
import { $, $$, esc, modal, toast, options, formData, dateFr, heure } from '../ui.js';
import { ICONES } from '../icones.js';
import { PAGES } from '../app.js';

export default function equipe(el) {
  const users = db.all('users');
  const journal = db.all('audit').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60);
  el.innerHTML = `
  <header class="page-head"><h1>Équipe</h1><button class="btn" id="add">${ICONES.plus} Nouveau membre</button></header>
  <section class="user-grid wide">${users.map((u) => `<button class="user-tile ${u.actif ? '' : 'off'}" data-id="${esc(u.id)}" style="--c:${esc(u.couleur || '#0b7a55')}">
    <span class="avatar">${esc(u.nom.replace(/^Dr\s+/, '').split(' ').map((x) => x[0]).join('').slice(0, 2))}</span>
    <strong>${esc(u.nom)}</strong><small>${esc(m.ROLES[u.role]?.label)}${u.actif ? '' : ' · désactivé'}</small></button>`).join('')}</section>
  <section class="card scroll"><h2>Qui accède à quoi</h2>
    <table class="table matrix"><thead><tr><th>Rôle</th>${PAGES.map((p) => `<th>${esc(p.label)}</th>`).join('')}</tr></thead><tbody>
    ${Object.entries(m.ROLES).map(([k, r]) => `<tr><td>${esc(r.label)}</td>${PAGES.map((p) => `<td class="c">${r.acces.includes(p.id) ? '<span class="yes" aria-label="oui">●</span>' : '<span class="no" aria-label="non">·</span>'}</td>`).join('')}</tr>`).join('')}
    </tbody></table><p class="muted">Seuls les pharmaciens délivrent les produits classés ; les autres profils demandent leur visa avec code PIN.</p></section>
  <section class="card"><h2>Journal d'activité</h2>
    <ul class="mvts">${journal.map((a) => `<li><span class="nowrap">${dateFr(a.date)} ${heure(a.date)}</span><span><b>${esc(a.user)}</b> · ${esc(a.action)} <small>${esc(a.detail)}</small></span></li>`).join('') || '<li>Rien pour l\'instant.</li>'}</ul></section>`;
  const refresh = () => equipe(el);
  $('#add', el).onclick = () => editer(null, refresh);
  $$('.user-tile', el).forEach((b) => b.onclick = () => editer(b.dataset.id, refresh));
}

function editer(id, refresh) {
  const u = id ? db.get('users', id) : { role: 'vendeur', actif: true, couleur: '#0b7a55' };
  modal(id ? 'Modifier le membre' : 'Nouveau membre', `<form id="f" class="form two">
    <label class="full">Nom<input name="nom" value="${esc(u.nom || '')}" required></label>
    <label>Rôle<select name="role">${options(Object.entries(m.ROLES).map(([k, r]) => [k, r.label]), u.role)}</select></label>
    <label>Code PIN (4 à 6 chiffres)<input name="pin" inputmode="numeric" pattern="[0-9]{4,6}" value="${esc(u.pin || '')}" required></label>
    <label>Couleur<input type="color" name="couleur" value="${esc(u.couleur)}"></label>
    <label class="check"><input type="checkbox" name="actif" ${u.actif ? 'checked' : ''}> Compte actif</label>
    <div class="actions full"><button type="button" class="btn ghost" data-close>Annuler</button><button class="btn">Enregistrer</button></div></form>`, {
    onOpen: (b, close) => { $('#f', b).onsubmit = (e) => {
      e.preventDefault(); const d = formData(e.target);
      if (id === m.utilisateur().id && (!d.actif || d.role !== 'titulaire')) return toast('Vous ne pouvez pas retirer vos propres droits de titulaire', 'warn');
      db.put('users', { ...u, ...d }); m.audit(id ? 'membre modifié' : 'membre ajouté', d.nom); close(); toast('Enregistré'); refresh();
    }; },
  });
}
