# LousIA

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
| `lousa_passo` | `nos?`, `ligacoes?`, `notas?`, `destacar?`, `zoom?` | **Recomendada:** um passo inteiro da aula (uma ideia) numa chamada só, aplicado de uma vez; se uma parte for inválida, nada é aplicado |
| `lousa_limpar` | `titulo` | Arquiva a aula atual no histórico e começa outra |
| `lousa_diagrama` (modo `avulsas`) | `nos: {id, rotulo, tipo}[]`, `ligacoes: {de, para, rotulo?}[]` | **Acrescenta** ao diagrama e recalcula o layout (máx. 12 nós). No modo básico, use `lousa_passo` |
| `lousa_escrever` (modo `avulsas`) | `id?`, `texto`, `estilo: "palavra-chave" \| "lista" \| "formula"`, `tamanho?`, `cor?` | Escreve na coluna de anotações. No modo básico, use `lousa_passo` com `notas` |
| `lousa_tabela` | `id`, `titulo?`, `colunas: string[]` (2–5; 1ª vazia = coluna de rótulos), `linhas: string[][]` (até 12) | Tabela de verdade (grade com cabeçalho), embaixo do diagrama. Mesmo `id` substitui (para acrescentar linhas) |
| `lousa_imagem` | `id`, `origem` (URL ou arquivo local), `legenda`, `tamanho?: "pequena" \| "media" \| "grande"` | Coloca uma imagem com legenda **como um nó** do diagrama |
| `lousa_ilustracao` | `id`, `svg` (até 20 KB), `legenda`, `tamanho?` | Coloca uma ilustração SVG desenhada pelo Claude, tratada igual a uma imagem |
| `lousa_apagar` | `ids: string[]` | Apaga elementos (um nó leva as ligações dele); ids inexistentes viram aviso |
| `lousa_editar` | `id`, `texto?`, `tamanho?`, `cor?` | Altera anotação, rótulo/cor de nó ou legenda de imagem, sem apagar nada |
| `lousa_destacar` | `id`, `estilo?: "circular" \| "sublinhar" \| "piscar"` | Destaque temporário (~3 s) na página; não muda o estado |
| `lousa_zoom` | `alvo: id \| "tudo"` | Aproxima a câmera de um elemento, ou volta à lousa inteira |
| `lousa_ler` | `detalhe?: "resumo" \| "completo"` | Resumo da lousa: título, elementos com ids, ligações, anotações, correções, vocabulário e as **marcações do usuário** (a mais recente primeiro, com o que cada uma cobre, toca ou está perto) |
| `lousa_correcao` | `errado`, `certo`, `explicacao?`, `idioma: "en" \| "es"`, `id?` | Modo idiomas: escreve na coluna **Correções**, com o errado riscado em vermelho, o certo em verde e a explicação embaixo |
| `lousa_vocabulario` | `palavra`, `traducao`, `exemplo`, `idioma: "en" \| "es"`, `id?` | Modo idiomas: cartão de vocabulário na coluna de anotações |
| `lousa_prova` | `ids: string[]` | Modo prova: esconde elementos, com um "?" no lugar e sem mudar o layout |
| `lousa_revelar` | `ids: string[] \| "tudo"` | Revela o que foi escondido |
| `obsidian_buscar` | `consulta` | Busca nas suas notas do Obsidian (título e conteúdo) e devolve trechos com `[[Nome da nota]]` |
| `obsidian_salvar_aula` | `resumo?` | Salva a aula como nota nova em `LousIA/` no seu cofre, com um PNG da lousa |
| `lousa_flashcards` | `extras?: {frente, verso}[]` | Gera flashcards da aula (vocabulário, correções, conceitos + extras) no baralho com repetição espaçada |

### Obsidian

Configure o caminho do seu cofre na variável **`LOUSA_OBSIDIAN`**:

```json
"lousia": {
  "command": "C:\Program Files\nodejs\node.exe",
  "args": ["C:\Users\<você>\Documents\projetos\lousAI\dist\server.js"],
  "env": { "LOUSA_OBSIDIAN": "C:\Users\<você>\Documents\MeuCofre" }
}
```

- **`obsidian_buscar`:** procura nas suas notas `.md` por título (peso maior) e conteúdo. Devolve as 5 melhores, com trechos, para o Claude explicar a partir do que você já estudou e citar `[[Nome da nota]]`. Ignora `.obsidian/` e `.trash/`, e lê no máximo 5.000 notas de até 1 MB cada.
- **`obsidian_salvar_aula`:** cria `LousIA/AAAA-MM-DD - <título>.md` com frontmatter, resumo, conceitos, relações, anotações, correções, vocabulário e flashcards (no formato `frente::verso` do plugin *Spaced Repetition*). Também salva um **PNG da lousa** em `LousIA/anexos/`, que a página gera com o tldraw. Se a página não estiver aberta, a nota é salva sem a imagem.
- **Segurança:** só lê e escreve **dentro do cofre**. Links que apontam para fora são ignorados, uma pasta `LousIA` que aponte para fora é recusada, e nenhuma nota existente é sobrescrita (o nome ganha `(2)`, `(3)`…).

### Modo prova

- `lousa_prova(ids)` esconde nós, imagens, anotações, correções ou vocabulário e deixa um **"?"** no lugar, **sem mudar o layout** (o espaço do conteúdo real continua reservado). Numa correção, só o "certo" some: o errado fica à vista como pergunta.
- `lousa_revelar(ids | "tudo")` mostra de novo.
- O "manual" pede ao Claude: depois de explicar, esconder 2–3 partes, pedir para você completar, conferir e revelar.

### Flashcards

- O baralho fica em `.lousa-cache/flashcards.json`. Cada card guarda o agendamento SM-2: intervalo, facilidade, repetições e próxima revisão. Um card com a mesma frente nunca é duplicado.
- **Revisar:** o botão **"Revisar (N)"** na página abre os cards que vencem hoje. Você revela a resposta e marca *Errei* (o card volta amanhã), *Difícil* ou *Fácil* (o intervalo cresce).
- **Anki:** `http://localhost:5175/api/flashcards.csv` baixa todos os cards no formato `frente;verso`. No Anki, use *Arquivo → Importar*, com separador ponto e vírgula e HTML ativado.
- **Segurança:** a API só aceita respostas vindas da própria página da LousIA (checagem de `Origin` e JSON obrigatório). Assim, outros sites abertos no navegador não conseguem mexer no baralho.

### Modo idiomas

Para praticar inglês ou espanhol conversando com o Claude. O "manual" pede a ele que converse no idioma praticado e que:
- chame `lousa_correcao` a cada frase sua com erro;
- transforme cada palavra nova em `lousa_vocabulario`.

As correções e o vocabulário de cada aula ficam salvos em `lousa.json` e no histórico, e servem de base para os flashcards.

- **Ids:** todo elemento (nó, imagem, ilustração, anotação) tem um id único na lousa inteira. Toda resposta lista os ids criados (`Ids criados: …`). Em `lousa_escrever`, o id é opcional e, se faltar, vira `nota_1`, `nota_2`…
- **Cores:** paleta fechada com os nomes do tldraw: `black`, `grey`, `light-violet`, `violet`, `blue`, `light-blue`, `yellow`, `orange`, `green`, `light-green`, `light-red`, `red` e `white`. Hex não é aceito.

### Economia de tokens

As ferramentas viajam em **toda** mensagem para o Claude, então o tamanho delas pesa no consumo:

- **Manual nas instruções do servidor:** o "manual do professor" vai uma vez só, nas instruções do servidor MCP ([server/src/mcp/manual.ts](server/src/mcp/manual.ts)). As descrições das ferramentas têm uma ou duas frases.
- **`LOUSA_MODOS`:** escolhe quais grupos de ferramentas ficam ligados. O padrão é `basico` (aula, imagens, edição, destaque, zoom e leitura). Os outros são `idiomas`, `prova`, `flashcards`, `obsidian` e `avulsas` (`lousa_diagrama` e `lousa_escrever`, que repetem partes do `lousa_passo`), ou `tudo`. Exemplo: `"env": { "LOUSA_MODOS": "basico,idiomas" }`.
- **`lousa_passo`:** aplica uma ideia inteira numa chamada só. O manual pede 2 a 4 passos por resposta.
- **Respostas curtas:** só os ids criados. O endereço da lousa aparece só no `lousa_limpar`, e o `lousa_ler` é resumido por padrão.

| Modos | Ferramentas | Tokens por mensagem (aprox.) |
|---|---|---|
| antes desta otimização | 17 | ~5.900 |
| `basico` (padrão) | 11 | ~2.400 |
| `tudo` | 18 | ~3.500 |

Um teste falha se a lista de ferramentas passar do orçamento, para o custo não voltar a crescer sem ninguém perceber.

### Na página

- **Enquadramento:** a lousa se enquadra sozinha a cada mudança. Se você der zoom ou arrastar a lousa, o enquadramento automático pausa por 15 s.
- **Escrita à mão:** texto novo aparece letra por letra (~30 ms por letra, máx. 1,5 s). Ao recarregar, tudo aparece pronto. A animação fica desligada se o sistema pedir menos movimento (`prefers-reduced-motion`).
- **Marcações:** o que **você** desenha ou escreve no tldraw vai para o servidor como "marcações", com os ids dos elementos que cada uma cobre ou toca. Elas não entram no layout, ficam salvas e voltam ao recarregar. É assim que o Claude responde "o que é isso?" sobre o que você circulou (`lousa_ler`).

### Salvar a lousa

- O estado fica em `.lousa-cache/lousa.json`, gravado a cada mudança (com debounce e escrita atômica) e carregado quando o servidor inicia. Por isso reiniciar o Claude Desktop ou fazer um build novo não apaga a lousa.
- Se o arquivo estiver corrompido, a lousa começa vazia e o arquivo ruim é guardado como `lousa.json.bad`.
- `lousa_limpar` arquiva a aula anterior em `.lousa-cache/historico/<data>_<titulo>.json`.
- A variável opcional `LOUSA_DADOS_DIR` troca a pasta. No modo relay, só a instância principal grava: ela adota o estado publicado pela outra.

### Imagens

- **Como nó:** uma imagem vira um nó do diagrama. Ela conta no limite de 12, entra no layout sem sobrepor nada (tamanho fixo pelo `tamanho`, mantendo a proporção) e pode ser ligada a outros nós com `lousa_passo`, usando o `id` dela.
- **Quem baixa:** o **servidor** baixa e valida a imagem e a guarda em `.lousa-cache/imagens/<sha256>.<ext>`. A página só carrega `http://localhost:5175/imagens/...`, então não há problema de CORS e a imagem continua lá depois de recarregar.
- **Validação:**
  - Só aceita `http(s)` público. Recusa localhost e IPs privados, inclusive domínios que resolvem para eles, e revalida cada redirecionamento.
  - O tipo é decidido pelo conteúdo do arquivo: png, jpg, webp, gif ou svg.
  - Limites: 5 MB e 10 s de download, com até 3 redirecionamentos e um `User-Agent` que identifica a LousIA.
  - Se uma miniatura da Wikimedia (`/thumb/…/NNNpx-…`) responder 400, o download tenta de novo nas larguras padrão mais próximas (250, 330, 500, 960, 1280).
- **Direitos autorais e pessoas:** a LousIA aceita qualquer imagem pública. Como a lousa é local e o uso é pessoal e educacional, o "manual" deixa o Claude usar imagens com direitos autorais e retratos públicos de figuras públicas ou históricas (com o nome na legenda), mas não fotos de pessoas comuns. A decisão final sobre cada imagem continua sendo do Claude.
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

O Claude **nunca passa coordenadas**. O "manual do professor" (as descrições das ferramentas, em [server/src/mcp/manual.ts](server/src/mcp/manual.ts)) pede para ele:
- atualizar a lousa a cada pergunta, junto com a resposta;
- desenhar aos poucos;
- usar `"titulo"` uma vez por aula;
- destacar o que está explicando;
- apagar ou editar o que não serve mais, em vez de limpar tudo.

Os erros voltam com `isError` e dizem o que corrigir.

## Skill de professor (Claude Desktop)

A pasta [skills/professor-lousia/](skills/professor-lousia/) ensina o Claude a dar aula na lousa: o ciclo da aula, o tom de professor, como obedecer aos comandos do aluno ("tira o zoom", "circula o Ceará", "põe lado a lado"), roteiros por tipo de assunto e o que fazer com cada erro das ferramentas. Ela só entra no contexto quando o assunto é estudo, então não pesa nas outras conversas.

Para instalar:

1. `npm run skill` gera `dist/professor-lousia.zip`.
2. No Claude Desktop: Configurações → Capacidades → Skills → enviar o zip.
3. Mudou algo na pasta? Rode `npm run skill` de novo e reenvie.

O teste `server/src/mcp/skill.test.ts` falha se a skill citar uma ferramenta que não existe mais.

## Onde fica cada coisa

| O quê | Arquivo |
|---|---|
| Ferramentas MCP (schemas e handlers) | [server/src/mcp/tools.ts](server/src/mcp/tools.ts) |
| "Manual do professor" (descrições lidas pelo Claude) | [server/src/mcp/manual.ts](server/src/mcp/manual.ts) |
| Estado da lousa (fonte da verdade, regras, limite de 12) | [server/src/board/state.ts](server/src/board/state.ts) |
| Store: aplica operações, recalcula layout, publica | [server/src/board/store.ts](server/src/board/store.ts) |
| Salvar/carregar/arquivar a lousa | [server/src/board/persistencia.ts](server/src/board/persistencia.ts) |
| Resumo para `lousa_ler` | [server/src/board/resumo.ts](server/src/board/resumo.ts) |
| Layout (ELK, direção automática) + curvas das setas | [server/src/layout/](server/src/layout/) |
| Imagens: download seguro, arquivo local, SVG, cache | [server/src/imagens/](server/src/imagens/) |
| HTTP + WebSocket (+ modo relay) | [server/src/http/server.ts](server/src/http/server.ts) |
| Contrato servidor ↔ página (mensagens WS, zod) | [shared/board.ts](shared/board.ts) |
| Página: conexão WS / renderizador tldraw | [web/src/ws/connection.ts](web/src/ws/connection.ts) · [web/src/board/renderer.ts](web/src/board/renderer.ts) |
| Página: câmera, destaque, marcações, escrita animada | [web/src/board/](web/src/board/) |

**Por que ELK:** ele trata bem os rótulos das ligações e o espaçamento sem sobreposição, e tem manutenção ativa (o Dagre não tem).

**Logs:** vão sempre para o stderr, porque o stdout é o canal do MCP. Até um `console.log` acidental é redirecionado.

**WebSocket:**
- O servidor sempre manda a lousa inteira (`{type:"snapshot", version, board}`), já com as posições calculadas. Por isso, recarregar a página mantém a lousa.
- Câmera e destaque vão como comandos que não ficam guardados no estado: `{type:"camera", alvo}` e `{type:"destaque", id, estilo}`.
- A página manda as suas marcações com `{type:"marcacoes", aulaId, itens}`.
