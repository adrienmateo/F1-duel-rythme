# Classement en ligne du jeu « Bats le vainqueur »

Le jeu garde les temps dans le navigateur tant que le classement en ligne n'est pas activé. Pour l'activer (gratuit, environ 10 minutes) :

1. Créer un compte sur [supabase.com](https://supabase.com), puis un projet (région Europe, nom au choix).
2. Dans le projet : **SQL Editor** → **New query**, coller le script ci-dessous, puis **Run**.
3. Dans **Project Settings → API**, copier l'**URL du projet** et la clé **anon public**.
4. Les coller dans `src/arcade.js`, ligne `const ARC_BOARD = { url: "", key: "" };`, puis relancer l'assemblage du site.

La clé « anon » est faite pour être publique : avec les règles du script, elle permet seulement de lire le classement et d'y ajouter un temps. Personne ne peut modifier ni effacer un temps avec elle. Pour retirer un pseudo déplacé : **Table Editor → arcade_scores**, supprimer la ligne.

```sql
create table public.arcade_scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  circuit text not null check (circuit in ('monza', 'spa', 'monaco')),
  lvl smallint not null check (lvl between 0 and 2),
  name text not null check (char_length(name) between 2 and 16),
  ms integer not null check (ms < 300000),
  -- Garde-fou contre les temps impossibles : environ 12 % sous le meilleur tour réel du vainqueur
  constraint temps_plausible check (
    (circuit = 'monza' and ms >= 73000) or (circuit = 'spa' and ms >= 96000) or (circuit = 'monaco' and ms >= 64000)
  )
);
create index arcade_scores_top on public.arcade_scores (circuit, lvl, ms);

alter table public.arcade_scores enable row level security;
create policy "lecture pour tous" on public.arcade_scores for select to anon using (true);
create policy "ajout pour tous" on public.arcade_scores for insert to anon with check (true);
```

Limite connue : comme le jeu tourne dans le navigateur, un joueur motivé peut toujours envoyer un faux temps plausible. Les garde-fous écartent les temps impossibles, pas la triche fine.

## Fantômes

Le jeu peut faire courir contre le tour d'un autre joueur (« Record en ligne » sur l'écran de départ). Pour cela, chaque temps envoyé emporte aussi la **trace** du tour : le temps de passage tous les 10 m et un écart latéral grossier, en texte compact (préfixe `g1.`, environ 1,5 à 2 Ko pour Monza ou Spa).

Tant que la colonne n'existe pas, le jeu marche comme avant : il envoie le temps seul, sans rien afficher, et l'option « Record en ligne » reste grisée. Pour l'activer : **SQL Editor** → **New query**, coller puis **Run** :

```sql
alter table public.arcade_scores add column trace text;
alter table public.arcade_scores add constraint trace_forme check (
  trace is null or (char_length(trace) <= 8000 and trace ~ '^g1\.[A-Za-z0-9+/=]+$')
);
-- Pour trouver vite le meilleur temps avec trace d'un circuit
create index arcade_scores_trace on public.arcade_scores (circuit, ms) where trace is not null;
-- Recharge le schéma de l'API tout de suite (sinon quelques minutes d'attente)
notify pgrst, 'reload schema';
```

Les droits ne changent pas : les règles existantes (« lecture pour tous » en lecture, « ajout pour tous » en ajout, sans restriction de colonnes) couvrent la nouvelle colonne. Toujours aucune modification ni suppression possible avec la clé publique.

Vérification : `…/rest/v1/arcade_scores?select=name,ms,trace&limit=1` (avec l'en-tête `apikey`) doit répondre une liste au lieu de l'erreur « column arcade_scores.trace does not exist ». Les temps déjà enregistrés n'ont pas de trace : le fantôme en ligne apparaît dès qu'un joueur envoie un temps après la mise à jour (le jeu prend le meilleur temps du circuit qui a une trace).

Limite connue : comme le temps lui-même, une trace peut être fabriquée par un joueur motivé. Le jeu écarte une trace dont la durée ne correspond pas au temps (à 0,1 s près) ou dont la longueur ne correspond pas au circuit.
