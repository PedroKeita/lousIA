# Contributing to LousIA

**English** · [Português](../docs/i18n/CONTRIBUTING.pt-BR.md) · [Español](../docs/i18n/CONTRIBUTING.es.md) · [日本語](../docs/i18n/CONTRIBUTING.ja.md) · [简体中文](../docs/i18n/CONTRIBUTING.zh-CN.md) · [Русский](../docs/i18n/CONTRIBUTING.ru.md)

Thanks for helping. Bug reports, ideas, translations and code are all welcome.

## Before you start

- **Bugs and ideas:** open an issue first, so we can agree on the approach before you write code.
- **Security problems:** do not open a public issue. Follow [SECURITY.md](SECURITY.md).
- **Small fixes** (typos, docs, an obvious bug): a pull request without an issue is fine.

## Setup

You need **Node.js 22 or newer**.

```bash
npm install
npm run dev     # server on 5175 + page with hot reload on http://localhost:5173
npm run demo    # in another terminal: a scripted lesson, so you can see the board without Claude
```

## Checks

Run these before opening a pull request. CI runs the same ones:

```bash
npm run check   # typecheck + lint (oxlint) + format check (Prettier) + tests (Vitest)
npm run knip    # unused files, exports and dependencies
npm run build   # page + server
```

`npm run format` fixes formatting.

## How the code is organised

See the "Architecture" section of the [README](../README.md). The rules that matter most when you change code:

- **Layers:** `server/src/domain` is pure (no disk, network or clock), `application` only uses `domain`, and `infrastructure` never imports `interfaces`. oxlint enforces this.
- **The page only draws.** The server decides where everything goes; `web/src/canvas` turns the board into Excalidraw elements with pure functions.
- **Shared contract:** every message between server and page is a zod schema in [shared/board.ts](../shared/board.ts). Change the schema first.
- **Tests:** new behaviour comes with a test in `tests/`, mirroring the source path. Prefer testing pure functions.
- **Token budget:** tool descriptions are sent to Claude on every message. A test fails if they grow past the budget; keep them short.

## Languages

- Code, comments, commit messages and the English docs are in **English**.
- The texts Claude reads (tool descriptions, server instructions, the teacher skill) and the page's labels are in **Brazilian Portuguese**. That is deliberate: they shape how Claude teaches.
- Translations of the README and of this guide are welcome. Keep the language links at the top of every version in sync.

## Commits and pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `perf:`, `ci:`.
- One change per pull request. Explain what changed and how you tested it; add a screenshot when the board looks different.
- Do not commit secrets, `.env` files, or files from `.lousa-cache/` or `assets/`.

## License

By contributing you agree that your contribution is licensed under the [MIT License](../LICENSE).
