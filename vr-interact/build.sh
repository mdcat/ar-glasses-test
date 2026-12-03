#!/bin/sh
# Bundles src/ + three.js into app.js. NM = a node_modules folder with three + esbuild (npm i three esbuild).
NM=${NM:-/tmp/npmt/node_modules}
NODE_PATH=$NM $NM/.bin/esbuild src/main.js --bundle --format=esm --minify --target=es2020 --outfile=app.js
