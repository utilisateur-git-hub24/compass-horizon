# Compass Horizon — application Windows

Petite application Windows (WinForms + Microsoft Edge WebView2) qui affiche l'appli en ligne
(https://utilisateur-git-hub24.github.io/compass-horizon/) dans sa propre fenêtre, avec le logo, sans barre de navigateur.
Les données sont gardées dans `%LOCALAPPDATA%\Compass Horizon`. Les sauvegardes exportées vont dans Téléchargements.

Construction : workflow GitHub « Appli Windows » (`.github/workflows/appli-windows.yml`), qui produit un installateur
(Inno Setup, installation pour l'utilisateur courant, sans droits administrateur). L'installateur n'est pas signé :
Windows SmartScreen affiche un avertissement au premier lancement.
