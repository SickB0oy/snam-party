# 💰 Snam Party — la nuit du braquage

Party game pour **Android TV**, ambiance braquage et ville de nuit en 3D. La TV affiche le jeu, et chaque joueur utilise **son téléphone comme manette**, sans rien installer.

## Mini-jeux

| | Jeu | Principe |
|---|---|---|
| ✂️ | **Coupe le fil** | Chacun son tour coupe un fil de la bombe : un seul est piégé (2 joueurs min.) |
| 🕴️ | **Les ordres du boss** | Obéir à l'ordre affiché malgré les pièges du boss |
| 🔴 | **Rayons laser** | Sauter par-dessus le laser de sécurité, qui accélère |
| 🚨 | **Code couleur** | Rejoindre la dalle annoncée : lis le MOT, pas sa couleur |
| 📹 | **Caméra de surveillance** | Se cacher hors du champ de la caméra |
| 🚓 | **Course-poursuite** | Taper GAUCHE / DROITE en alternance pour semer les flics |
| 📦 | **Colis piégé** | Patate chaude : refiler le colis avant l'explosion (2 joueurs min.) |
| 🤝 | **Partager ou voler** | Par duos : négocier, puis partager ou voler le butin en secret (2 joueurs min.) |
| 💪 | **Bras de fer des gangs** 👥 | En équipes : tapez pour tirer la corde dans votre camp |
| 🗺️ | **Guerre de territoire** 👥 | En équipes : prenez le contrôle d'un maximum de quartiers |

Les jeux 👥 se jouent en deux gangs tirés au hasard (moitié/moitié, parfois 1 contre 3).
Chaque mini-jeu rapporte du butin 💰 (10 / 6 / 4 / 2). Le plus riche gagne la soirée.
Le chef 👑 choisit une **partie rapide** (5 jeux, dont 1 en équipes), une **grande partie** (tous les jeux) ou un jeu précis.

Le décor est une **ville de nuit en 3D temps réel** (three.js) : pluie, néons, voitures, caméra qui change selon l'écran. La qualité s'adapte toute seule à la puissance de la TV. Si la TV ne gère pas la 3D, un décor simple la remplace.

## Installer l'APK sur la TV

1. Ouvre l'onglet **Releases** du dépôt, puis **Snam Party (dernière version)**, et télécharge `snam-party.apk`.
   L'APK est recompilé automatiquement à chaque modification.
2. Pour le mettre sur la TV, tu as trois possibilités :
   - **Downloader** (app gratuite sur le Play Store de la TV) : colle le lien de l'APK.
   - **Clé USB** : copie l'APK dessus et ouvre-le avec un gestionnaire de fichiers sur la TV.
   - **adb** : `adb connect IP_DE_LA_TV` puis `adb install -r snam-party.apk`.
3. La TV demandera d'autoriser les « sources inconnues » pour l'app utilisée : accepte.

L'APK est toujours signé avec la même clé (`app/snam-debug.keystore`). Une nouvelle version s'installe donc par-dessus l'ancienne, sans désinstaller.

## Mises à jour intégrées

À chaque lancement, l'app vérifie s'il existe une version plus récente sur GitHub (le fichier `version.json` de la release `latest`). Si c'est le cas, elle propose **Mettre à jour** : elle télécharge l'APK puis ouvre l'écran d'installation d'Android.

- Pour vérifier à la main : dans le salon, appuie sur **▲ (Haut)** de la télécommande.
- La première fois, Android demande d'autoriser Snam Party à installer des applications. L'app ouvre directement le bon réglage.
- Le numéro de version augmente automatiquement à chaque compilation sur GitHub (v1.0.N).
- Le dépôt doit rester **public** pour que l'app puisse lire les releases.

## Jouer

1. Lance **Snam Party** sur la TV.
2. Les joueurs se connectent au **même Wi-Fi** que la TV, puis scannent le QR code (ou tapent l'adresse affichée).
3. Chacun choisit un pseudo, un avatar et une couleur.
4. Le premier arrivé est le chef 👑. Il lance la partie complète ou un seul mini-jeu depuis son téléphone. On peut aussi lancer la partie avec le bouton **OK** de la télécommande.

Jusqu'à 8 joueurs. Un joueur qui recharge sa page ou perd le Wi-Fi retrouve sa place et ses points.

## Comment c'est fait

- `MainActivity.java` lance un petit serveur HTTP + WebSocket (`PartyServer.java`, sans dépendance) sur le port 8080, puis affiche l'écran TV dans une WebView plein écran.
- `assets/web/tv/` contient l'écran TV, avec toute la logique de jeu (un fichier par mini-jeu dans `games/`).
- `assets/web/phone/` contient la manette, servie aux téléphones par la TV elle-même.
- Les bruitages sont générés en direct (Web Audio). La musique (`shared/music.ogg`) est fabriquée par `tools/music/music.js` puis pré-enregistrée avec `tools/music/render_loop.py`, pour ne rien calculer pendant le jeu.

### Ajouter un mini-jeu

Crée `assets/web/tv/games/monjeu.js` sur le modèle des autres jeux (`start`, `onMessage`, `ctx.finish(scores)`), ajoute-le dans `tv/index.html` et dans `GAME_ORDER` (`tv/main.js`), puis ajoute ses écrans dans `phone/phone.js`.

### Tester sur PC (sans Android)

```sh
tools/run-dev.sh        # Java 8+ requis
```

Ouvre ensuite `http://localhost:8080/tv/` (ajoute `?fast` pour accélérer les minuteurs), et la manette sur `http://localhost:8080/phone/`.
Pour un test automatique, avec 3 téléphones simulés : `python3 tools/e2e_test.py` (nécessite Playwright).

Polices : Montserrat et Anton (SIL Open Font License). 3D : three.js (licence MIT). QR code : bibliothèque de Kazuhiko Arase (licence MIT).
