# Krozy Bot

Krozy is a standalone Discord bot for guild `1572970825127166063`.
It is its own client with its own space: Components V2 panels, a button ticket system, full server setup, Krozy jar downloads, and a health endpoint for 24/7 hosting.

Nothing in this bot reads from, points to, or serves files from the old stack.

## Commands

| Command | Visibility | Job |
|---|---|---|
| `/ticket` | everyone | Open a Krozy ticket modal |
| `/download` | everyone* | Download a published Krozy client jar |
| `/setup` | private | Create staff role, info/ticket categories, rules/welcome/updates/logs channels, and post panels |
| `/tickets` | private | Post or refresh the Components V2 ticket panel |
| `/publish` | private | Publish a Krozy `.jar` into the isolated download manifest |
| `/panel` | private | Post a large Components V2 panel with title, body, caption, image, mention and reactions |
| `/message2` | private | Components V2 message using `text`, `description`, `caption`, `image`, `local`, `file` and `react` |
| `/health` | private | Show ping, uptime, guild count, memory and HTTP state |

`*` `/download` is scoped by `DOWNLOAD_CHANNEL_ID`. Configured admins are exempt.

## Download isolation

- `/publish` accepts only `.jar` attachments.
- File names must start with `krozy`.
- Legacy tokens are rejected: old client names, loader, payload, backup, old, test.
- Jar magic bytes are checked; ZIP/README/EXE uploads are rejected.
- Files are stored under `downloads/<VERSION>/`.
- `downloads/manifest.json` is the only download index.
- Each published jar records size, SHA256, publisher id and timestamp.
- Every publish is mirrored to the ticket log channel when `/setup` created one.
- `/download` only serves that manifest. It never scans the workspace.

## Invite

Administrator invite template:

```txt
https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=268561432&scope=bot%20applications.commands
```

Fill `CLIENT_ID` with the Krozy application ID from the Discord Developer Portal.

## Local setup

1. Create a Discord application and bot for Krozy.
2. Copy `.env.example` to `.env`.
3. Fill `DISCORD_TOKEN` and `CLIENT_ID`. `GUILD_ID` is already set to the Krozy server.
4. Set `DOWNLOAD_CHANNEL_ID` to the channel where `/download` is allowed.
5. Invite the bot with the Administrator link above.
6. Run:

```powershell
npm ci
npm run deploy
npm start
```

7. In the server, run `/setup` once.
8. Publish the first jar with `/publish`.

Panel images go in `assets/`. Generated ids go in `data/state.json`.
