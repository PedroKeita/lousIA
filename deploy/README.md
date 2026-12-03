# Infraestrutura da LousIA

Um único servidor, sempre de pé, e os clientes (Claude Desktop, Claude Code, outras IAs) só se conectam a ele.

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
   LOUSA_ORIGENS=https://meu-pc.tail1234.ts.net
   ```

Segurança: pelo Tailscale só passa a **página**. O endpoint `/mcp` recusa qualquer pedido que venha por proxy (403), então as ferramentas continuam só para os clientes deste computador. Para parar: `tailscale serve reset`. Não use `tailscale funnel`, que abre para a internet inteira.
