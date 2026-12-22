# Changelog

## [0.6.0](https://github.com/PedroKeita/lousIA/compare/lousia-v0.5.0...lousia-v0.6.0) (2026-12-22)


### Features

* enhance BoardRegistry with BoardStorage interface and logging improvements ([8bc0b84](https://github.com/PedroKeita/lousIA/commit/8bc0b8490a34438fcb13d01e74107bad2911f9fc))
* implement support for multiple boards and diagram mode, including export functionality ([1388eb1](https://github.com/PedroKeita/lousIA/commit/1388eb1d76e25c41cbeabc550e38a3f8d8102146))


### Bug Fixes

* keep board registry constants private so the unused-export check passes ([d0bfa6a](https://github.com/PedroKeita/lousIA/commit/d0bfa6a09c50ae4030857b07863084c90d91a4d4))

## [0.5.0](https://github.com/PedroKeita/lousIA/compare/lousia-v0.4.0...lousia-v0.5.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* remove relay mode; one board server per port, the bridge and the demo connect to it

### Features

* publishable npm package with a lousia CLI (setup, service) ([7c68220](https://github.com/PedroKeita/lousIA/commit/7c682201ada66aec6d3ce2f8a6b7ffd4249cd88b))


### Bug Fixes

* translate the tool messages the first pass missed ([4e81f5c](https://github.com/PedroKeita/lousIA/commit/4e81f5c98fe69217273ba83d2f37799ebc30466f))


### Code Refactoring

* remove relay mode; one board server per port, the bridge and the demo connect to it ([a0255c0](https://github.com/PedroKeita/lousIA/commit/a0255c048e05af01fa02b6f9a2fd887359b9fdc6))

## [0.4.0](https://github.com/PedroKeita/lousIA/compare/lousia-v0.3.1...lousia-v0.4.0) (2026-12-04)


### Features

* doctor, service and client-config messages in English ([f6f5e44](https://github.com/PedroKeita/lousIA/commit/f6f5e444c57e9ab4dab5fd6a6439cdc3b941d2eb))
* English names for settings (LOUSA_MODES, LOUSA_IMAGE_DIRS, LOUSA_DATA_DIR, LOUSA_ORIGINS); the Portuguese names still work ([634cee7](https://github.com/PedroKeita/lousIA/commit/634cee73332ed9b98eac7063d590b78904185166))
* LOUSA_LANG picks the language of Obsidian notes and flashcards (en by default, pt-BR) ([60f7190](https://github.com/PedroKeita/lousIA/commit/60f71908b09e9df7fb0b54a2d8a197d72886f0f2))
* Python study scripts print in English ([9559fd9](https://github.com/PedroKeita/lousIA/commit/9559fd992de463ef4840e9e39283dc395ae98d5a))
* teacher manual and tool descriptions in English; the model still talks in the user's language ([2aff2b6](https://github.com/PedroKeita/lousIA/commit/2aff2b60505454d0219f585c1288f8930bfa4cf3))
* the page follows the browser language (English, or Portuguese for pt locales) ([fd9d475](https://github.com/PedroKeita/lousIA/commit/fd9d475d5e103f7395f0363446d9b617c2e43974))
* tool answers, errors and server logs in English ([b09f937](https://github.com/PedroKeita/lousIA/commit/b09f9375ef511e30563eaad52bd2aa82eb9e770d))

## [0.3.1](https://github.com/PedroKeita/lousIA/compare/lousia-v0.3.0...lousia-v0.3.1) (2026-12-04)


### Bug Fixes

* compare the vault's real path, so symlinked or 8.3 temp folders (macOS, Windows CI) are not seen as outside it ([f7bdf82](https://github.com/PedroKeita/lousIA/commit/f7bdf825ace6433b6873c91c5f553acc24528426))
* give vault note paths relative to the vault's real path (macOS, Windows CI) ([048ea10](https://github.com/PedroKeita/lousIA/commit/048ea100c347c9d41a79f772e27d6a11f25285d0))
* **security:** cap the image cache (LRU, LOUSA_CACHE_MAX_MB, default 500 MB); warn that the tailnet can edit the board ([97fb412](https://github.com/PedroKeita/lousIA/commit/97fb412a32d8e79b38dcc46e8e0f7a1c19fd91f2))
* **security:** neutralise plugin code (dataviewjs, inline $=, Templater) in notes saved to Obsidian ([26aec2d](https://github.com/PedroKeita/lousIA/commit/26aec2d37c9f0bef58ec62d595bf275846144e3a))
* **security:** refuse network paths for local images, check folders before opening, one message for missing or outside; relative paths resolve inside the allowed folders ([e2832c6](https://github.com/PedroKeita/lousIA/commit/e2832c669f0713b6bcb8a96e94b954e87ea843eb))
* **security:** reject cross-site and DNS-rebinding requests on HTTP, MCP and the board WebSocket ([5001bb5](https://github.com/PedroKeita/lousIA/commit/5001bb5ec94a6156999db065a2f592e0b1ab7f82))
* **security:** verify WinSW's SHA-256 before installing it; escape % and $ in the systemd unit ([23e9eb1](https://github.com/PedroKeita/lousIA/commit/23e9eb1162d1671eeeeca6636ec402320585fe08))

## [0.3.0](https://github.com/PedroKeita/lousIA/compare/lousia-v0.2.0...lousia-v0.3.0) (2026-12-03)


### ⚠ BREAKING CHANGES

* board_table, board_circle, board_illustration, board_diagram and board_write no longer exist; restart Claude Desktop and re-send the skill.
* Claude Desktop must be restarted and tool permissions granted again, since every tool name changed.

### Features

* .env.example and optional .env loading ([50d3185](https://github.com/PedroKeita/lousIA/commit/50d3185b589cf988dd4427cc5f508d976bcadfbc))
* add /health endpoint with version, uptime and lesson status ([9fb1a8a](https://github.com/PedroKeita/lousIA/commit/9fb1a8a456c3ed281512a4261fafc3774734968f))
* add LousIA server with MCP tools for interactive whiteboard functionality ([10b9e3f](https://github.com/PedroKeita/lousIA/commit/10b9e3f26fc3e5058b21d4c7130a44f6e219918a))
* Claude learns about real overlaps on the board ([6a75f19](https://github.com/PedroKeita/lousIA/commit/6a75f19f429ddb78c30eda759075cb3de8631392))
* connect Claude Desktop chats to a persistent board via a thin bridge ([e9811a0](https://github.com/PedroKeita/lousIA/commit/e9811a070925d91f92dbcc665c8a2f00efd61b25))
* connect Claude Desktop through mcp-remote and print client configs ([b24970f](https://github.com/PedroKeita/lousIA/commit/b24970f3058c3f033ca5e8823260ad69324e436a))
* escrita animada à mão na página ([92f71b1](https://github.com/PedroKeita/lousIA/commit/92f71b1174c491933aabfdaa5df0e091ae67dbb5))
* exam mode to hide and reveal parts of the board ([ac50fec](https://github.com/PedroKeita/lousIA/commit/ac50fec5f1e759552215c59f01ec2173488bbda4))
* export flashcards to Anki and print study stats (Python scripts) ([2638517](https://github.com/PedroKeita/lousIA/commit/26385176f2eca2540932ecc9130c0b0fa8dffbd5))
* fallback de largura para miniaturas da Wikimedia ([b32bc3b](https://github.com/PedroKeita/lousIA/commit/b32bc3b77ba78fd7a5c4aa961203c72c7dbde9c3))
* flashcards with spaced repetition and Anki export ([9bb60ed](https://github.com/PedroKeita/lousIA/commit/9bb60edc8f7a3cc1a08760adc2f0b72fe77433e1))
* ids estáveis para todos os elementos da lousa ([6b1be63](https://github.com/PedroKeita/lousIA/commit/6b1be63713ca515c3adea00772ab0e6617776317))
* implement image handling features including downloading, validation, and SVG sanitization ([3e142a2](https://github.com/PedroKeita/lousIA/commit/3e142a2a88ad357ab8312133884db3c6c33eefda))
* keep elements the user moves or resizes by hand on the board ([6702751](https://github.com/PedroKeita/lousIA/commit/6702751ce07b8fa01c0f3e911de2ec2dcc752321))
* language mode with corrections and vocabulary cards ([e5fe20b](https://github.com/PedroKeita/lousIA/commit/e5fe20b50b2291228c898bc27352e5eb5ab04522))
* lesson archive is off by default (LOUSA_ARCHIVE=1 turns it on) ([3c4a1b8](https://github.com/PedroKeita/lousIA/commit/3c4a1b84633f25af8047bc8c41bb866f36bd3fb7))
* lousa_apagar(ids) ([27a7473](https://github.com/PedroKeita/lousIA/commit/27a74730e1a04468f6e6bff948a680b0dbdc1385))
* lousa_buscar_imagem searches Wikimedia Commons for free images ([fa6488c](https://github.com/PedroKeita/lousIA/commit/fa6488c3c2ad94a43a1185c6a74963a7b397b385))
* lousa_circular draws a hand-drawn circle inside a named place ([65df18c](https://github.com/PedroKeita/lousIA/commit/65df18cc3dec1f89b26cb4bdd4d0f4124d858907))
* lousa_destacar(id, estilo) ([9b8a890](https://github.com/PedroKeita/lousIA/commit/9b8a890220df705163d3e70b243337aa40701cb3))
* lousa_editar can grow or shrink a note's text one step at a time ([509eeec](https://github.com/PedroKeita/lousIA/commit/509eeeca106c1ef255933964d380de3fbbf01aa9))
* lousa_editar moves nodes and notes (lugar, ao_lado_de, abaixo_de) ([ab9f8cb](https://github.com/PedroKeita/lousIA/commit/ab9f8cb6a3e7cb78fd279165830fa835d0dd7131))
* lousa_editar(id, texto?, tamanho?, cor?) ([f1b40eb](https://github.com/PedroKeita/lousIA/commit/f1b40eb11e4019cca600da8248e5260441aa590c))
* lousa_historico lists and permanently deletes archived lessons ([e79d178](https://github.com/PedroKeita/lousIA/commit/e79d17806890a03a2c6c1a801306acc166252e1e))
* lousa_tabela draws a real table (header, rows, columns) ([9702f60](https://github.com/PedroKeita/lousIA/commit/9702f601410c9706aefa561d34a96cb3bf8e8634))
* lousa_ver returns a screenshot of the board as an image ([6b3ccde](https://github.com/PedroKeita/lousIA/commit/6b3ccde3d5ff862b552110dbdb09b4c41e53ce93))
* lousa_zoom accepts an exact zoom level (nivel, 1 = 100%) ([5e7e796](https://github.com/PedroKeita/lousIA/commit/5e7e79661a8f39bb45a1b1a399fd46bdc04e0dd5))
* macOS service with a launchd LaunchAgent ([e792544](https://github.com/PedroKeita/lousIA/commit/e792544ca958247abe9b5d07303647fbe083d72b))
* marcações do usuário e lousa_ler ([6281f86](https://github.com/PedroKeita/lousIA/commit/6281f86558971bcaf1c3223d6ec091ed3a7363f0))
* npm run doctor checks Node, install, build, port and configured folders; require Node 22 ([f3b59ea](https://github.com/PedroKeita/lousIA/commit/f3b59ea35126862c56b71f8380d0bc390ba60a40))
* Obsidian integration (search notes and save lessons) ([1d75c81](https://github.com/PedroKeita/lousIA/commit/1d75c81d2f5b3970575b8d6d2163a7b56db2cea9))
* PM2 ecosystem for running the server in the background during development ([7a3db89](https://github.com/PedroKeita/lousIA/commit/7a3db89a916816934ab46d7e4b4b1965992b0861))
* professor-lousia skill teaches Claude to give lessons on the board ([35bdb46](https://github.com/PedroKeita/lousIA/commit/35bdb46a8ee7956690300588af3f708f454116e0))
* replace tldraw with Excalidraw (MIT) for the board page ([1df5044](https://github.com/PedroKeita/lousIA/commit/1df504443e35f777bb5e01709c923c9b87fcc28d))
* replace tldraw with Excalidraw (MIT) for the board page ([4ba91bd](https://github.com/PedroKeita/lousIA/commit/4ba91bdc1d30fd2023b6ec516973bf94f1330c97))
* rotating JSON file log with pino and pino-roll ([eb8358b](https://github.com/PedroKeita/lousIA/commit/eb8358bf90e1bff1db417047bf8946806808a907))
* run LousIA as a Linux user service with systemd ([1d27a72](https://github.com/PedroKeita/lousIA/commit/1d27a725c58ad9ad29ffdcfe5339d651a789723d))
* run LousIA as a Windows service with WinSW ([b04cf95](https://github.com/PedroKeita/lousIA/commit/b04cf9542e972b130fd414d3e63df56eed39fef6))
* salvar a lousa em disco e arquivar aulas ([f2e661a](https://github.com/PedroKeita/lousIA/commit/f2e661acfe3538bb7f5da1d52d97ace2708b2cc6))
* script to convert Excalidraw libraries into SVGs for the board ([40b0e9a](https://github.com/PedroKeita/lousIA/commit/40b0e9abfe6dcd3fd0aae3d2d841aab93bde4a49))
* share the board page over Tailscale while keeping MCP local-only ([28be879](https://github.com/PedroKeita/lousIA/commit/28be879d1ba3c7d8cfa09b18cdbe2ca80d55698a))
* tamanho e cor nas anotações ([8e77a74](https://github.com/PedroKeita/lousIA/commit/8e77a744c594cee5ebcb7d0c5ea458e7f66bea6d))
* zoom e enquadramento automático da lousa ([61ee4d8](https://github.com/PedroKeita/lousIA/commit/61ee4d84fbb88943916e52e6e4a752ed091c4966))


### Bug Fixes

* a relay could lose its last change when it exited right after a tool call ([dd5d70c](https://github.com/PedroKeita/lousIA/commit/dd5d70cb54c400920ed4fa9894628eacb9c0e828))
* board stopped updating when instances of different versions were running ([1ba68dd](https://github.com/PedroKeita/lousIA/commit/1ba68dd037d07acb1a7b1158730d47612d9abe9d))
* declare UTF-8 in the WinSW configuration ([2d9f98f](https://github.com/PedroKeita/lousIA/commit/2d9f98fa124a2954fd603524d5fc276102b57acb))
* elements the user deletes on the page stay deleted ([5c5754a](https://github.com/PedroKeita/lousIA/commit/5c5754a0d1e1014df55eae6323bbbb170ccf1b58))
* fall back to curl when Node cannot download WinSW ([9b849ba](https://github.com/PedroKeita/lousIA/commit/9b849bab9abe6496008395281e74e2982b9f66f0))
* harden SVG style checks, report locked archive files, single-step exact zoom ([7cdad58](https://github.com/PedroKeita/lousIA/commit/7cdad58bee15e8d0dd771997b5455a7ab3b8ac5e))
* keep backslashes in the WinSW service paths ([4907573](https://github.com/PedroKeita/lousIA/commit/4907573ba404c17dd583de1bfbe0282163c6fb49))
* let lousa_ilustracao place SVGs with &lt;use&gt;, style colors and no size ([f6df2ff](https://github.com/PedroKeita/lousIA/commit/f6df2ffda1d9346b060814458aed2b80d64e26f1))
* mark zoom and highlight as read-only so clients can offer 'always allow' ([47daa41](https://github.com/PedroKeita/lousIA/commit/47daa41148feecd26c74a9244c2a0125b8cd445e))
* npm run demo runs the server itself instead of the bridge, which needs a build ([8343088](https://github.com/PedroKeita/lousIA/commit/834308810ac30b719379869a3fd9ee3d14e5c964))
* relay could undo its own recent changes with late echoes from the principal ([575333d](https://github.com/PedroKeita/lousIA/commit/575333dcfef4ef9bbd889451c31c61929176a112))
* rewrap board texts when the handwriting font loads; move the status badge off the library button ([9f2dd7f](https://github.com/PedroKeita/lousIA/commit/9f2dd7f6e0a6c549a621dbb0705096a028ceb1c1))
* the Desktop keeps its original launch command; the process becomes a bridge when a board is running ([a33f570](https://github.com/PedroKeita/lousIA/commit/a33f57039d6394ec7110df9e5f160d56bc1c45ad))
* user markings lost their target and could render below board shapes ([3c54b6d](https://github.com/PedroKeita/lousIA/commit/3c54b6dcf78d5b0b1ff5eb8abaedd8aec6bf9b6e))


### Performance Improvements

* LOUSA_MODOS turns optional tool groups on and off ([a93b166](https://github.com/PedroKeita/lousIA/commit/a93b16614ef3c8180234e9ab9bcf6005fea56b6c))
* lousa_passo applies a whole lesson step in one call ([9643358](https://github.com/PedroKeita/lousIA/commit/96433587eae935bdd6773c46ef21ee91a1c69fb3))
* move the teacher manual to MCP server instructions and shorten tool descriptions ([13ac75d](https://github.com/PedroKeita/lousIA/commit/13ac75d540a7c3e68326dc705aeaad9c0baf00b2))
* shorter tool responses and a compact lousa_ler ([3807270](https://github.com/PedroKeita/lousIA/commit/3807270ba90e6797e6c72be9c78594cce222af27))


### Reverts

* restore the tool definitions the client had approved (pre-Obsidian) ([dbee370](https://github.com/PedroKeita/lousIA/commit/dbee3708899509849d0d2923b4ca08bb2cb3669b))


### Code Refactoring

* English contract — board_* tools, fields, enums, routes; migrate old files ([d923d4f](https://github.com/PedroKeita/lousIA/commit/d923d4f13f45c1d4c6ce76eac31e799ef9aa2af0))
* merge overlapping MCP tools (13 -&gt; 10 in basic mode) ([b59c950](https://github.com/PedroKeita/lousIA/commit/b59c9502b23fd869693091c97244f9c5d41f77eb))
