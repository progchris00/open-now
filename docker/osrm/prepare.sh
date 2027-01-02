#!/bin/sh
# RD1: prepare the Philippines map for OSRM once (car profile, MLD).
# Skips when the prepared files exist; delete /data/READY to rebuild.
set -eu
cd /data
if [ -f READY ]; then
  echo "OSRM data ready."
  exit 0
fi
test -s philippines.osm.pbf || { echo "philippines.osm.pbf missing"; exit 1; }
osrm-extract -p /opt/car.lua philippines.osm.pbf
osrm-partition philippines.osrm
osrm-customize philippines.osrm
date -u +%Y-%m-%dT%H:%M:%SZ > READY
echo "OSRM data prepared."
