# Claude Usage Live

Affiche les limites Claude en direct dans la barre d'état d'Orca : 5 h, semaine et, si l'abonnement en a, crédits d'utilisation.

- **Source** : la requête `get_usage` du CLI `claude`, sans prompt ni token consommé.
- **Rythme** : toutes les 3 min, au changement d'état d'un agent dans un terminal (toutes les 2 min au plus) et au clic. Claude limite ces lectures par compte, et Orca en fait aussi. Après plusieurs échecs, les essais s'espacent jusqu'à 15 min. Le temps restant avance toutes les 30 s.
- **Couleurs et notifications** : jaune à 80 %, rouge à 90 %, dernière alerte à 100 %. Seuils dans `src/display.ts` (couleurs) et `src/alerts.ts` (notifications).
- **Icône d'avertissement** : la dernière lecture date de plus de 10 min.

`get_usage` est une requête interne du CLI : une mise à jour de Claude Code peut la changer.

## Installer

Il faut Orca 1.4.300 ou plus récent, et Claude Code connecté à un abonnement Claude.

```sh
orca plugin install SVILLEBRUN/claude-usage-live   # affiche les accès et la commande avec --approve
orca plugin update svillebrun.claude-usage-live    # mettre à jour
orca plugin logs svillebrun.claude-usage-live      # erreurs éventuelles
```

## Développer

```sh
orca plugin test .
orca plugin validate .
```

Publier une version : augmenter `version` dans `orca-plugin.json`, puis pousser un tag `vX.Y.Z`.
