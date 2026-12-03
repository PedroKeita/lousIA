# Third-party notices

LousIA's own code is licensed under the MIT License (see [LICENSE](LICENSE)).
Third-party components keep their own licenses. The main ones:

## tldraw (required attention)

The board page is built on the **tldraw SDK** (`tldraw`, `@tldraw/editor`, `@tldraw/driver`).
tldraw is **not** open source. Its license is the [tldraw license](https://github.com/tldraw/tldraw/blob/main/LICENSE.md), which:

- allows use in development environments and modification;
- does not allow use in production environments;
- requires a license key in production (HTTPS on a non-loopback domain with `NODE_ENV=production`). Without one, the editor stops rendering after five seconds;
- does not allow distributing the SDK as a standalone product (only as part of another application);
- requires a verbatim copy of its license in any distribution, and that its notices are kept.

What this means for LousIA:

- Running it on your own computer (`localhost`) is development-style use and needs no key.
- Publishing the code under MIT is fine. The MIT license covers LousIA's code only; it does not change tldraw's terms.
- Hosting a public demo on the web counts as production. That needs a tldraw license key: a hobby license for non-commercial projects (with approval and a "made with tldraw" watermark) or a commercial license. See https://tldraw.dev/pricing and https://tldraw.dev/sdk-features/license-key.

## Other dependencies

| Package | License |
|---|---|
| elkjs | EPL-2.0 or GPL-3.0-or-later (used under EPL-2.0) |
| dompurify | MPL-2.0 or Apache-2.0 (used under Apache-2.0) |
| lru-cache | BlueOak-1.0.0 |

All other dependencies are under permissive licenses (MIT, ISC, BSD, Apache-2.0, 0BSD).

## Icon libraries (not distributed)

The icon libraries in `assets/` (Excalidraw libraries and icons from AWS, Slack, Docker, Google and others) are **not** part of this repository. Each one keeps its own license, and they are only used locally.
