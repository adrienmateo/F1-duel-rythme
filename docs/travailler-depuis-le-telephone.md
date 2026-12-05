# Travailler sur le site depuis le téléphone

But : demander une modification du site depuis le téléphone, la voir construite et testée, puis la mettre en ligne quand tu es d'accord. Ton ordinateur peut rester éteint : tout se passe sur une machine dans le cloud, qui repart d'une copie fraîche du dépôt à chaque session.

Rien n'est mis en ligne sans toi : le site ne change que quand **tu** fusionnes une PR dans `main`.

## Une seule fois

1. Dans l'app Claude (ou sur claude.ai/code), ton compte GitHub doit être connecté et l'app GitHub « Claude » installée sur le dépôt `adrienmateo/F1-duel-rythme`. C'est déjà le cas si une session a pu ouvrir le dépôt.
2. L'environnement cloud par défaut suffit : aucun réglage ni secret à ajouter. La préparation de la machine (outils de test, graphiques) se fait toute seule au début de chaque session, grâce au fichier `.claude/hooks/session-start.sh` du dépôt.
3. Conseillé : installer l'app **GitHub** sur le téléphone, pour relire et fusionner les PR facilement, et recevoir une notification quand la vérification est finie.

## Lancer une session

1. Ouvre l'app Claude → **Code** (ou claude.ai/code dans le navigateur du téléphone).
2. Choisis le dépôt **adrienmateo/F1-duel-rythme**, branche `main`.
3. Écris ta demande, comme sur l'ordinateur. Claude lit `CLAUDE.md` et suit les mêmes règles (discuter ou maquetter avant de coder une nouveauté, réponses en français…).

Exemples :
- « Sur mobile, agrandis le titre du GP. Montre-moi une capture avant / après. »
- « Le bloc météo de La course en bref doit afficher la température de l'air. Discutons-en d'abord. »

## Voir le rendu sans ordinateur

- **Dans la conversation** : demande « lance le test et montre-moi les captures ». Claude construit le site, le teste dans un vrai navigateur (ordinateur 1300 px en clair, mobile 390 px en sombre) et t'envoie les images directement dans la session. Tu peux demander une page précise : accueil, chapitres, course, stratégies, Explorer, mobile…
- **Sur la PR** : chaque PR est vérifiée par GitHub (« Vérifier la PR »). Les mêmes captures y sont gardées 14 jours : PR → onglet **Checks** → « Vérifier la PR » → **Summary** → « captures-du-site » (un fichier zip, plus pratique à ouvrir sur ordinateur).

Bon à savoir : le test utilise des **données de course simulées** (trois GP fictifs de 2026), pas les vraies données OpenF1. Il ne lance pas non plus le jeu caché ni les pilotes à attraper. Pour ces parties, ou pour voir une vraie course, il faut regarder le site en ligne après la fusion.

## Relire et fusionner la PR

1. Quand le rendu te va, demande « ouvre une PR ». Claude te donne le lien.
2. Sur la PR (app GitHub ou navigateur) :
   - en haut, la description : ce qui change, ce qui a été testé ;
   - **Checks** : une coche verte ✓ « Vérifier la PR » = le site se construit, `index.html` est à jour et le test ne trouve aucune erreur. Une croix rouge ✗ = quelque chose casse : ne fusionne pas, demande à Claude de corriger dans la même session (ou une nouvelle, en donnant le lien de la PR).
   - **Files changed** : le détail des fichiers modifiés, si tu veux regarder.
3. Pour mettre en ligne : bouton **Merge pull request** → **Confirm merge**. Le site GitHub Pages se met à jour en une à deux minutes.
4. Tu ne veux pas de la modif : **Close pull request**. Rien n'est mis en ligne.

## Si quelque chose bloque

- La session dit qu'un outil manque ou que la préparation a échoué : demande-lui de relancer `.claude/hooks/session-start.sh` et de te dire ce qui ne va pas.
- La vérification de la PR ne démarre pas : dans le dépôt, **Settings → Actions → General** doit autoriser les Actions.
