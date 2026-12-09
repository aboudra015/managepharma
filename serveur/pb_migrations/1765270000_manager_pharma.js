/// <reference path="../pb_data/types.d.ts" />
// Schéma du serveur Manager Pharma (PocketBase ≥ 0.23).
// - "postes" : un compte par poste de caisse (connexion e-mail + mot de passe).
// - "enregistrements" : une ligne par objet de l'application (vente, lot, produit…),
//   le contenu complet est dans "data". Le serveur ne fait que stocker et redistribuer.
migrate((app) => {
  const postes = new Collection({
    type: "auth",
    name: "postes",
    listRule: null, viewRule: "id = @request.auth.id",
    createRule: null, updateRule: null, deleteRule: null,
    fields: [{ type: "text", name: "nom", max: 60 }],
  });
  app.save(postes);

  const connecte = "@request.auth.collectionName = 'postes'";
  const enr = new Collection({
    type: "base",
    name: "enregistrements",
    listRule: connecte, viewRule: connecte, createRule: connecte, updateRule: connecte,
    deleteRule: null, // rien n'est effacé : une suppression est une ligne marquée "supprime"
    fields: [
      { type: "text", name: "store", required: true, max: 40 },
      { type: "text", name: "ref", required: true, max: 40 },
      { type: "json", name: "data", maxSize: 2000000 },
      { type: "bool", name: "supprime" },
      { type: "text", name: "poste", max: 40 },
      { type: "text", name: "maj", max: 40 },
      { type: "autodate", name: "created", onCreate: true },
      { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
    ],
    indexes: [
      "CREATE UNIQUE INDEX idx_enr_store_ref ON enregistrements (store, ref)",
      "CREATE INDEX idx_enr_updated ON enregistrements (updated)",
    ],
  });
  app.save(enr);

  // Envoi groupé (50 objets par requête) utilisé par la synchronisation.
  const settings = app.settings();
  settings.batch.enabled = true;
  settings.batch.maxRequests = 100;
  settings.batch.maxBodySize = 32 << 20;
  app.save(settings);
}, (app) => {
  for (const n of ["enregistrements", "postes"]) {
    try { app.delete(app.findCollectionByNameOrId(n)); } catch (_) {}
  }
});
