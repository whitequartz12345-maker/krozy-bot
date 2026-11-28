# 24/7 deploy

Render Web Service is the primary host. A free service can sleep after inactivity, so a 5-minute keepalive hits `/health`.

## Render

- Runtime: Node
- Build: `npm ci`
- Start: `npm run deploy && npm start`
- Health check path: `/health`
- `/health` returns 503 until Discord gateway is ready, then 200
- Secret env vars: `DISCORD_TOKEN`, `CLIENT_ID`
- Normal env vars: `GUILD_ID=1572970825127166063`, `STATE_DIR=/data`, `RENDER=true`, `DOWNLOAD_FILES_ENABLED=1`
- Download lock: set `DOWNLOAD_CHANNEL_ID` in the Render dashboard to the Krozy download channel id

`render.yaml` already contains these settings.

## Keepalive

Create a free cron-job.org job:

- URL: `https://YOUR-RENDER-URL/health`
- Interval: every 5 minutes
- Request method: GET
- Expected response: 200

After deploy, check `/health`. A healthy response looks like:

```json
{
  "ok": true,
  "ready": true,
  "bot": "Krozy#0000",
  "guilds": 1,
  "ping": 42,
  "uptimeSeconds": 61,
  "guildId": "1572970825127166063"
}
```

`ready` is the field that matters. `ok` only proves the HTTP listener is up.
