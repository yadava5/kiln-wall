for s in 1512x982@2 2560x1440 1920x1080; do echo "== $s"; timeout 200 node designs/_shared/dev-audit.mjs designs/glass 20 100 --size $s 2>&1 | cut -c1-240 | tail -28; done
