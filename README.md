# LousIA

Servidor **MCP** que dá ao Claude (Desktop ou Code) uma lousa. Você conversa com o Claude e ele chama as ferramentas da LousIA; uma página local (Excalidraw) mostra o diagrama sendo desenhado em tempo real.
A visão completa está em [tutor-lousa-ia.md](tutor-lousa-ia.md). Esta versão não usa a API da Anthropic, porque roda na sua assinatura do Claude.

## Rodar

```bash
npm install
npm run build        # gera web/dist (página) + dist/server.js (servidor MCP)
```

Depois de adicionar ao Claude (abaixo), peça: **"me explica como funciona uma API REST desenhando na lousa"** e abra **http://localhost:5175**.

### Recomendado: servidor como serviço

Um servidor só, sempre de pé, e todos os chats conectam nele (sem briga pela porta, sem reiniciar o Desktop):

```bash
npm run service install   # Windows (WinSW, terminal de administrador) ou Linux (systemd do usuário)
npm run mcp:config        # mostra o que colar no Claude Desktop (via mcp-remote) e o comando do Claude Code
```

Confira em http://127.0.0.1:5175/health. Detalhes, PM2, MCP Inspector, Uptime Kuma e Tailscale: [deploy/README.md](deploy/README.md).

### Alternativa: o Claude inicia o servidor

#### Claude Code

```bash
claude mcp add lousia -- node "C:/Users/<você>/Documents/projetos/lousAI/dist/server.js"
```

#### Claude Desktop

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

### Configuração

Todas as variáveis são opcionais e estão explicadas em [.env.example](.env.example). Você pode defini-las no bloco `env` da configuração do Desktop, ou copiar `.env.example` para `.env` na raiz do projeto: o servidor lê o `.env` ao iniciar, e o que vier do Desktop tem prioridade.

| Variável | Para quê | Padrão |
|---|---|---|
| `LOUSA_PORT` | Porta da lousa | `5175` |
| `LOUSA_MODOS` | Grupos de ferramentas: `basic`, `languages`, `exam`, `flashcards`, `obsidian` ou `all` | `basic` |
| `LOUSA_ARCHIVE` | `1` guarda a aula anterior ao começar outra e liga `board_archive` | desligado |
| `LOUSA_OBSIDIAN` | Caminho do cofre do Obsidian | — |
| `LOUSA_PASTAS_IMAGENS` | Pastas liberadas para imagens locais (separadas por `;`) | nenhuma |
| `LOUSA_DADOS_DIR` / `LOUSA_CACHE_DIR` | Pastas de dados e do cache de imagens | `.lousa-cache` |
| `LOUSA_ORIGENS` | Origens https extras da página (ex.: endereço do `tailscale serve`) | nenhuma |

### Desenvolvimento

```bash
npm run dev          # servidor (5175, recarrega sozinho) + página com hot reload em http://localhost:5173
npm run demo         # em outro terminal: faz o papel do Claude e dá uma aula de API REST
npm test             # Vitest (tests/)
npm run check        # typecheck + lint + formatação + testes
npm run lint         # oxlint
npm run format       # Prettier
npm run knip         # código e dependências sem uso
```

Se a porta 5175 já estiver ocupada por outra LousIA (Desktop e Code abertos ao mesmo tempo, ou `dev` + `demo`), a segunda instância vira **relay**: ela publica a lousa dela na primeira. Fica uma página só, mostrando a aula mais recente.

## Ferramentas

| Ferramenta | Entrada | O que faz |
|---|---|---|
| `board_step` | `nodes?`, `edges?`, `notes?`, `tables?`, `highlight?`, `zoom?` | **A principal:** um passo inteiro da aula (uma ideia) numa chamada só, aplicado de uma vez; se uma parte for inválida, nada é aplicado. `tables`: `{id, title?, columns (2–5; 1ª vazia = rótulos), rows (até 12)}`, mesmo `id` substitui |
| `board_clear` | `title` | Começa outra aula (com `LOUSA_ARCHIVE=1`, a anterior vai para o histórico) |
| `board_image` | `id`, `source` (URL ou arquivo local) **ou** `svg` (até 20 KB), `caption`, `size?: "small" \| "medium" \| "large"` | Coloca uma imagem, ou um desenho SVG feito pelo Claude, com legenda **como um nó** do diagrama |
| `board_search_image` | `term` (em inglês) | Pesquisa imagens livres na Wikimedia Commons e devolve candidatos com url e licença |
| `board_delete` | `ids: string[]` | Apaga elementos (um nó leva as ligações dele); ids inexistentes viram aviso |
| `board_edit` | `id`, `text?`, `size?`, `adjust?: "increase" \| "decrease"`, `color?`, `place?` \| `next_to?` \| `below?` \| `auto?` | Altera texto, tamanho e cor, ou move o elemento (`auto` devolve ao layout automático) |
| `board_highlight` | `id`, `style?: "circle" \| "underline" \| "blink"`, ou `place?` / `x`, `y` (0 a 1) e `radius?` | Destaque temporário (~3 s) na página; com `place` ou `x,y`, circula à mão um ponto **dentro** do elemento (ex.: um estado num mapa). Não muda o estado |
| `board_zoom` | `target: id \| "all"`, `level?` (1 = 100%) | Aproxima a câmera de um elemento, ou volta à lousa inteira |
| `board_view` | — | Captura a lousa como imagem para o Claude conferir o layout |
| `board_read` | `detail?: "summary" \| "full"` | Resumo da lousa: elementos com ids, ligações, anotações, tabelas e as **marcações do usuário** (a mais recente primeiro, com o que cada uma cobre, toca ou está perto) |
| `board_correction` | `wrong`, `right`, `explanation?`, `language: "en" \| "es"`, `id?` | Modo `languages`: escreve na coluna **Correções** |
| `board_vocabulary` | `word`, `translation`, `example`, `language`, `id?` | Modo `languages`: cartão de vocabulário |
| `board_hide` / `board_reveal` | `ids` (ou `"all"` no reveal) | Modo `exam`: esconde elementos com "?" sem mudar o layout, e revela |
| `board_flashcards` | `extras?: {front, back}[]` | Modo `flashcards`: gera cards da aula no baralho com repetição espaçada |
| `board_archive` | `action: "list" \| "delete"`, `file?`, `all?` | Só com `LOUSA_ARCHIVE=1`: lista ou apaga de vez aulas arquivadas |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | Modo `obsidian`: busca nas suas notas e salva a aula como nota |

Valores aceitos:
- `kind` do nó: `actor`, `process`, `data`, `concept`, `external`.
- `style` da anotação: `keyword`, `list`, `formula`.
- `size` do texto: `small`, `medium`, `large`, `title`.
- `place`: `center`, `top`, `bottom`, `left`, `right`, `top_left`, `top_right`, `bottom_left`, `bottom_right`.
- Cores: uma paleta fechada de nomes (`black`, `grey`, `blue`, `red`, `green`…), sem hex.

As descrições que o Claude lê continuam em português: são elas que ensinam o Claude a dar aula. O Claude **nunca passa coordenadas**; o layout é automático. Os erros voltam com `isError` e dizem o que corrigir.

### Obsidian

Configure o caminho do cofre em **`LOUSA_OBSIDIAN`** e ligue o modo `obsidian`.

- **`obsidian_search`:** procura nas suas notas `.md` por título (peso maior) e conteúdo, e devolve as 5 melhores com trechos para o Claude citar `[[Nome da nota]]`. Ignora `.obsidian/` e `.trash/`.
- **`obsidian_save_lesson`:** cria `LousIA/AAAA-MM-DD - <título>.md` com resumo, conceitos, relações, anotações, correções, vocabulário e flashcards (formato `frente::verso` do plugin *Spaced Repetition*), mais um **PNG da lousa** em `LousIA/anexos/`.
- **Segurança:** só lê e escreve **dentro do cofre**; links para fora são ignorados e nenhuma nota é sobrescrita.

### Flashcards

- O baralho fica em `.lousa-cache/flashcards.json`, com o agendamento SM-2 de cada card.
- **Revisar:** o botão **"Revisar (N)"** na página abre os cards que vencem hoje.
- **Anki:** `http://localhost:5175/api/flashcards.csv` baixa todos os cards (`frente;verso`).
- **Segurança:** a API só aceita respostas vindas da própria página da LousIA (checagem de `Origin`).

### Economia de tokens

As definições das ferramentas viajam em **toda** mensagem para o Claude:
- O "manual do professor" vai uma vez só, nas instruções do servidor ([instructions.ts](server/src/interfaces/mcp/instructions.ts)).
- `LOUSA_MODOS` liga só os grupos que você usa.
- `board_step` aplica uma ideia inteira numa chamada.
- O histórico fica desligado por padrão, o que também tira `board_archive` da lista.
- Um teste falha se a lista de ferramentas passar do orçamento (2.600 tokens no modo básico).

### Na página

- **Enquadramento:** a lousa se enquadra sozinha a cada mudança; se você der zoom ou arrastar, ele pausa por 15 s.
- **Escrita à mão:** texto novo aparece letra por letra (máx. 1,5 s); desligada com `prefers-reduced-motion`.
- **Marcações:** o que **você** desenha vai para o servidor como "marcações", com os elementos que cada uma cobre ou toca. É assim que o Claude responde "o que é isso?" (`board_read`).
- **Apagar à mão:** apagar um elemento da aula na página também o tira do servidor.

### Salvar a lousa

- O estado fica em `.lousa-cache/lousa.json`, gravado a cada mudança (com debounce e escrita atômica) e carregado ao iniciar.
- Arquivo corrompido: a lousa começa vazia e o arquivo ruim é guardado como `lousa.json.bad`.
- Com `LOUSA_ARCHIVE=1`, `board_clear` guarda a aula anterior em `.lousa-cache/historico/`.
- Arquivos salvos por versões antigas (campos em português) são convertidos automaticamente ao abrir.

### Imagens

- **Como nó:** uma imagem vira um nó do diagrama, conta no limite de 12 e pode ser ligada pelo `id`.
- **Quem baixa:** o **servidor** baixa, valida e guarda em `.lousa-cache/imagens/<sha256>.<ext>`; a página carrega de `http://localhost:5175/images/...`.
- **Validação:** só `http(s)` público (recusa IPs privados, inclusive por DNS, e revalida redirecionamentos); tipo decidido pelo conteúdo; limite de 5 MB e 10 s.
- **SVG:** sanitizado (sem `script`, `foreignObject`, eventos `on*`, `<style>` ou links externos) e servido com uma CSP que bloqueia tudo.
- **Arquivos locais:** só dentro das pastas de `LOUSA_PASTAS_IMAGENS`.

## Skill de professor (Claude Desktop)

A pasta [skills/professor-lousia/](skills/professor-lousia/) ensina o Claude a dar aula na lousa: o ciclo da aula, o tom de professor, os comandos do aluno, roteiros por tipo de assunto e o que fazer com cada erro.

1. `npm run skill` gera `dist/professor-lousia.zip`.
2. No Claude Desktop: Configurações → Capacidades → Skills → enviar o zip.
3. Mudou algo na pasta? Rode `npm run skill` de novo e reenvie.

O teste [skill.test.ts](tests/server/interfaces/mcp/skill.test.ts) falha se a skill citar uma ferramenta que não existe.

## Arquitetura

```
server/src/
  domain/          regras puras da aula, sem disco nem rede (board/, layout/, flashcards/)
  application/     BoardStore: fila de operações, layout, publicação
  infrastructure/  disco (storage/), imagens, Obsidian, baralho, logs, .env
  interfaces/      mcp/ (ferramentas e instruções), http/ (página, API, WebSocket, relay), bridge/
  main.ts          ponto de entrada
web/src/
  app/             App.tsx
  board/           renderer (nós, setas, anotações, correções, tabelas)
  interaction/     câmera, destaque, círculo, exclusões, marcações
  sync/            conexão WebSocket
  review/          revisão de flashcards
shared/board.ts    contrato servidor ↔ página (zod)
tests/             espelha server/ e web/
```

**Regra de camadas** (verificada pelo oxlint): `domain` não importa nada de fora, `application` só usa `domain`, e `infrastructure` nunca usa `interfaces`.

**Ferramentas de qualidade:** Prettier (formatação), oxlint (lint), knip (código sem uso), Vitest. O ESLint com typescript-eslint ainda não suporta o TypeScript 7 usado aqui; por isso o lint é o oxlint, com regras compatíveis.

**WebSocket:**
- O servidor manda sempre a lousa inteira (`{type: "snapshot", version, board}`), já posicionada.
- Comandos que não ficam no estado: `camera`, `highlight`, `circle`, `export_png`.
- A página manda as marcações (`{type: "markups", lessonId, items}`) e as exclusões feitas à mão (`{type: "delete", lessonId, ids}`).

**Logs:** vão sempre para o stderr, porque o stdout é o canal do MCP.

## Atualizando de uma versão anterior

Esta versão renomeou as ferramentas (`lousa_*` → `board_*`) e os parâmetros para inglês.
1. Rode `npm run build`.
2. Feche e abra o Claude Desktop, e aprove as ferramentas de novo (os nomes mudaram).
3. Gere e reenvie a skill (`npm run skill`).

Suas aulas salvas continuam funcionando: os arquivos antigos são convertidos ao abrir. `LOUSA_MODOS` ainda aceita os nomes antigos (`basico`, `idiomas`…).
