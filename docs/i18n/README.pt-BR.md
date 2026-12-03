# LousIA

[English](../../README.md) · **Português** · [Español](README.es.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Русский](README.ru.md)

Servidor **MCP** que dá ao Claude (Desktop ou Code) uma lousa. Você conversa com o Claude, ele chama as ferramentas da LousIA e uma página local (feita com o [Excalidraw](https://github.com/excalidraw/excalidraw)) mostra o diagrama sendo desenhado em tempo real.

![A LousIA desenhando uma aula ao vivo](../demo.gif)

Roda na sua assinatura do Claude: não precisa de chave da API da Anthropic. A visão original do projeto está em [tutor-lousa-ia.md](../tutor-lousa-ia.md).

## Começo rápido

Requisitos: **Node.js 22 ou mais novo** e o Claude Desktop ou o Claude Code.

```bash
git clone <este repositório> lousia
cd lousia
npm install
npm run build        # gera web/dist (a página) e dist/server.js (o servidor MCP)
```

Adicione o servidor ao Claude (abaixo), peça **"me explica como funciona uma API REST desenhando na lousa"** e abra **http://localhost:5175**.

### Recomendado: servidor como serviço

Um servidor só, sempre de pé, e todos os chats conectam nele (sem briga pela porta, sem reiniciar o Desktop):

```bash
npm run service install   # Windows (WinSW, terminal de administrador), Linux (serviço systemd do usuário) ou macOS (launchd)
npm run mcp:config        # mostra o que colar no Claude Desktop (via mcp-remote) e o comando do Claude Code
```

Confira em http://127.0.0.1:5175/health. PM2, MCP Inspector, Uptime Kuma e Tailscale estão em [deploy/README.md](../../deploy/README.md).

### Alternativa: o Claude inicia o servidor

**Claude Code**

```bash
claude mcp add lousia -- node "/caminho/para/lousia/dist/server.js"
```

**Claude Desktop**: abra `claude_desktop_config.json` (Configurações → Desenvolvedor → Editar configuração) e acrescente:

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["/caminho/para/lousia/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

Reinicie o Claude Desktop depois de salvar.

## Configuração

Todas as variáveis são opcionais e estão explicadas em [.env.example](../../.env.example). Defina no bloco `env` da configuração do Desktop, ou copie `.env.example` para `.env` na raiz do projeto. O servidor lê o `.env` ao iniciar; o que vier do Desktop tem prioridade.

| Variável | Para quê | Padrão |
|---|---|---|
| `LOUSA_PORT` | Porta da lousa | `5175` |
| `LOUSA_MODOS` | Grupos de ferramentas: `basic`, `languages`, `exam`, `flashcards`, `obsidian` ou `all` | `basic` |
| `LOUSA_ARCHIVE` | `1` guarda a aula anterior ao começar outra e liga `board_archive` | desligado |
| `LOUSA_OBSIDIAN` | Caminho do cofre do Obsidian | — |
| `LOUSA_PASTAS_IMAGENS` | Pastas liberadas para imagens locais (separadas por `;`) | nenhuma |
| `LOUSA_DADOS_DIR` / `LOUSA_CACHE_DIR` | Pastas de dados e do cache de imagens | `.lousa-cache` |
| `LOUSA_ORIGENS` | Origens https extras da página (ex.: endereço do `tailscale serve`) | nenhuma |

## Ferramentas

| Ferramenta | Entrada | O que faz |
|---|---|---|
| `board_step` | `nodes?`, `edges?`, `notes?`, `tables?`, `highlight?`, `zoom?` | **A principal:** um passo inteiro da aula (uma ideia) numa chamada só, aplicado de uma vez. Se uma parte for inválida, nada é aplicado. `tables`: `{id, title?, columns (2–5; 1ª vazia = rótulos), rows (até 12)}`; o mesmo `id` substitui |
| `board_clear` | `title` | Começa outra aula (com `LOUSA_ARCHIVE=1`, a anterior vai para o histórico) |
| `board_image` | `id`, `source` (URL ou arquivo local) **ou** `svg` (até 20 KB), `caption`, `size?: "small" \| "medium" \| "large"` | Coloca uma imagem, ou um SVG feito pelo Claude, com legenda, **como um nó** do diagrama |
| `board_search_image` | `term` (em inglês) | Pesquisa imagens livres na Wikimedia Commons e devolve candidatos com url e licença |
| `board_delete` | `ids: string[]` | Apaga elementos (um nó leva as ligações dele); ids inexistentes viram aviso |
| `board_edit` | `id`, `text?`, `size?`, `adjust?: "increase" \| "decrease"`, `color?`, `place?` \| `next_to?` \| `below?` \| `auto?` | Altera texto, tamanho e cor, ou move o elemento (`auto` devolve ao layout automático) |
| `board_highlight` | `id`, `style?: "circle" \| "underline" \| "blink"`, ou `place?` / `x`, `y` (0 a 1) e `radius?` | Destaque temporário (~3 s). Com `place` ou `x,y`, circula um ponto **dentro** do elemento (ex.: um estado num mapa). Não muda o estado |
| `board_zoom` | `target: id \| "all"`, `level?` (1 = 100%) | Aproxima a câmera de um elemento, ou volta à lousa inteira |
| `board_view` | — | Captura a lousa como imagem para o Claude conferir o layout |
| `board_read` | `detail?: "summary" \| "full"` | Resumo da lousa: elementos com ids, ligações, anotações, tabelas e as **marcações do usuário** (a mais recente primeiro, com o que cada uma cobre, toca ou está perto) |
| `board_correction` | `wrong`, `right`, `explanation?`, `language: "en" \| "es"`, `id?` | Modo `languages`: escreve na coluna **Correções** |
| `board_vocabulary` | `word`, `translation`, `example`, `language`, `id?` | Modo `languages`: cartão de vocabulário |
| `board_hide` / `board_reveal` | `ids` (ou `"all"` no reveal) | Modo `exam`: esconde elementos com "?" sem mudar o layout, e revela |
| `board_flashcards` | `extras?: {front, back}[]` | Modo `flashcards`: gera cards da aula com repetição espaçada |
| `board_archive` | `action: "list" \| "delete"`, `file?`, `all?` | Só com `LOUSA_ARCHIVE=1`: lista ou apaga de vez aulas arquivadas |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | Modo `obsidian`: busca nas suas notas e salva a aula como nota |

Valores aceitos:
- `kind` do nó: `actor`, `process`, `data`, `concept`, `external`.
- `style` da anotação: `keyword`, `list`, `formula`.
- `size` do texto: `small`, `medium`, `large`, `title`.
- `place`: `center`, `top`, `bottom`, `left`, `right`, `top_left`, `top_right`, `bottom_left`, `bottom_right`.
- Cores: uma paleta fechada de nomes (`black`, `grey`, `blue`, `red`, `green`…), sem hex.

O Claude **nunca passa coordenadas**: o layout é automático (ELK). Os erros voltam com `isError` e dizem o que corrigir.

### Na página

- **Enquadramento:** a câmera enquadra a lousa a cada mudança. Se você der zoom ou arrastar, ela pausa por 15 s.
- **Marcações:** o que **você** desenha vai para o servidor como "marcações", com os elementos que cada uma cobre ou toca. É assim que o Claude responde "o que é isso?" (`board_read`).
- **Edição à mão:** apagar um elemento da aula na página também o tira do servidor; mover (ou redimensionar uma imagem) fica salvo.
- **Biblioteca:** o painel "Biblioteca" do Excalidraw (canto superior direito) aceita arquivos `.excalidrawlib`.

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

### Imagens

- **Como nó:** uma imagem vira um nó do diagrama, conta no limite de 12 e pode ser ligada pelo `id`.
- **Quem baixa:** o **servidor** baixa, valida e guarda em `.lousa-cache/imagens/<sha256>.<ext>`; a página carrega de `http://localhost:5175/images/...`.
- **Validação:** só `http(s)` público (recusa IPs privados, inclusive por DNS, e revalida redirecionamentos); tipo decidido pelo conteúdo; limite de 5 MB e 10 s.
- **SVG:** sanitizado (sem `script`, `foreignObject`, eventos `on*`, `<style>` ou links externos) e servido com uma CSP que bloqueia tudo.
- **Arquivos locais:** só dentro das pastas de `LOUSA_PASTAS_IMAGENS` (use o caminho completo).

### Salvar a lousa

- O estado fica em `.lousa-cache/lousa.json`, gravado a cada mudança (com debounce e escrita atômica) e carregado ao iniciar.
- Arquivo corrompido: a lousa começa vazia e o arquivo ruim é guardado como `lousa.json.bad`.
- Com `LOUSA_ARCHIVE=1`, `board_clear` guarda a aula anterior em `.lousa-cache/historico/`.
- Arquivos salvos por versões antigas (campos em português) são convertidos ao abrir.

### Economia de tokens

As definições das ferramentas viajam em **toda** mensagem para o Claude, então a LousIA as mantém pequenas:
- O "manual do professor" vai uma vez só, nas instruções do servidor ([instructions.ts](../../server/src/interfaces/mcp/instructions.ts)).
- `LOUSA_MODOS` liga só os grupos que você usa.
- `board_step` aplica uma ideia inteira numa chamada.
- O histórico fica desligado por padrão, o que também tira `board_archive` da lista.
- Um teste falha se a lista de ferramentas passar do orçamento (2.600 tokens no modo básico).

## Skill de professor (Claude Desktop)

A pasta [skills/professor-lousia/](../../skills/professor-lousia) ensina o Claude a dar aula na lousa: o ciclo da aula, o tom de professor, os comandos do aluno, roteiros por tipo de assunto e o que fazer com cada erro.

1. `npm run skill` gera `dist/professor-lousia.zip`.
2. No Claude Desktop: Configurações → Capacidades → Skills → enviar o zip.
3. Mudou algo na pasta? Rode `npm run skill` de novo e reenvie.

O teste [skill.test.ts](../../tests/server/interfaces/mcp/skill.test.ts) falha se a skill citar uma ferramenta que não existe.

## Desenvolvimento

```bash
npm run dev          # servidor (5175, recarrega sozinho) + página com hot reload em http://localhost:5173
npm run demo         # em outro terminal: faz o papel do Claude e dá uma aula de API REST
npm run record:demo  # grava a demo em docs/demo.gif (precisa do Chrome e do ffmpeg)
npm run export:anki  # exporta os flashcards para o Anki (.apkg; Python + pip install -r scripts/requirements.txt)
npm run stats        # o que você estudou: aulas por mês, erros repetidos, flashcards (Python)
npm test             # Vitest (tests/)
npm run check        # typecheck + lint + formatação + testes
npm run knip         # código e dependências sem uso
```

Se a porta 5175 já estiver ocupada por outra LousIA (Desktop e Code abertos ao mesmo tempo, ou `dev` + `demo`), a segunda instância vira **relay**: ela publica a lousa dela na primeira. Fica uma página só, mostrando a aula mais recente.

Leia o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md) antes de abrir um pull request.

## Arquitetura

```
server/src/
  domain/          regras puras da aula, sem disco nem rede (board/, layout/, flashcards/)
  application/     BoardStore: fila de operações, layout, publicação
  infrastructure/  disco (storage/), imagens, Obsidian, baralho, logs, .env
  interfaces/      mcp/ (ferramentas e instruções), http/ (página, API, WebSocket, relay), bridge/
  main.ts          ponto de entrada
web/src/
  app/             App.tsx (Excalidraw + ligações)
  canvas/          montadores puros da cena (nós, setas, anotações, correções, tabelas) e o aplicador da cena
  interaction/     câmera, destaques, mudanças do usuário (exclusões, movimentos, marcações), relatório de layout
  sync/            conexão WebSocket
  review/          revisão de flashcards
shared/board.ts    contrato servidor ↔ página (zod)
tests/             espelha server/ e web/
```

**Regra de camadas** (verificada pelo oxlint): `domain` não importa nada de fora, `application` só usa `domain`, e `infrastructure` nunca usa `interfaces`.

**WebSocket:**
- O servidor manda sempre a lousa inteira (`{type: "snapshot", version, board}`), já posicionada.
- Comandos que não ficam no estado: `camera`, `highlight`, `circle`, `export_png`.
- A página manda as marcações (`{type: "markups"}`), as exclusões (`{type: "delete"}`) e os movimentos (`{type: "move"}`) feitos à mão.

**Logs** vão sempre para o stderr, porque o stdout é o canal do MCP.

## Licença

[MIT](../../LICENSE) © PedroKeita. Componentes de terceiros mantêm as próprias licenças: veja [NOTICE.md](../NOTICE.md).
