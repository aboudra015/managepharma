/// <reference path="../pb_data/types.d.ts" />
// Sauvegarde automatique de la base chaque nuit à 23 h, 14 dernières conservées (dossier pb_data/backups).
migrate((app) => {
  const s = app.settings();
  s.backups.cron = "0 23 * * *";
  s.backups.cronMaxKeep = 14;
  app.save(s);
}, (app) => {
  const s = app.settings();
  s.backups.cron = "";
  app.save(s);
});
