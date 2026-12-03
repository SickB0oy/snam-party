# 🌆 Snam Party

Party game néon synthwave pour **Android TV** : la TV affiche le jeu, et chaque joueur se sert de **son téléphone comme manette**, sans rien installer.

## Mini-jeux (V1)

| | Jeu | Principe |
|---|---|---|
| 🧠 | **Quiz Néon** | 7 questions, 4 réponses : plus tu réponds vite, plus tu marques |
| 🎨 | **Dessine-moi** | Un joueur dessine sur son téléphone, les autres devinent (2 joueurs min.) |
| 🏁 | **Turbo Tap** | Course en tapant alternativement GAUCHE / DROITE |
| ⚡ | **Réflexes** | Touche ton téléphone dès que le cercle devient vert, sans faux départ |
| 💣 | **Bombe Néon** | Patate chaude : tape sur la bombe pour la refiler avant l'explosion (2 joueurs min.) |

Chaque mini-jeu rapporte des pièces 🪙 (10 / 6 / 4 / 2). Le meilleur total gagne la soirée.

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

## Personnaliser

- **Questions du quiz** : `app/src/main/assets/web/shared/questions.json`
  (`c` = index de la bonne réponse, à partir de 0).
- **Mots à dessiner** : `app/src/main/assets/web/shared/words.json`

## Comment c'est fait

- `MainActivity.java` lance un petit serveur HTTP + WebSocket (`PartyServer.java`, sans dépendance) sur le port 8080, puis affiche l'écran TV dans une WebView plein écran.
- `assets/web/tv/` contient l'écran TV, avec toute la logique de jeu (un fichier par mini-jeu dans `games/`).
- `assets/web/phone/` contient la manette, servie aux téléphones par la TV elle-même.
- Les sons et la musique synthwave sont générés en direct (Web Audio) : il n'y a aucun fichier audio.

### Ajouter un mini-jeu

Crée `assets/web/tv/games/monjeu.js` sur le modèle des autres jeux (`start`, `onMessage`, `ctx.finish(scores)`), ajoute-le dans `tv/index.html` et dans `GAME_ORDER` (`tv/main.js`), puis ajoute ses écrans dans `phone/phone.js`.

### Tester sur PC (sans Android)

```sh
tools/run-dev.sh        # Java 8+ requis
```

Ouvre ensuite `http://localhost:8080/tv/` (ajoute `?fast` pour accélérer les minuteurs), et la manette sur `http://localhost:8080/phone/`.
Pour un test automatique, avec 3 téléphones simulés : `python3 tools/e2e_test.py` (nécessite Playwright).

Police : Montserrat (SIL Open Font License). QR code : bibliothèque de Kazuhiko Arase (licence MIT).
