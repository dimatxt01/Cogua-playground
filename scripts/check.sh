#!/usr/bin/env bash
# Types, tests and build. The eval calls the real AI and costs money, so it is separate: npm run eval
set -euo pipefail
cd "$(dirname "$0")/.."
npx tsc --noEmit
npx vitest run
npx next build
