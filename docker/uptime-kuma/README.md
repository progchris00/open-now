# Downtime alerts with Uptime Kuma (S3-01.1)

`compose.prod.yaml` runs Uptime Kuma on the server, on 127.0.0.1:3001
only. Open it through an SSH tunnel:

```sh
ssh -L 3001:127.0.0.1:3001 <server>
# then http://localhost:3001
```

## Monitors (set up once, in its page)

| Monitor | Type | Target | Interval | Retries |
|---|---|---|---|---|
| Openow API | HTTP(s) – Keyword | `https://openow.online/api/health`, keyword `ok` | 60 s | 1 |
| Openow web | HTTP(s) | `https://openow.online/` | 60 s | 1 |
| Staging API | HTTP(s) – Keyword | `https://staging.openow.online/api/health`, keyword `ok` | 60 s | 1 |
| Backups | Push | (copy its push URL into `ALERT_WEBHOOK_URL`, or keep the team chat webhook there) | heartbeat 7 h | 0 |

With a 60 s interval and 1 retry, the team hears about an outage after
about **2 minutes** of downtime.

## Notifications

Add the team's channel under **Settings → Notifications** (Discord,
Slack, Telegram or email, all free) and tick it on every monitor.

Because Uptime Kuma runs on the same server, it can't report the server
itself going down. Also add a free external check of
`https://openow.online/api/health` (for example Cloudflare Health Checks or
UptimeRobot) with the same channel.
