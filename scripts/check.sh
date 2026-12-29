#!/usr/bin/env bash
# Tests and build. The build also type-checks everything, tests and evals included.
# The eval calls the real AI and costs money, so it is separate: npm run eval
cd "$(dirname "$0")/.."
failed=0
npx next build & build=$!
npx vitest run || failed=1
wait $build || failed=1
exit $failed
