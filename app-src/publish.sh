#!/bin/sh
# Construit Agenda et copie le résultat à la racine du dépôt (servie par GitHub Pages).
set -e
cd "$(dirname "$0")"
npm run build
rm -rf ../assets
cp -r dist/assets ../assets
cp dist/index.html ../index.html
