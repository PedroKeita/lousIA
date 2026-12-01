# LousIA: v0

Servidor **MCP** que dá ao Claude (Desktop ou Code) uma lousa. Você conversa com o Claude e ele chama as ferramentas da LousIA; uma página local (tldraw) mostra o diagrama sendo desenhado em tempo real.
A visão completa está em [tutor-lousa-ia.md](tutor-lousa-ia.md). Esta versão não usa a API da Anthropic, porque roda na sua assinatura do Claude.

## Rodar

```bash
npm install
npm run build        # gera web/dist (página) + dist/server.js (servidor MCP)
```

Depois de adicionar ao Claude (abaixo), peça: **"me explica como funciona uma API REST desenhando na lousa"** e abra **http://localhost:5175**. O Claude também informa o link na resposta das ferramentas.

### Claude Code

```bash
claude mcp add lousia -- node "C:/Users/<você>/Documents/projetos/lousAI/dist/server.js"
```

### Claude Desktop

Abra `claude_desktop_config.json` (Configurações → Desenvolvedor → Editar configuração) e acrescente:

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["C:/Users/<você>/Documents/projetos/lousAI/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

Reinicie o Claude Desktop depois de salvar.

### Desenvolvimento

```bash
npm run dev     # servidor (5175, recarrega sozinho) + página com hot reload em http://localhost:5173
npm run demo    # em outro terminal: faz o papel do Claude e dá uma aula de API REST
npm test        # Vitest: estado, layout, curvas das setas e ferramentas via cliente MCP real
npm run typecheck
```

Se a porta 5175 já estiver ocupada por outra LousIA (Desktop e Code abertos ao mesmo tempo, ou `dev` + `demo`), a segunda instância vira **relay**: ela publica a lousa dela na primeira. Fica uma página só, mostrando a aula mais recente.

## Ferramentas

| Ferramenta | Entrada | O que faz |
|---|---|---|
| `lousa_limpar` | `titulo` | Apaga tudo e começa uma aula |
| `lousa_diagrama` | `nos: {id, rotulo, tipo}[]`, `ligacoes: {de, para, rotulo?}[]` | **Acrescenta** ao diagrama e recalcula o layout (máx. 12 nós) |
| `lousa_escrever` | `texto`, `estilo: "palavra-chave" \| "lista" \| "formula"` | Escreve na coluna de anotações |
| `lousa_imagem` | `id`, `origem` (URL https ou arquivo local), `legenda`, `tamanho?: "pequena" \| "media" \| "grande"` | Coloca uma imagem com legenda **como um nó** do diagrama |
| `lousa_ilustracao` | `id`, `svg` (até 20 KB), `legenda`, `tamanho?` | Coloca uma ilustração SVG desenhada pelo Claude, tratada igual a uma imagem |

### Imagens

- **Como nó:** uma imagem vira um nó do diagrama. Ela conta no limite de 12, entra no layout sem sobrepor nada (tamanho fixo pelo `tamanho`, mantendo a proporção) e pode ser ligada a outros nós com `lousa_diagrama`, usando o `id` dela.
- **Quem baixa:** o **servidor** baixa e valida a imagem e a guarda em `.lousa-cache/imagens/<sha256>.<ext>`. A página só carrega `http://localhost:5175/imagens/...`, então não há problema de CORS e a imagem continua lá depois de recarregar.
- **Validação:**
  - Só aceita `http(s)` público. Recusa localhost e IPs privados, inclusive domínios que resolvem para eles, e revalida cada redirecionamento.
  - O tipo é decidido pelo conteúdo do arquivo: png, jpg, webp, gif ou svg.
  - Limites: 5 MB e 10 s de download.
- **SVG:** é sanitizado, sem `script`, `foreignObject`, eventos `on*` ou `href` externo. Além disso, o servidor entrega SVG com uma CSP que bloqueia tudo.
- **Arquivos locais** só funcionam dentro das pastas de `LOUSA_PASTAS_IMAGENS` (separadas por `;`). Sem essa variável, arquivo local é recusado:

```json
"lousia": {
  "command": "C:\\Program Files\\nodejs\\node.exe",
  "args": ["C:\\Users\\<você>\\Documents\\projetos\\lousAI\\dist\\server.js"],
  "env": { "LOUSA_PASTAS_IMAGENS": "C:\\Users\\<você>\\Pictures;D:\\aulas\\imagens" }
}
```

- **Pasta do cache:** a variável opcional `LOUSA_CACHE_DIR` troca o local do cache. Por padrão ele fica em `.lousa-cache/imagens` na raiz do projeto, e é essa mesma pasta que o modo relay usa para servir imagens gravadas por outra instância.

O Claude **nunca passa coordenadas**. As descrições das ferramentas (o "manual do professor") pedem para ele desenhar aos poucos, acompanhando a explicação. Os erros voltam com `isError` e dizem o que corrigir.

## Onde fica cada coisa

| O quê | Arquivo |
|---|---|
| Ferramentas MCP + descrições ("manual do professor") | [server/src/mcp/tools.ts](server/src/mcp/tools.ts) |
| Estado da lousa (fonte da verdade, regras, limite de 12) | [server/src/board/state.ts](server/src/board/state.ts) |
| Store: aplica operações, recalcula layout, publica | [server/src/board/store.ts](server/src/board/store.ts) |
| Layout (ELK, direção automática) + curvas das setas | [server/src/layout/](server/src/layout/) |
| Imagens: download seguro, arquivo local, SVG, cache | [server/src/imagens/](server/src/imagens/) |
| HTTP + WebSocket (+ modo relay) | [server/src/http/server.ts](server/src/http/server.ts) |
| Contrato servidor ↔ página (mensagens WS, zod) | [shared/board.ts](shared/board.ts) |
| Página: conexão WS / renderizador tldraw | [web/src/ws/connection.ts](web/src/ws/connection.ts) · [web/src/board/renderer.ts](web/src/board/renderer.ts) |

**Por que ELK:** ele trata bem os rótulos das ligações e o espaçamento sem sobreposição, e tem manutenção ativa (o Dagre não tem).

**Logs:** vão sempre para o stderr, porque o stdout é o canal do MCP. Até um `console.log` acidental é redirecionado.

**WebSocket:** o servidor sempre manda a lousa inteira (`{type:"snapshot", version, board}`), já com as posições calculadas. Por isso, recarregar a página mantém a lousa.
