#!/bin/sh
# Builds the site and publishes it to the gh-pages branch, which GitHub Pages serves.
set -e
cd "$(dirname "$0")/.."
remote=$(git remote get-url origin)
npm run build
cd dist
touch .nojekyll # serve the files as they are
rm -rf .git
git init -q -b gh-pages
git add -A
git commit -qm "Deploy $(git -C .. rev-parse --short HEAD)"
git push -f "$remote" gh-pages
rm -rf .git
echo "Published. The site updates within a minute or two."
