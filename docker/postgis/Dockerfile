# PostGIS built for this image's PostgreSQL 18. Alpine's own `postgis`
# package moved to PostgreSQL 19 (3.7.0-r2), so `apk add postgis` on
# postgres:18-alpine no longer works. Same major version: existing data
# volumes keep working.
FROM postgis/postgis:18-3.6-alpine

COPY 10-enable-postgis.sql /docker-entrypoint-initdb.d/
