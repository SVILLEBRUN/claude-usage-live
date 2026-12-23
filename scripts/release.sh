#!/usr/bin/env bash
# Publie une version : tests, version du manifeste, commit et tag poussés ensemble.
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "✗ $*" >&2; exit 1; }

version="${1:-}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "usage : scripts/release.sh X.Y.Z"
tag="v$version"
orca="$(command -v orca || echo /Applications/Orca.app/Contents/Resources/bin/orca)"

[[ "$(git branch --show-current)" == main ]] || fail "il faut être sur main"
[[ -z "$(git status --porcelain)" ]] || fail "des changements ne sont pas commités"
git fetch --quiet --tags origin
git merge-base --is-ancestor origin/main HEAD || fail "main est en retard sur origin/main"

last="$(git tag --list 'v*' --sort=-v:refname | head -n 1)"
if [[ -n "$last" ]]; then
  newest="$(printf '%s\n' "$last" "$tag" | sort -V | tail -n 1)"
  [[ "$tag" != "$last" && "$newest" == "$tag" ]] || fail "$tag doit être plus récent que $last"
fi

"$orca" plugin test .

trap 'git checkout --quiet HEAD -- orca-plugin.json' EXIT
sed -i.bak -E "s/^(  \"version\": \")[^\"]+/\1$version/" orca-plugin.json
rm orca-plugin.json.bak
grep -q "^  \"version\": \"$version\"" orca-plugin.json || fail "version introuvable dans orca-plugin.json"
"$orca" plugin validate .

if [[ -n "$last" ]]; then
  echo "Manifeste depuis $last (un nouvel accès, événement ou commande redemande une approbation) :"
  git --no-pager diff "$last" -- orca-plugin.json
fi
read -r -p "Publier $tag ? [o/N] " answer
[[ "$answer" == o ]] || fail "annulé, rien n'est publié"

git diff --quiet -- orca-plugin.json || git commit --quiet -m "Version $version" -- orca-plugin.json
git tag -a "$tag" -m "$tag"
git push --atomic origin main "$tag" || { git tag -d "$tag"; fail "push refusé, tag local retiré : relancer après correction"; }
echo "✓ $tag publié"
