# Orbit 0.3 · Mini 03

## Nouveautés

- Au démarrage et à la reconnexion, la caméra survole le pavé. Un clic ou un mouvement de molette dans la vue interrompt le survol. Pour le désactiver, couper les transitions dans les paramètres.

- **EN / FR** change la langue. Les préférences sont accessibles via la roue dentée, même sans pavé. Au premier lancement, choisir **Start with Windows** pour démarrer en mode réduit à l’ouverture de session ou **Not now** pour laisser le démarrage automatique désactivé. Si vous déplacez l’exécutable, désactivez cette option avant le déplacement puis réactivez-la au nouvel emplacement.
- En cas de blocage par Windows, Orbit peut proposer une relance en administrateur. Elle exige une confirmation et l’autorisation UAC de Windows. Toutes les actions et applications lancées par cette instance héritent alors de ses droits. Fermer puis rouvrir normalement Orbit pour revenir aux droits habituels. La proposition de relance se désactive dans les paramètres.
- Pour créer un raccourci sans le déclencher, choisir **Hotkey / Raccourci → Keyboard and mouse / Clavier et souris**. Cliquer sur Win, Maj et S. Les deux touches Maj du dessin représentent le même modificateur. Choisir **Appliquer**, puis **Enregistrer**.
- Le clavier visuel propose QWERTY, AZERTY, pavé numérique, touches F13 à F24 et multimédia. Les caractères de ponctuation dépendent de la disposition Windows active. Les boutons 1 à 5 représentent gauche, droite, milieu, arrière et avant. Les quatre flèches sous la souris commandent le défilement. Les clics se font à la position actuelle du pointeur.
- À la déconnexion, Orbit masque l’éditeur et conserve les modifications en mémoire. Reconnecter un seul pavé pour retrouver l’éditeur.
- Dans **Éclairage**, chaque touche dispose d’une couleur d’aperçu. Régler la teinte, la saturation et la luminosité ou saisir les valeurs RVB ou hexadécimales. Ces couleurs et les transitions sont limitées à l’écran. Sous **LED du pavé**, les trois boutons envoient directement le mode matériel au pavé. Le format LED est indépendant des raccourcis. Le format alternatif a été essayé pour le mode 1 sur cet appareil. Si la dernière LED reste allumée, comparer les modes 1 et 2 dans chaque format, en laissant quelques secondes entre les essais. L’envoi USB ne donne aucun retour sur l’état lumineux. Les deux implémentations de référence divergent sur le mode 1.
- Pour changer de PC, fermer Orbit puis copier votre propre fichier de profils au même emplacement sur le nouveau compte. Vérifier les chemins des programmes. Les préférences sont dans settings.json et le démarrage est propre à chaque compte.

Utilitaire Windows x64 pour le pavé USB 1189:8890 à trois touches et une molette. L’interface WebView2 est intégrée dans l’exécutable Rust. Aucun serveur local ni compte. Laisser Orbit ouvert ou réduit pendant l’utilisation. Fermer la fenêtre arrête les actions. Une seule instance par session Windows.

## Première utilisation

Pour un nouveau pavé, tester les entrées avant de programmer la couche 1. Cette opération remplace les six affectations sans modifier le firmware. Les six raccourcis matériels restent programmés même quand Orbit est fermé. Le logiciel ne peut pas récupérer la configuration précédente.

1. Cliquer sur **Input check**, puis appuyer sur les trois touches, tourner à gauche, appuyer sur la molette et tourner à droite. Les actions d’Orbit sont suspendues pendant ce test. Les événements matériels F13 à F18 restent visibles par les autres logiciels.
2. À 6/6, cliquer sur **Finish check**. Si les positions diffèrent, ouvrir **Device setup → Match controls**, molette à droite, et suivre les indications. Key 1 est la touche tout à gauche.
3. Si rien ne réagit, sélectionner **Device setup → Standard · A1 → Set up layer 1 → Write to pad** pour remplacer les six affectations. Refaire le test. Si le compteur reste à zéro, **Device setup → Alternate · FE → Set up layer 1 → Write to pad** envoie l’autre format connu pour cet identifiant. Cette opération remplace les six affectations matérielles. Le choix du format des touches est indépendant du réglage des LED. Tester de nouveau. Un envoi USB réussi ne prouve pas que le micrologiciel a appliqué la commande.

## Profils et actions

- Desktop propose Copier, Capture de zone, Coller. La molette baisse ou augmente le volume et son bouton coupe ou rétablit le son. Deux autres profils sont inclus. Le menu à trois points gère les profils.
- Cliquer sur une touche du modèle ou sur une ligne à gauche. Un clic sur la molette sélectionne l’appui. La roulette de la souris au-dessus de la molette sélectionne chaque direction. Faire glisser pour tourner, utiliser la roulette ailleurs pour zoomer.
- Choisir une action dans le menu de chaque étape. Pour une suite, cliquer sur **Add step** et utiliser les flèches pour changer l’ordre. **Delay** est en millisecondes. Les lancements sont asynchrones. Prévoir un délai avant d’écrire dans un programme en cours de démarrage.
- Le champ accepte aussi une saisie directe. Les boutons Win, Ctrl, Shift et Alt permettent de sélectionner les modificateurs à la souris puis d’appuyer sur la dernière touche. Échap ou une perte de focus annule la capture. L’écoute native est limitée au champ actif et expire après 20 secondes. Windows peut encore intercepter certaines combinaisons. Pour Win + Maj + S, utiliser le clavier visuel ou l’action Capture de zone.
- **Test** réduit la fenêtre et lance réellement la séquence après 450 ms. Le texte et les raccourcis sont destinés à la fenêtre au premier plan. Une fenêtre administrateur peut refuser les entrées. **Pause** arrête les séquences en attente. Elle ne ferme pas les processus déjà lancés.
- **Save profile** ou Ctrl+S enregistre les profils sur le PC. Changer de profil dans la liste enregistre aussi les modifications. **Next profile** change le profil actif pour la session. Le fichier %LOCALAPPDATA%\OrbitPad\profiles.json contient du texte en clair et peut inclure des commandes. Éviter les secrets et les configurations non fiables.
- Le soleil ouvre les commandes d’éclairage du pavé. Les modes dépendent du firmware. Les effets à l’écran indiquent la sélection, la frappe et l’enregistrement local. Ils ne représentent pas une lecture des LED physiques.

## Compilation

Depuis le dossier extrait en conservant .cargo/config.toml, sous Windows avec Rust MSVC et WebView2 Runtime, exécuter `cargo test --locked --release --bin Orbit` puis `cargo build --locked --release`. L’exécutable se trouve dans `target/x86_64-pc-windows-msvc/release/Orbit.exe`. La police Inter est intégrée sous licence SIL OFL, incluse dans src/OFL.txt.

## Références de protocole

- [Dreth, WebHID / format A1](https://github.com/Dreth-Ma5ter/3key-macropad/blob/main/docs/app.js)
- [kriomant, format FE](https://github.com/kriomant/ch57x-keyboard-tool/blob/master/src/keyboard/k8890.rs)

Le rendu procédural est basé sur les photos du pavé. Aucune photo personnelle n’est intégrée.
