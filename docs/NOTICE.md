# Third-party notices

LousIA's own code is licensed under the MIT License (see [LICENSE](../LICENSE)).
Third-party components keep their own licenses. The main ones:

## Excalidraw

The board page is built on [Excalidraw](https://github.com/excalidraw/excalidraw) (`@excalidraw/excalidraw`), MIT License, Copyright (c) 2020 Excalidraw.

The production build copies the fonts that ship with Excalidraw into `web/dist/fonts` (so the board works offline). They keep their own open font licenses, mostly the SIL Open Font License 1.1 (Excalifont, Virgil, Cascadia Code, Nunito, Lilita One, Xiaolai and others).

## Other dependencies

| Package | License |
|---|---|
| elkjs | EPL-2.0 or GPL-3.0-or-later (used under EPL-2.0) |
| dompurify | MPL-2.0 or Apache-2.0 (used under Apache-2.0) |
| lru-cache | BlueOak-1.0.0 |

All other dependencies are under permissive licenses (MIT, ISC, BSD, Apache-2.0, 0BSD).

## Icon libraries (not distributed)

The icon libraries in `assets/` (Excalidraw libraries and icons from AWS, Slack, Docker, Google and others) are **not** part of this repository. Each one keeps its own license, and they are only used locally.
