// Données de démonstration : noms, prix et lots fictifs mais réalistes pour une officine de Bamako.

import * as db from './store.js';
import * as m from './metier.js';
import { today, addDays } from './ui.js';

const P = (nom, dci, forme, categorie, classe, prixAchat, seuilMin, remboursable, extra = {}) =>
  ({ nom, dci, forme, categorie, classe, prixAchat, seuilMin, remboursable, essentiel: categorie === 'generique', tva: 0, actif: true, ...extra });

const CATALOGUE = [
  P('Paracétamol 500 mg, boîte de 20 cp', 'Paracétamol', 'Comprimé', 'generique', 'libre', 300, 40, true, { codeBarre: '6130001000011' }),
  P('Amoxicilline 500 mg, boîte de 12 gél', 'Amoxicilline', 'Gélule', 'generique', 'liste1', 900, 25, true, { codeBarre: '6130001000028' }),
  P('Artéméther-Luméfantrine 20/120 mg, 24 cp', 'Artéméther + Luméfantrine', 'Comprimé', 'generique', 'liste1', 1400, 30, true, { codeBarre: '6130001000035' }),
  P('Sels de réhydratation orale, sachet', 'SRO', 'Poudre', 'generique', 'libre', 75, 60, true),
  P('Zinc 20 mg, boîte de 10 cp', 'Sulfate de zinc', 'Comprimé dispersible', 'generique', 'libre', 250, 30, true),
  P('Métronidazole 250 mg, boîte de 20 cp', 'Métronidazole', 'Comprimé', 'generique', 'liste1', 350, 20, true),
  P('Ibuprofène 400 mg, boîte de 20 cp', 'Ibuprofène', 'Comprimé', 'generique', 'libre', 450, 20, true),
  P('Cotrimoxazole 480 mg, boîte de 20 cp', 'Sulfaméthoxazole + Triméthoprime', 'Comprimé', 'generique', 'liste1', 400, 15, true),
  P('Fer + acide folique, boîte de 30 cp', 'Fer + Acide folique', 'Comprimé', 'generique', 'libre', 350, 20, true),
  P('Oméprazole 20 mg, boîte de 14 gél', 'Oméprazole', 'Gélule', 'generique', 'liste2', 700, 15, true),
  P('Metformine 500 mg, boîte de 30 cp', 'Metformine', 'Comprimé', 'generique', 'liste1', 800, 15, true),
  P('Amlodipine 5 mg, boîte de 30 cp', 'Amlodipine', 'Comprimé', 'generique', 'liste1', 1100, 10, true),
  P('Ciprofloxacine 500 mg, boîte de 10 cp', 'Ciprofloxacine', 'Comprimé', 'generique', 'liste1', 850, 10, true),
  P('Diclofénac 50 mg, boîte de 20 cp', 'Diclofénac', 'Comprimé', 'generique', 'liste2', 400, 15, true),
  P('Salbutamol 100 µg, inhalateur', 'Salbutamol', 'Aérosol', 'generique', 'liste2', 1900, 5, true),
  P('Ceftriaxone 1 g, flacon injectable', 'Ceftriaxone', 'Injectable', 'generique', 'liste1', 950, 10, true),
  P('Quinine 300 mg, boîte de 20 cp', 'Quinine', 'Comprimé', 'generique', 'liste1', 1000, 8, true),
  P('Diazépam 5 mg, boîte de 20 cp', 'Diazépam', 'Comprimé', 'generique', 'stupefiant', 500, 5, true),
  P('Tramadol 50 mg, boîte de 10 gél', 'Tramadol', 'Gélule', 'generique', 'stupefiant', 900, 5, true),
  P('Antipaludique spécialité, 6 cp', 'Artéméther + Luméfantrine', 'Comprimé', 'specialite', 'liste1', 2800, 10, true, { codeBarre: '6130001000042' }),
  P('Paracétamol spécialité 1 g, 8 cp', 'Paracétamol', 'Comprimé effervescent', 'specialite', 'libre', 1100, 10, false),
  P('Vitamine C 500 mg, tube de 10', 'Acide ascorbique', 'Comprimé effervescent', 'specialite', 'libre', 600, 10, false),
  P('Sérum physiologique, 40 unidoses', 'Chlorure de sodium 0,9 %', 'Solution', 'parapharmacie', 'libre', 1200, 8, false, { tva: 18 }),
  P('Savon dermatologique 100 g', '', 'Pain', 'parapharmacie', 'libre', 900, 6, false, { tva: 18 }),
  P('Lait infantile 1er âge 400 g', '', 'Poudre', 'parapharmacie', 'libre', 3800, 6, false, { tva: 18 }),
  P('Moustiquaire imprégnée 2 places', '', 'Article', 'materiel', 'libre', 2500, 5, false, { tva: 18 }),
  P('Seringue 5 ml avec aiguille, unité', '', 'Article', 'materiel', 'libre', 50, 50, false, { tva: 18 }),
  P('Gants d\'examen, boîte de 100', '', 'Article', 'materiel', 'libre', 3000, 3, false, { tva: 18 }),
  P('Thermomètre digital', '', 'Article', 'materiel', 'libre', 1500, 3, false, { tva: 18 }),
  P('Préservatifs, boîte de 3', '', 'Article', 'parapharmacie', 'libre', 250, 20, false, { tva: 18 }),
];

let rnd = 42;
const alea = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
const choix = (arr) => arr[Math.floor(alea() * arr.length)];

export function chargerDemo() {
  db.clearAll();
  const t = today();
  db.saveParams({
    nom: 'Pharmacie du Fleuve', adresse: 'Avenue de l\'Indépendance, Bamako', telephone: '20 22 00 00', titulaire: 'Dr Aminata Koné',
    numeroOrdre: '', conventionCanam: true, objectifJour: 25000, alertePeremptionJours: 90,
    coefficients: { generique: 1.3, specialite: 1.35, parapharmacie: 1.4, materiel: 1.4 }, demo: true,
  });
  const users = [
    { nom: 'Dr Aminata Koné', role: 'titulaire', pin: '1111', couleur: '#0b7a55' },
    { nom: 'Dr Ibrahim Diarra', role: 'adjoint', pin: '2222', couleur: '#2f6fd6' },
    { nom: 'Fatoumata Coulibaly', role: 'vendeur', pin: '3333', couleur: '#c2410c' },
    { nom: 'Moussa Traoré', role: 'caissier', pin: '4444', couleur: '#7c3aed' },
    { nom: 'Oumar Keïta', role: 'stock', pin: '5555', couleur: '#0e7490' },
  ].map((u) => db.put('users', { ...u, actif: true }));

  const tiers = [
    { nom: 'AMO – CANAM (INPS)', type: 'AMO', taux: 70, couverture: 'liste' },
    { nom: 'AMO – CANAM (CMSS)', type: 'AMO', taux: 70, couverture: 'liste' },
    { nom: 'RAMED – ANAM', type: 'RAMED', taux: 100, couverture: 'liste' },
    { nom: 'Mutuelle des enseignants (exemple)', type: 'Mutuelle', taux: 50, couverture: 'tout' },
    { nom: 'Assurance privée (exemple)', type: 'Assurance', taux: 80, couverture: 'tout' },
  ].map((x) => db.put('tiers', x));

  const fournisseurs = [
    { nom: 'PPM – Pharmacie Populaire du Mali', telephone: '', type: 'Public', delai: 3 },
    { nom: 'Grossiste Bamako Santé (exemple)', telephone: '', type: 'Grossiste privé', delai: 1 },
    { nom: 'Dépôt Médical Sahel (exemple)', telephone: '', type: 'Grossiste privé', delai: 2 },
  ].map((f) => db.put('fournisseurs', f));

  const clients = [
    { nom: 'Adama Sangaré', telephone: '76 12 34 56', tiersId: tiers[0].id, numAssure: 'INPS-0045781', plafondCredit: 0, solde: 0 },
    { nom: 'Mariam Touré', telephone: '66 98 76 54', tiersId: tiers[1].id, numAssure: 'CMSS-0012930', plafondCredit: 20000, solde: 0 },
    { nom: 'Boubacar Cissé', telephone: '79 45 67 89', tiersId: null, numAssure: '', plafondCredit: 25000, solde: 0 },
    { nom: 'Kadiatou Dembélé', telephone: '65 11 22 33', tiersId: tiers[2].id, numAssure: 'ANAM-778120', plafondCredit: 0, solde: 0 },
    { nom: 'Seydou Maïga', telephone: '78 54 32 10', tiersId: tiers[3].id, numAssure: 'MUT-3390', plafondCredit: 15000, solde: 0 },
  ].map((c) => db.put('clients', c));

  const debut = addDays(t, -35);
  const produits = CATALOGUE.map((p, i) => {
    const prod = db.put('produits', { ...p, prixVente: 0 });
    prod.prixVente = m.prixConseille(prod);
    db.put('produits', prod);
    // Deux lots par produit : un ancien (parfois proche de la péremption ou périmé), un récent.
    const vieux = i % 9 === 4 ? addDays(t, -10) : i % 5 === 1 ? addDays(t, 40 + i) : addDays(t, 200 + i * 7);
    m.entreeLot({ produitId: prod.id, numero: `L${2400 + i}A`, peremption: vieux, qte: Math.round(p.seuilMin * (i % 7 === 3 ? 1.2 : 3)), prixAchat: p.prixAchat, fournisseurId: choix(fournisseurs).id, date: debut + 'T08:00:00' });
    if (i % 7 !== 3) m.entreeLot({ produitId: prod.id, numero: `L${2500 + i}B`, peremption: addDays(t, 420 + i * 5), qte: p.seuilMin * 3, prixAchat: p.prixAchat, fournisseurId: choix(fournisseurs).id, date: debut + 'T08:30:00' });
    return prod;
  });

  // 30 jours de ventes passées pour alimenter le tableau de bord et les rapports.
  const vendeurs = users.filter((u) => ['titulaire', 'adjoint', 'vendeur', 'caissier'].includes(u.role));
  for (let d = 29; d >= 0; d--) {
    const jour = addDays(t, -d);
    const nb = d === 0 ? 9 : 10 + Math.floor(alea() * 10);
    for (let k = 0; k < nb; k++) {
      const h = 8 + Math.floor(alea() * 12);
      const date = `${jour}T${String(h).padStart(2, '0')}:${String(Math.floor(alea() * 60)).padStart(2, '0')}:00`;
      const n = 1 + Math.floor(alea() * 3);
      const panier = [];
      for (let j = 0; j < n; j++) {
        const p = choix(produits.slice(0, 22));
        if (panier.some((x) => x.produitId === p.id) || m.stockVendable(p.id) < 3) continue;
        panier.push({ produitId: p.id, qte: 1 + Math.floor(alea() * 2), pu: p.prixVente });
      }
      if (!panier.length) continue;
      const client = alea() < 0.3 ? choix(clients) : null;
      const tr = client?.tiersId ? db.get('tiers', client.tiersId) : null;
      const total = panier.reduce((s, l) => s + l.pu * l.qte, 0);
      const part = panier.reduce((s, l) => s + m.partTiers(tr, db.get('produits', l.produitId), l.pu * l.qte), 0);
      const r = alea();
      const mode = r < 0.6 ? 'especes' : r < 0.85 ? 'orange' : r < 0.95 ? 'moov' : (client?.plafondCredit ? 'credit' : 'especes');
      const reste = total - part;
      const ordo = panier.some((l) => m.estClasse(db.get('produits', l.produitId)))
        ? { prescripteur: choix(['Dr S. Dembélé (CSRéf Commune III)', 'Dr A. Sidibé (CHU Gabriel Touré)', 'Dr M. Sow (Clinique Pasteur)']), patient: client?.nom || choix(['Awa Diallo', 'Issa Konaté', 'Rokia Bagayoko']), age: '' }
        : null;
      m.agirEnTantQue(choix(vendeurs)); // l'historique est attribué à un vendeur
      try {
        const v = m.enregistrerVente({ panier, client, tiers: tr, numAssure: client?.numAssure, ordonnance: ordo,
          paiements: reste > 0 ? [{ mode, montant: reste, ref: mode === 'orange' || mode === 'moov' ? `MP${jour.replace(/-/g, '')}.${k}` : '' }] : [], date });
        if (d > 20 && v.tiersId) { v.tiersRegle = true; db.put('ventes', v); }
      } catch {}
    }
  }
  m.agirEnTantQue(null);
  // Une commande en cours pour montrer la réception.
  const sous = produits.filter((p) => m.besoinCommande(p) > 0).slice(0, 6);
  if (sous.length) db.put('commandes', { numero: db.nextNumber('commandes'), poste: db.poste(), fournisseurId: fournisseurs[0].id, fournisseur: fournisseurs[0].nom, date: new Date().toISOString(), statut: 'envoyee',
    lignes: sous.map((p) => ({ produitId: p.id, nom: p.nom, qte: m.besoinCommande(p), prixAchat: p.prixAchat })) });
  db.all('audit').forEach((a) => db.remove('audit', a.id));
  db.all('sync').forEach((a) => db.remove('sync', a.id));
}
