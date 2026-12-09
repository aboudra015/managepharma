// Ordonnancier et registre des produits classés (à présenter en cas d'inspection).
import * as db from '../store.js';
import { $, $$, esc, modal, dateFr, heure, today, addDays, imprimer } from '../ui.js';
import { ICONES } from '../icones.js';
import { montrerTicket } from './caisse.js';

let vue = 'tous';
export default function ordonnances(el) {
  el.innerHTML = `
  <header class="page-head"><div><h1>Ordonnances</h1><p class="muted">Ordonnancier numéroté en continu. Les ordonnances se saisissent à la caisse, au moment de la délivrance.</p></div>
    <button class="btn ghost" id="print">${ICONES.imprimer} Imprimer le registre</button></header>
  <div class="toolbar">
    <div class="chips"><button class="chip ${vue === 'tous' ? 'on' : ''}" data-v="tous">Ordonnancier complet</button><button class="chip ${vue === 'classes' ? 'on' : ''}" data-v="classes">Registre des produits classés</button></div>
    <label>Du<input type="date" id="du" value="${addDays(today(), -30)}"></label><label>au<input type="date" id="au" value="${today()}"></label>
  </div>
  <div class="card scroll printable"><table class="table stack"><thead><tr><th class="r">N°</th><th>Date</th><th>Patient</th><th>Prescripteur</th><th>Délivré</th><th>Pharmacien</th></tr></thead><tbody></tbody></table></div>`;
  function lignes() {
    const du = $('#du', el).value, au = $('#au', el).value;
    const list = db.find('ordonnances', (o) => o.date.slice(0, 10) >= du && o.date.slice(0, 10) <= au && (vue === 'tous' || o.classe)).sort((a, b) => b.date.localeCompare(a.date));
    $('tbody', el).innerHTML = list.map((o) => `<tr class="clic" data-id="${esc(o.id)}"><td class="r">${esc(db.numDoc(o))}</td><td class="nowrap">${dateFr(o.date)} ${heure(o.date)}</td>
      <td>${esc(o.patient)}${o.age ? ` <small>(${esc(o.age)} ans)</small>` : ''}</td><td>${esc(o.prescripteur)}</td>
      <td>${o.lignes.map((l) => `${esc(l.nom)} × ${esc(l.qte)} <small>(lot ${esc(l.lots)})</small>`).join('<br>')}</td><td>${esc(o.visa || o.pharmacien || '')}</td></tr>`).join('')
      || '<tr><td colspan="6"><div class="empty">Aucune ordonnance sur la période.</div></td></tr>';
  }
  $$('.chip', el).forEach((c) => c.onclick = () => { vue = c.dataset.v; ordonnances(el); });
  $('#du', el).onchange = lignes; $('#au', el).onchange = lignes;
  $('#print', el).onclick = imprimer;
  $('tbody', el).onclick = (e) => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const o = db.get('ordonnances', tr.dataset.id); const v = db.get('ventes', o.venteId);
    if (v) montrerTicket(v); else modal('Ordonnance', `<p>N° ${esc(db.numDoc(o))}</p>`);
  };
  lignes();
}
