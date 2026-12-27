#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then npm ci --ignore-scripts; fi
if [ ! -f .env ]; then npm run setup; fi
exec npm start
