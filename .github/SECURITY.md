# Security policy

## Supported versions

Only the latest version on the `main` branch gets security fixes.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report it privately through GitHub: on the repository page, open **Security → Report a vulnerability** ([private vulnerability reporting](https://github.com/PedroKeita/lousAI/security/advisories/new)). Include:

- what an attacker can do, and under which setup (local only, `tailscale serve`, a reverse proxy…);
- the steps to reproduce it;
- the version or commit you tested.

You should get an answer within 7 days. Once a fix is ready, the advisory is published with credit to you, unless you prefer to stay anonymous.

## Scope

LousIA is designed to run on your own machine. Things that are in scope:

- the HTTP and WebSocket server (`/mcp`, `/ws`, `/api`, `/images`, `/health`) and its origin checks;
- image downloads (SSRF protections, size and type checks) and SVG sanitization;
- file access: the Obsidian vault and the folders in `LOUSA_PASTAS_IMAGENS` must not be escaped;
- the service installers in `scripts/service/`.

Exposing the server to the internet without a proxy that adds authentication is outside the supported setup.
