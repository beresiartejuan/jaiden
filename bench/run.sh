#!/bin/bash
# usage: bench/run.sh "?n=200&p3=0" [runs]   (needs `pnpm exec vite --config bench/vite.config.ts` running)
CH=$(ls ~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome | head -1)
for i in $(seq 1 ${2:-3}); do
  "$CH" --headless=new --no-sandbox --enable-unsafe-swiftshader --window-size=1200,900 --virtual-time-budget=60000 --dump-dom "http://localhost:1499/$1" 2>/dev/null | grep -o 'RESULT {[^}]*}'
done
