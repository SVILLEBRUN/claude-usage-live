# Claude Usage Live

Affiche les limites Claude en direct dans la barre d'état d'Orca : 5 h, semaine et, si l'abonnement en a, crédits d'utilisation.

- **Source** : la requête `get_usage` du CLI `claude`, sans prompt ni token consommé.
- **Compte** : celui sélectionné dans Orca. Après un changement de compte, cliquer sur l'indicateur pour relire tout de suite.
- **Rythme** : proche de l'indicateur natif d'Orca. Une lecture toutes les 15 min, au changement d'état d'un agent (toutes les 5 min au plus), au démarrage et au clic. Claude limite ces lectures par compte, et Orca en fait aussi. Après un échec, les essais s'espacent : 5, 15, 30, puis 60 min. Le temps restant avance toutes les 30 s.
- **Couleurs et notifications** : jaune à 80 %, rouge à 90 %, dernière alerte à 100 %. Seuils dans `src/display.ts` (couleurs) et `src/alerts.ts` (notifications).
- **Icône d'avertissement** : la dernière lecture date de plus de 20 min.

`get_usage` est une requête interne du CLI, et le compte sélectionné est lu dans un fichier interne d'Orca (`claude-profiles/selected-host`) : une mise à jour de Claude Code ou d'Orca peut les changer.

## Installer

Il faut Orca 1.4.300 ou plus récent, et Claude Code à jour, connecté à un abonnement Claude.

```sh
orca plugin install svillebrun.claude-usage-live
```

Orca affiche les accès demandés et la même commande avec `--approve ap1-…` : la relancer telle quelle. L'installation a réussi quand la barre d'état affiche des pourcentages : `running` dans `orca plugin list` dit seulement que le plugin tourne, pas que Claude répond.

Si l'ancienne version `local.claude-usage-live` est installée, la retirer **après** cette vérification :

```sh
orca plugin uninstall local.claude-usage-live
```

## Mettre à jour

Rien à faire : Orca installe seul les nouvelles versions du catalogue communautaire, environ 12 h après leur mise en ligne, si « Update plugins automatically » est activé (par défaut). Pour ne pas attendre :

```sh
orca plugin update svillebrun.claude-usage-live
```

Orca ne redemande une approbation que si la version réclame de nouveaux accès ; en attendant, l'ancienne continue de tourner.

## Dépanner

- **`plugin_system_disabled`** : dans Orca, Settings → Plugins → « Turn on plugins ».
- **`orca` introuvable** : utiliser `/Applications/Orca.app/Contents/Resources/bin/orca`.
- **« Claude : non connecté »** : le compte sélectionné dans Orca n'est pas connecté à un abonnement Claude. Le reconnecter, puis cliquer sur l'indicateur.
- **« Claude : usage indisponible »** : `orca plugin logs svillebrun.claude-usage-live`. `unknown option` veut dire que Claude Code est trop ancien : `claude update`.

## Développer

```sh
orca plugin test .
orca plugin validate .
```

Publier une version, depuis `main` avec tout commité :

```sh
scripts/release.sh 0.1.3
```

Le script lance les tests, met à jour `orca-plugin.json`, puis pousse le commit et le tag ensemble. Ne jamais déplacer un tag publié : corriger avec une nouvelle version. Le catalogue reprend le nouveau tag tout seul.

## Licence

MIT
