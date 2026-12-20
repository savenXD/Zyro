#!/bin/sh
cd "$(dirname "$0")" || exit 1
for runtime in "Zyro Runtime/desktop.mjs" "desktop.mjs"; do
  if [ -f "$runtime" ]; then break; fi
done
if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"; then
  echo "Install Node.js 22 or newer from https://nodejs.org/en/download and try again."
  exit 1
fi
node "$runtime"
