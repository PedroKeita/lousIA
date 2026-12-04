# LousIA infrastructure

One server, always up, and the clients (Claude Desktop, Claude Code, other AIs) just connect to it.

```
service (Windows: WinSW · Linux: systemd · macOS: launchd)
  └─ node dist/server.js  →  http://127.0.0.1:5175  (page + WebSocket + /mcp + /health)
        ▲
Claude Desktop (mcp-remote) · Claude Code (HTTP) · MCP Inspector
```

## Service

```bash
npm run build
npm run service install     # installs, starts it and starts it at boot
npm run service status      # also: start | stop | restart | uninstall
```

- **Windows:** uses [WinSW](https://github.com/winsw/winsw), downloaded on the first install to `deploy/windows/bin/` and checked against a pinned SHA-256. Run `install` and `uninstall` in an **administrator** terminal. Service logs in `.lousa-cache/logs/service/`.
- **Linux:** creates a systemd **user** service (`~/.config/systemd/user/lousia.service`), without root, so it can see your image folders and Obsidian. To start at boot even without a login: `loginctl enable-linger "$USER"`. Logs: `journalctl --user -u lousia -f`.
- **macOS:** creates a user LaunchAgent (`~/Library/LaunchAgents/dev.lousia.server.plist`), without root. It starts when you log in and restarts if it crashes. launchd logs in `.lousa-cache/logs/launchd.*.log`.
- After `npm run build`, run `npm run service restart` to load the new version.

LousIA's own logs (JSON, one file per day, last 7): `.lousa-cache/logs/lousia.<date>.<n>.log`.

## Connecting the clients

`npm run mcp:config` prints the right configuration for your machine.

- **Claude Desktop** speaks stdio, so it goes through [mcp-remote](https://www.npmjs.com/package/mcp-remote), a stateless proxy: opening several chats does not create several boards.
- **Claude Code** connects directly: `claude mcp add --scope user --transport http lousia http://127.0.0.1:5175/mcp`.
- Older configurations (`node dist/server.js` without the service) still work: with the service up, they just forward to it.

## Development with PM2

To keep the server running in the background while you develop, without installing a service:

```bash
npm run pm2:start    # restarts by itself if it crashes and on every npm run build
npm run pm2:logs
npm run pm2:stop
```

## Testing the tools without Claude

```bash
npm run mcp:tools     # lists the tools (MCP Inspector, command line)
npm run mcp:inspect   # opens the MCP Inspector in the browser to call each tool by hand
```

## Monitoring with Uptime Kuma

[Uptime Kuma](https://github.com/louislam/uptime-kuma) is a dashboard that watches the server and alerts you if it goes down. It reads LousIA's `GET /health`:

```json
{ "ok": true, "name": "lousia", "version": "0.2.0", "uptimeS": 3600, "lesson": { "id": "16", "title": "Mitosis vs meiosis", "elements": 10 }, "pages": 1 }
```

### Install (without Docker)

```bash
git clone https://github.com/louislam/uptime-kuma.git
cd uptime-kuma
npm run setup
npx pm2 start server/server.js --name uptime-kuma   # runs at http://localhost:3001
```

### Suggested monitors

| Monitor | Type | Settings | Purpose |
|---|---|---|---|
| LousIA up | HTTP(s) - Keyword | URL `http://127.0.0.1:5175/health`, keyword `"ok":true`, interval 60 s | Alerts when the server goes down |
| Board open | HTTP(s) - Json Query | URL `http://127.0.0.1:5175/health`, expression `pages`, condition `>` `0` | Shows whether a board page is connected |
| Version | HTTP(s) - Json Query | expression `version`, expected value = the `package.json` version | Catches an old server still running after a build |

Kuma's notifications can send alerts to Telegram, Discord, e-mail and more.

## The board on a tablet or phone with Tailscale

[Tailscale](https://tailscale.com) builds a private network between your devices. The server still listens only on `127.0.0.1`; Tailscale forwards the page over HTTPS, only to the devices on your account.

1. Install Tailscale on the PC and on the tablet/phone and sign in with the same account.
2. On the PC, publish the board to your network:
   ```bash
   tailscale serve --bg 5175
   tailscale serve status   # shows the address, e.g. https://my-pc.tail1234.ts.net
   ```
3. Open that address on the tablet.
4. To answer flashcards from the tablet, allow the origin in `.env`:
   ```
   LOUSA_ORIGINS=https://my-pc.tail1234.ts.net
   ```

Security: only the **page** goes through Tailscale. The `/mcp` endpoint refuses any request that comes through a proxy (403), so the tools stay available only to clients on this computer. To stop: `tailscale serve reset`. Do not use `tailscale funnel`, which opens it to the whole internet. Anyone on your tailnet can see and change the board through the page: use it only on a tailnet of your own, without sharing the machine with other people.
