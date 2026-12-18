# Muscu

Suivi de seances de musculation, utilisable hors ligne depuis l'ecran d'accueil du telephone.
Publie via GitHub Pages, sans compilation : les fichiers s'uploadent tels quels.

## Mise en ligne

1. Creer un depot public nomme `muscu` sur GitHub.
2. Uploader tous les fichiers de ce dossier a la racine du depot.
3. Settings > Pages > Source : `Deploy from a branch`, branche `main`, dossier `/ (root)`.
4. Attendre une minute, puis ouvrir `https://meddyd-ops.github.io/muscu/`.

## Installer sur l'iPhone

Ouvrir l'adresse dans Safari, bouton Partager, puis `Sur l'ecran d'accueil`.
L'app s'ouvre alors en plein ecran, sans barre d'adresse, et fonctionne sans reseau.

## Fichiers

| Fichier | Role |
| --- | --- |
| `index.html` | Structure de la page |
| `styles.css` | Mise en forme |
| `programmes.js` | Les programmes et les refs machines. Le seul fichier a modifier pour changer un exercice |
| `store.js` | Stockage, versions du schema, export et import |
| `app.js` | Interface et logique de seance |
| `sw.js` | Fonctionnement hors ligne |
| `manifest.webmanifest` | Nom et icone de l'app installee |

## Donnees

Tout est stocke dans le navigateur de chaque appareil : textes et nombres dans `localStorage`,
photos dans `IndexedDB`. Rien ne part sur un serveur, et rien n'est synchronise entre deux telephones.

L'onglet Bilan contient `Exporter une sauvegarde` et `Importer un fichier`. C'est la sauvegarde,
et le moyen de transferer les donnees vers un autre appareil. L'import accepte aussi le fichier
produit par l'ancien artefact Claude.

Les donnees sont rangees par journee (`journees["AAAA-MM-JJ"]`), avec `seances`, `repas` et `poids`.
Les repas sont prevus mais pas encore remplis : c'est la phase 2.

## Apres une modification des fichiers

Incrementer `VERSION` dans `sw.js`, sinon les telephones continuent de servir l'ancienne version
depuis leur cache.

## Ajouter ou modifier un programme

Tout se passe dans `programmes.js`. Un exercice ressemble a ceci :

```js
{ id: "a2", nom: "Squat", series: 4, reps: "10", recup: 120,
  ref: "ET08", refSure: false, refNote: "Machine squat, ou Smith machine",
  muscles: "Quadriceps, fessiers, ischios, mollets",
  vue: "face", zones: { face: ["quadriceps"], dos: ["fessiers", "ischios"] },
  video: "squat machine guidee technique musculation" }
```

- `id` doit etre unique dans le profil, c'est la cle des charges et de la photo
- `refSure: false` affiche la ref en orange avec un point d'interrogation
- `cardio: true` remplace series et reps par `duree`
- `supersetDebut` et `supersetFin` relient deux exercices enchaines sans repos
- `recup: null` affiche "repos libre" et ne lance pas le minuteur
- `resume` remplace l'affichage "4 x 10" par un texte libre
- `sansCharge: true` retire le champ kg, `libelleSerie` renomme les lignes (par defaut S1, S2...)
- `court` est le libelle de l'onglet, `nom` le titre complet de la seance
- zones possibles : pectoraux, epaules, biceps, triceps, dos, quadriceps, ischios, fessiers, mollets

## Interpretations a confirmer avec le coach

Programme d'Axelle, deux lignes de la feuille regroupent deux exercices :
`Triceps extension / Curl biceps` et `Abducteurs / Adducteurs`. Ils sont traites ici comme
des paires enchainees, avec les series de la ligne appliquees a chacun.

## Phase 2, prevue

Journal alimentaire et objectifs dans l'onglet Bilan.

Principe retenu : les calories brulees en seance ne seront pas creditees comme un bonus a manger.
Elles sont deja comprises dans la depense quotidienne, et leur estimation se trompe couramment de
30 a 50 pour cent. L'objectif calorique s'ajustera sur la courbe de poids reelle, qui est la seule
mesure fiable de l'ensemble.
