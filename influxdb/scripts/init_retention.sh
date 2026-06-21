#!/bin/sh
set -e

INFLUX_URL="${INFLUX_URL:-http://influxdb:8086}"
RETENTION="${RETENTION:-168h}"

echo "Actualizando retención del bucket '${INFLUX_BUCKET}' a ${RETENTION}..."

influx bucket update \
  --host      "$INFLUX_URL" \
  --token     "$INFLUX_TOKEN" \
  --org       "$INFLUX_ORG" \
  --name      "$INFLUX_BUCKET" \
  --retention "$RETENTION"

echo "Retención configurada correctamente."
