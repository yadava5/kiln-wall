for d in bento glass; do for s in 1512x982@2 2560x1440 1920x1080; do echo "== $d $s"; node designs/_shared/dev/geomcheck.mjs designs/$d --size $s 2>&1 | tail -12; done; done
