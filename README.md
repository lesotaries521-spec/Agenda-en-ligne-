# Agenda

Agenda interactif personnel : calendrier (jour, semaine, mois, année, liste), événements et rendez-vous, tâches, **planning de révisions**, objectifs, habitudes, rappels, Pomodoro / chrono / minuteur, budget, météo, statistiques, documents et partage.

- Jours fériés et vacances scolaires du canton choisi (OpenHolidays, hors ligne : fériés calculés).
- Météo : Open-Meteo (gratuit, sans clé).
- Toutes les données restent **sur l'appareil** (stockage du navigateur). Sauvegarde / restauration dans Paramètres → Données.
- Export : `.ics` (Google Agenda, Outlook, Apple), CSV pour Excel, rapport PDF (impression).

## Développer

```sh
cd app-src
npm install
npm run dev        # aperçu local
./publish.sh       # construit et copie le site à la racine (GitHub Pages)
```

## À activer plus tard (service externe nécessaire)

| Fonction | Ce qu'il faut |
| --- | --- |
| Comptes, agendas partagés en temps réel, droits d'accès | Base de données en ligne + connexion (ex. Supabase) |
| Notifications push / e-mail quand l'app est fermée | Serveur Web Push + service d'e-mail |
| Synchronisation automatique Google Agenda / Outlook | OAuth Google / Microsoft + petit serveur |
