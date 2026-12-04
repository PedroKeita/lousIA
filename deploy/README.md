# Infraestrutura da LousIA

Um único servidor, sempre de pé, e os clientes (Claude Desktop, Claude Code, outras IAs) só se conectam a ele.

```
serviço (Windows: WinSW · Linux: systemd · macOS: launchd)
  └─ node dist/server.js  →  http://127.0.0.1:5175  (página + WebSocket + /mcp + /health)
        ▲
Claude Desktop (mcp-remote) · Claude Code (HTTP) · MCP Inspector
```

## Serviço

```bash
npm run build
npm run service install     # instala, liga e faz subir no boot
npm run service status      # também: start | stop | restart | uninstall
```

- **Windows:** usa o [WinSW](https://github.com/winsw/winsw), baixado na primeira instalação para `deploy/windows/bin/`. Rode `install` e `uninstall` num terminal **de administrador**. Logs do serviço em `.lousa-cache/logs/service/`.
- **Linux:** cria um serviço **do usuário** do systemd (`~/.config/systemd/user/lousia.service`), sem root, então ele enxerga suas pastas de imagens e o Obsidian. Para subir no boot mesmo sem login: `loginctl enable-linger "$USER"`. Logs: `journalctl --user -u lousia -f`.
- **macOS:** cria um LaunchAgent do usuário (`~/Library/LaunchAgents/dev.lousia.server.plist`), sem root. Sobe quando você faz login e reinicia se cair. Logs do launchd em `.lousa-cache/logs/launchd.*.log`.
- Depois de um `npm run build`, rode `npm run service restart` para carregar a versão nova.

Logs da própria LousIA (JSON, um arquivo por dia, últimos 7): `.lousa-cache/logs/lousia.<data>.<n>.log`.

## Conectar os clientes

`npm run mcp:config` imprime a configuração certa para a sua máquina.

- **Claude Desktop** fala stdio, então passa pelo [mcp-remote](https://www.npmjs.com/package/mcp-remote), um repassador sem estado: abrir vários chats não cria várias lousas.
- **Claude Code** conecta direto: `claude mcp add --scope user --transport http lousia http://127.0.0.1:5175/mcp`.
- Configurações antigas (`node dist/server.js` sem o serviço) continuam funcionando: com o serviço de pé, elas só repassam para ele.

## Desenvolvimento com PM2

Para deixar o servidor rodando em segundo plano enquanto desenvolve, sem instalar serviço:

```bash
npm run pm2:start    # reinicia sozinho se cair e a cada npm run build
npm run pm2:logs
npm run pm2:stop
```

## Testar as ferramentas sem o Claude

```bash
npm run mcp:tools     # lista as ferramentas (MCP Inspector, linha de comando)
npm run mcp:inspect   # abre o MCP Inspector no navegador para chamar cada ferramenta à mão
```

## Monitoramento com Uptime Kuma

[Uptime Kuma](https://github.com/louislam/uptime-kuma) é um painel que vigia o servidor e avisa se ele cair. Ele lê o `GET /health` da LousIA:

```json
{ "ok": true, "name": "lousia", "version": "0.2.0", "uptimeS": 3600, "lesson": { "id": "16", "title": "Mitose x meiose", "elements": 10 }, "pages": 1 }
```

### Instalar (sem Docker)

```bash
git clone https://github.com/louislam/uptime-kuma.git
cd uptime-kuma
npm run setup
npx pm2 start server/server.js --name uptime-kuma   # fica em http://localhost:3001
```

### Monitores sugeridos

| Monitor | Tipo | Configuração | Para quê |
|---|---|---|---|
| LousIA no ar | HTTP(s) - Keyword | URL `http://127.0.0.1:5175/health`, palavra `"ok":true`, intervalo 60 s | Avisa se o servidor cair |
| Lousa aberta | HTTP(s) - Json Query | URL `http://127.0.0.1:5175/health`, expressão `pages`, condição `>` `0` | Mostra se alguma página da lousa está conectada |
| Versão | HTTP(s) - Json Query | expressão `version`, valor esperado = versão do `package.json` | Detecta servidor antigo rodando depois de um build |

Nas notificações do Kuma dá para ligar avisos no Telegram, Discord, e-mail e outros.

## Lousa no tablet ou no celular com Tailscale

[Tailscale](https://tailscale.com) cria uma rede privada entre os seus aparelhos. O servidor continua ouvindo só em `127.0.0.1`; o Tailscale repassa a página com HTTPS, só para os aparelhos da sua conta.

1. Instale o Tailscale no PC e no tablet/celular e entre com a mesma conta.
2. No PC, publique a lousa na sua rede:
   ```bash
   tailscale serve --bg 5175
   tailscale serve status   # mostra o endereço, ex.: https://meu-pc.tail1234.ts.net
   ```
3. Abra esse endereço no tablet.
4. Para responder flashcards pelo tablet, libere a origem no `.env`:
   ```
   LOUSA_ORIGINS=https://meu-pc.tail1234.ts.net
   ```

Segurança: pelo Tailscale só passa a **página**. O endpoint `/mcp` recusa qualquer pedido que venha por proxy (403), então as ferramentas continuam só para os clientes deste computador. Para parar: `tailscale serve reset`. Não use `tailscale funnel`, que abre para a internet inteira. Quem estiver na sua tailnet consegue ver e mudar a lousa pela página: use só numa tailnet sua, sem compartilhar a máquina com outras pessoas.
