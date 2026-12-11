# OSRM: road routes for riders (RD1)

Riders see the route to the shop and to the customer on Openow's own map.
The API asks this OSRM; browsers never call a router, so there are no keys,
no per-request cost, and the rider's position never leaves our server.

It's opt-in (compose profile `routing`). Without it, riders get a straight
line and the distance, so the app still works.

## Turn it on

1. Check the server: about **4 GB RAM free** while preparing (less to run)
   and **3 GB disk**.
2. In `.env`: `OSRM_URL=http://osrm:5000`
3. Start with the profile:

   ```sh
   docker compose -f compose.yaml -f compose.prod.yaml --profile routing up -d
   ```

   The first start downloads the Philippines extract from Geofabrik and
   prepares it (about 20 to 40 minutes). Later starts take seconds.

## Refresh the map (monthly)

```sh
docker compose --profile routing run --rm osrm-download refresh
docker compose --profile routing run --rm osrm-prepare
docker compose --profile routing restart osrm
```

`refresh` downloads a new extract and removes `READY`, so the prepare step
rebuilds.

## Wrong roads?

Riders have "Report a map problem", which opens
https://www.openstreetmap.org/fixthemap. Fixes reach us with the next
refresh.
