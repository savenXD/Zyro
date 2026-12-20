#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"; then
  echo "Install Node.js 22 or newer from https://nodejs.org/en/download and try again."
  exit 1
fi
exec node server.mjs --open
