# *Compass Horizon* — V1.2

Application web progressive responsive, en français.

## Fonctionnalités
- Tableau de bord
- Audit de 14 domaines : satisfaction, importance, constat et évolution souhaitée
- Journal personnel
- Objectifs et actions cochables
- Registre chronologique des événements
- Export et import JSON, avec mise de côté automatique avant import et bouton « Annuler le dernier import »
- Protection facultative par code : données chiffrées (AES-GCM 256, clé dérivée du code par PBKDF2) et demandées à chaque ouverture
- Mise en cache pour accès hors ligne après le premier chargement
- Interface en français par défaut, anglais disponible (Données & paramètres > Langue)
- Compte et synchronisation chiffrée de bout en bout (Supabase), avec « Mot de passe oublié »

## Tester sur PC
Dans ce dossier, lancez : `python -m http.server 8000`, puis ouvrez `http://localhost:8000`.

## Installer sur Android
Hébergez le dossier sur un serveur HTTPS, ouvrez l'adresse dans Chrome puis choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».

## Limites importantes
Les données restent dans le localStorage du navigateur. Pas de compte, pas de synchronisation PC/mobile et pas de sauvegarde serveur. Le chiffrement n'est actif que si la protection par code est activée (Données & paramètres) ; il exige http://localhost ou HTTPS. **Un code oublié rend les données irrécupérables.** Exportez régulièrement vos données et évitez d'y mettre des documents très sensibles. Une V2 devra ajouter authentification, base distante, règles d'accès et sauvegardes sécurisées.

## Crédits
Les petits personnages de la fiche « Ta situation » (dossier `fam/`) viennent de Noto Emoji de Google, sous licence Apache 2.0 (https://github.com/googlefonts/noto-emoji).
Les polices Cinzel et Mrs Saint Delafield (dossier `fonts/`) sont sous licence SIL Open Font License 1.1.
L'image de fond par défaut `bg/introspection.jpg` a été fournie par le propriétaire de l'appli comme libre de droits.

## Licence
© 2026 Compass Horizon – Tous droits réservés. Voir le fichier [LICENSE](LICENSE) : le dépôt est public pour consultation seulement, aucune réutilisation sans autorisation écrite.
