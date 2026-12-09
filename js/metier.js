// Règles métier de l'officine : prix, stock par lots, ventes, tiers payant.
// Aucun écran ici : ce fichier se teste et se relit seul.

import * as db from './store.js';
import { today, daysBetween, dayOf } from './ui.js';

// ---------- Utilisateurs et rôles ----------
export const ROLES = {
  titulaire: { label: 'Pharmacien titulaire', acces: ['accueil', 'caisse', 'stock', 'ordonnances', 'commandes', 'clients', 'rapports', 'equipe', 'reglages'] },
  adjoint: { label: 'Pharmacien adjoint', acces: ['accueil', 'caisse', 'stock', 'ordonnances', 'commandes', 'clients', 'rapports'] },
  vendeur: { label: 'Vendeur / auxiliaire', acces: ['accueil', 'caisse', 'stock', 'ordonnances', 'clients'] },
  caissier: { label: 'Caissier', acces: ['accueil', 'caisse'] },
  stock: { label: 'Gestionnaire de stock', acces: ['accueil', 'stock', 'commandes'] },
};
// Seuls les pharmaciens délivrent les produits classés (listes I, II, stupéfiants).
export const peutDelivrerClasses = (u) => ['titulaire', 'adjoint'].includes(u?.role);

let courant = null;
export const utilisateur = () => courant;
export function connecter(userId, pin) {
  const u = db.get('users', userId);
  if (!u || !u.actif || String(u.pin) !== String(pin)) return false;
  courant = u;
  try { sessionStorage.setItem('mp-user', u.id); } catch {}
  audit('connexion', u.nom);
  return true;
}
// Réservé au jeu de démonstration.
export function agirEnTantQue(u) { courant = u; }
export function reprendreSession() {
  try { const id = sessionStorage.getItem('mp-user'); const u = id && db.get('users', id); if (u?.actif) courant = u; } catch {}
  return courant;
}
export function deconnecter() { audit('déconnexion', courant?.nom); courant = null; try { sessionStorage.removeItem('mp-user'); } catch {} }
export const autorise = (page) => !!courant && ROLES[courant.role]?.acces.includes(page);

export function audit(action, detail = '') {
  db.put('audit', { date: new Date().toISOString(), userId: courant?.id, user: courant?.nom || '', action, detail: String(detail) });
}

// ---------- Catalogue et prix ----------
export const CATEGORIES = {
  specialite: 'Spécialité',
  generique: 'Générique (DCI)',
  parapharmacie: 'Parapharmacie',
  materiel: 'Matériel médical',
};
export const CLASSES = {
  libre: 'Vente libre',
  liste2: 'Liste II',
  liste1: 'Liste I',
  stupefiant: 'Stupéfiant / psychotrope',
};
export const estClasse = (p) => p.classe && p.classe !== 'libre';

const arrondi5 = (n) => Math.round(n / 5) * 5;
// Prix conseillé = prix d'achat × coefficient de la catégorie, plafonné au prix réglementé.
export function prixConseille(p) {
  const coef = Number(db.params().coefficients?.[p.categorie]) || 1.3;
  const prix = arrondi5((p.prixAchat || 0) * coef);
  return p.prixPlafond ? Math.min(prix, p.prixPlafond) : prix;
}
export function erreurPrix(p) {
  if (!p.prixVente || p.prixVente <= 0) return 'Le prix de vente est obligatoire.';
  if (p.prixPlafond && p.prixVente > p.prixPlafond) return `Le prix dépasse le plafond réglementé (${p.prixPlafond} FCFA).`;
  return null;
}

// ---------- Stock par lots ----------
export const lotsDe = (produitId) => db.find('lots', (l) => l.produitId === produitId && l.qte > 0);
export const estPerime = (lot, jour = today()) => lot.peremption < jour;
export const stockVendable = (produitId) => lotsDe(produitId).filter((l) => !estPerime(l)).reduce((s, l) => s + l.qte, 0);
export const stockTotal = (produitId) => lotsDe(produitId).reduce((s, l) => s + l.qte, 0);
export function prochainePeremption(produitId) {
  const l = lotsDe(produitId).filter((x) => !estPerime(x)).sort((a, b) => a.peremption.localeCompare(b.peremption))[0];
  return l?.peremption || null;
}

// État d'un produit pour le code couleur (vert / orange / rouge).
export function etatProduit(p) {
  const st = stockVendable(p.id);
  const per = prochainePeremption(p.id);
  const alerte = Number(db.params().alertePeremptionJours) || 90;
  const perimes = lotsDe(p.id).some((l) => estPerime(l));
  if (st === 0) return { code: 'rouge', label: 'Rupture' };
  if (perimes) return { code: 'rouge', label: 'Lot périmé à retirer' };
  if (st <= (p.seuilMin || 0)) return { code: 'orange', label: 'Sous le seuil' };
  if (per && daysBetween(today(), per) <= alerte) return { code: 'orange', label: 'Péremption proche' };
  return { code: 'vert', label: 'En ordre' };
}

function mouvement(type, produitId, lotId, qte, motif = '', refId = null, date = new Date().toISOString()) {
  db.put('mouvements', { date, type, produitId, lotId, qte, motif, refId, userId: courant?.id });
}

export function entreeLot({ produitId, numero, peremption, qte, prixAchat, fournisseurId, refId, date }) {
  const lot = db.put('lots', { produitId, numero, peremption, qte, qteInitiale: qte, prixAchat, fournisseurId, dateEntree: date || new Date().toISOString() });
  mouvement('entree', produitId, lot.id, qte, 'Réception', refId, date);
  return lot;
}

// FEFO : on sort d'abord le lot qui périme le plus tôt, jamais un lot périmé.
export function allouer(produitId, qte) {
  const lots = lotsDe(produitId).filter((l) => !estPerime(l)).sort((a, b) => a.peremption.localeCompare(b.peremption));
  const res = [];
  let reste = qte;
  for (const l of lots) {
    if (reste <= 0) break;
    const q = Math.min(l.qte, reste);
    res.push({ lotId: l.id, numero: l.numero, peremption: l.peremption, qte: q });
    reste -= q;
  }
  return reste > 0 ? null : res;
}

export function ajuster(lotId, nouvelleQte, motif) {
  const lot = db.get('lots', lotId);
  const delta = nouvelleQte - lot.qte;
  if (!delta) return;
  lot.qte = nouvelleQte;
  db.put('lots', lot);
  mouvement('ajustement', lot.produitId, lot.id, delta, motif);
  audit('ajustement de stock', `${lot.numero} : ${delta > 0 ? '+' : ''}${delta} (${motif})`);
}

// ---------- Tiers payant ----------
// Part prise en charge sur une ligne : taux du tiers si le produit est couvert.
export function partTiers(tiers, produit, montant) {
  if (!tiers) return 0;
  const couvert = tiers.couverture === 'tout' || (tiers.couverture === 'liste' && produit.remboursable);
  return couvert ? Math.round((montant * tiers.taux) / 100) : 0;
}

// ---------- Ventes ----------
// panier : [{produitId, qte, pu}] ; paiements : [{mode, montant, ref}]
export function enregistrerVente({ panier, client, tiers, numAssure, ordonnance, paiements, date }) {
  const lignes = [];
  for (const l of panier) {
    const p = db.get('produits', l.produitId);
    const alloc = allouer(p.id, l.qte);
    if (!alloc) throw new Error(`Stock insuffisant pour ${p.nom}`);
    const total = l.pu * l.qte;
    lignes.push({ produitId: p.id, nom: p.nom, qte: l.qte, pu: l.pu, total, partTiers: partTiers(tiers, p, total), lots: alloc, prixAchat: p.prixAchat });
  }
  const total = lignes.reduce((s, l) => s + l.total, 0);
  const part = lignes.reduce((s, l) => s + l.partTiers, 0);
  const vente = {
    numero: db.nextNumber('ventes'), poste: db.poste(), date: date || new Date().toISOString(), userId: courant?.id, vendeur: courant?.nom,
    clientId: client?.id || null, clientNom: client?.nom || '', tiersId: tiers?.id || null, tiersNom: tiers?.nom || '', numAssure: numAssure || '',
    lignes, total, partTiers: part, partPatient: total - part, paiements, tiersRegle: false,
  };
  db.put('ventes', vente);
  for (const l of lignes) for (const a of l.lots) {
    const lot = db.get('lots', a.lotId);
    lot.qte -= a.qte;
    db.put('lots', lot);
    mouvement('vente', l.produitId, lot.id, -a.qte, `Vente n° ${db.numDoc(vente)}`, vente.id, vente.date);
  }
  const credit = paiements.filter((p) => p.mode === 'credit').reduce((s, p) => s + p.montant, 0);
  if (credit && client) { client.solde = (client.solde || 0) + credit; db.put('clients', client); }
  if (ordonnance) {
    const o = db.put('ordonnances', { ...ordonnance, numero: db.nextNumber('ordonnances'), poste: db.poste(), date: vente.date, venteId: vente.id,
      lignes: lignes.map((l) => ({ nom: l.nom, qte: l.qte, lots: l.lots.map((a) => a.numero).join(', ') })),
      classe: lignes.some((l) => estClasse(db.get('produits', l.produitId))), pharmacien: courant?.nom });
    vente.ordonnanceId = o.id; vente.ordonnanceNumero = db.numDoc(o);
    db.put('ventes', vente);
  }
  return vente;
}

export const MODES = { especes: 'Espèces', orange: 'Orange Money', moov: 'Moov Money', credit: 'Crédit client' };

// ---------- Indicateurs ----------
export function ventesEntre(debut, fin) {
  return db.find('ventes', (v) => { const d = dayOf(v.date); return d >= debut && d <= fin; });
}
export function marge(ventes) {
  return ventes.reduce((s, v) => s + v.lignes.reduce((t, l) => t + l.total - (l.prixAchat || 0) * l.qte, 0), 0);
}
export function valeurStock() {
  return db.all('lots').filter((l) => l.qte > 0 && !estPerime(l)).reduce((s, l) => s + l.qte * (l.prixAchat || 0), 0);
}
export function valeurPerimes() {
  return db.all('lots').filter((l) => l.qte > 0 && estPerime(l)).reduce((s, l) => s + l.qte * (l.prixAchat || 0), 0);
}
// Suggestion de commande : remonter au double du seuil.
export function besoinCommande(p) {
  const st = stockVendable(p.id);
  return st <= (p.seuilMin || 0) ? Math.max((p.seuilMin || 0) * 2 - st, 1) : 0;
}
