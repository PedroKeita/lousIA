# LousIA: Tutor com IA + Lousa Visual
 
> Um professor com IA que explica qualquer assunto e, enquanto explica, **desenha e escreve numa lousa em tempo real**, como um professor de verdade.
 
- **Nome:** LousIA (o domínio lousa.ai já está em uso; antes de anunciar, verificar lousaia.com ou um .dev no Namecheap ou no Registro.br)
- **Uso:** pessoal e portfólio (eu como primeiro usuário: estudar inglês, espanhol e outros assuntos)
- **Time:** eu (parte técnica) + amigo designer (experiência e identidade visual)
 
---
 
## 1. Por que fazer
 
- Eu aprendo melhor visualmente, e as IAs de voz atuais só falam, sem mostrar nada.
- Já existem protótipos experimentais, mas nenhum produto consolidado.
- É um projeto forte de portfólio, porque junta IA, MCP e tempo real.
 
## 2. Decisão principal: a LousIA é um servidor MCP
 
**Não uso a API da Anthropic.** A assinatura do Claude não pode ser usada dentro de um app próprio, e a API é cobrada à parte. Por isso, a LousIA vira uma **ferramenta (servidor MCP)** que o **Claude Desktop** ou o **Claude Code** chamam. Eles rodam na minha assinatura.
 
- Eu converso com o Claude normalmente, no app dele.
- O Claude decide o que explicar e chama as ferramentas da LousIA para desenhar e escrever.
- A lousa aparece numa página local do navegador e atualiza em tempo real.
 
**Vantagens:** sem custo de API, sem chave para guardar, arquitetura mais simples. O modelo, a conversa e a voz ficam por conta do app do Claude.
 
**Desvantagens:** fica um pouco mais lento (cada desenho é uma chamada de ferramenta), tenho menos controle da voz, e a sincronia entre fala e desenho é menos precisa.
 
**Plano B futuro:** se um dia virar produto para outras pessoas, trocar o cliente MCP por chamadas diretas à API (modelo leve, como o Haiku, com streaming). O resto da arquitetura continua igual.
 
## 3. Arquitetura
 
```
┌──────────────────────┐   MCP (stdio)   ┌──────────────────────────────┐
│ Claude Desktop       │ ──────────────► │ Servidor LousIA (Node + TS)  │
│ ou Claude Code       │ ◄────────────── │ - ferramentas MCP            │
│ (modelo, conversa,   │   resultados    │ - estado da lousa (fonte da  │
│  voz/ditado)         │                 │   verdade)                   │
└──────────────────────┘                 │ - layout automático (ELK)    │
                                         │ - servidor HTTP + WebSocket  │
                                         └──────────────┬───────────────┘
                                                        │ WebSocket
                                                        ▼
                                         ┌──────────────────────────────┐
                                         │ Página local da lousa        │
                                         │ React + Vite + tldraw        │
                                         │ - desenha o que chega        │
                                         │ - manda de volta o que EU    │
                                         │   marco na lousa             │
                                         └──────────────────────────────┘
                                                        ▲
                                         ┌──────────────┴───────────────┐
                                         │ Cofre do Obsidian (opcional) │
                                         │ notas .md como base e destino│
                                         └──────────────────────────────┘
```
 
1. **Servidor LousIA:** um processo Node que fala MCP com o Claude via stdio e, no mesmo processo, sobe um servidor HTTP e WebSocket local (ex.: `localhost:5175`).
2. **Estado da lousa no servidor:** o servidor guarda a lista de elementos (nós, ligações, textos) e calcula o layout. A página só renderiza. Assim, se eu recarregar a página, a lousa volta igual.
3. **Página da lousa:** React + tldraw, conectada por WebSocket. Abro em tela cheia (F11) ou como PWA.
4. **Claude:** é o "professor". Ele recebe nas instruções das ferramentas como dar aula na lousa.
 
## 4. Ferramentas MCP (primeira versão)
 
O modelo **nunca escolhe coordenadas**. As ferramentas recebem só significado; o servidor calcula as posições.
 
| Ferramenta | O que faz |
|---|---|
| `lousa_limpar` | Limpa a lousa e define o título da aula |
| `lousa_diagrama` | Recebe nós (id, rótulo, tipo) e ligações (de, para, rótulo) e desenha com layout automático. Pode ser chamada várias vezes para **acrescentar** partes |
| `lousa_escrever` | Escreve palavras-chave, listas ou fórmulas na área de anotações |
| `lousa_destacar` | Destaca um nó ou texto existente pelo id |
| `lousa_apagar` | Apaga elementos pelo id (usado no modo prova) |
| `lousa_ler` | Devolve o estado atual da lousa **e o que eu marquei ou desenhei** (para o "o que é isso?") |
 
As **descrições das ferramentas** são o "manual do professor": dizem para o Claude ir desenhando aos poucos, em partes pequenas, acompanhando a explicação, em vez de mandar um diagrama gigante de uma vez.
 
## 5. Regras da lousa
 
1. **Layout automático:** ELK (elkjs) ou Dagre calcula as posições. Nada de coordenadas vindas do modelo.
2. **Áreas fixas:** título no topo, diagrama no centro, anotações e palavras-chave numa coluna lateral.
3. **Limite de ~12 nós por diagrama.** Se passar disso, a ferramenta devolve um erro pedindo para resumir ou dividir.
4. **Validação:** cada chamada é validada com schema (Zod). Erros voltam para o Claude com mensagem clara, para ele corrigir sozinho.
5. **Camadas separadas:** ferramentas MCP, estado da lousa, layout e renderização em módulos separados.
 
## 6. Voz
 
- A voz fica com o app do Claude: modo de voz do Claude Desktop, ou ditado (`/voice`) no Claude Code.
- ⚠️ **Verificar primeiro:** se o modo de voz do Claude Desktop consegue chamar ferramentas MCP locais. Se não conseguir, uso texto ou ditado e o Claude responde por escrito enquanto desenha.
- A sincronia fala × desenho é aproximada: o Claude desenha um pedaço, explica, e desenha o próximo.
 
## 7. Features diferenciadas
 
- **Escrita na lousa:** palavras-chave, fórmulas e listas aparecendo aos poucos, com animação de escrita à mão.
- **"O que é isso?":** eu circulo ou desenho algo na lousa, pergunto, e o Claude usa `lousa_ler` para ver o que marquei e explica em cima disso.
- **Flashcards automáticos:** no fim da aula, gerados com repetição espaçada (tipo Anki).
- **Modo prova:** o Claude apaga partes do diagrama e eu tenho que completar.
- **Modo idiomas:** enquanto converso em inglês ou espanhol, as frases que errei aparecem corrigidas na lousa.
- **Integração com o Obsidian:**
  - **Entrada:** o Claude lê as notas do meu cofre (arquivos `.md`) e explica com base no que eu já estudei.
  - **Saída:** no fim da aula, salva um resumo, os flashcards e um export da lousa como nota nova no cofre.
 
## 8. Limitações e soluções
 
| Limitação | Solução |
|---|---|
| **Lousa bagunçada:** sobreposição, desenho fora da tela | Layout automático + áreas fixas + limite de nós por diagrama + templates de diagrama |
| **Erros de conteúdo:** a IA explica algo errado com confiança | Basear em fontes (notas do Obsidian, PDF, documentação) e pedir citação; comando "confere isso" para revisar a explicação |
| **Sincronia fala × desenho** | Desenhar em partes pequenas, uma ferramenta por ideia |
| **Lentidão:** cada desenho é uma chamada de ferramenta | Ferramentas que aceitam vários elementos de uma vez; animação no front para disfarçar a espera |
| **Voz depende do app do Claude** | Verificar suporte; texto ou ditado como alternativa |
 
## 9. Versão 2: professor 3D
 
- Avatar 3D ao lado da lousa, falando e apontando para ela.
- **Stack:** avatar no formato **VRM** ou **Ready Player Me**, rodando em **Three.js**, com lip sync (ex.: biblioteca **TalkingHead**).
- ⚠️ Com a voz no app do Claude, o lip sync fica difícil, porque o áudio não passa pela LousIA. Provavelmente só faz sentido com o Plano B (API + TTS próprio).
 
## 10. Roadmap
 
- **v0:** servidor MCP + página tldraw + `lousa_limpar`, `lousa_diagrama` e `lousa_escrever` funcionando com o Claude Desktop e o Claude Code.
- **v1:** `lousa_destacar`, `lousa_apagar`, `lousa_ler` (o que eu marquei), escrita animada, áreas fixas bem desenhadas.
- **v1.5:** Obsidian (ler notas e salvar aula), flashcards, modo prova, modo idiomas.
- **v2:** PWA/Tauri, professor 3D (provavelmente com o Plano B).
 
## 11. Divisão de papéis
 
- **Eu:** servidor MCP, estado e layout da lousa, WebSocket, integração com Obsidian.
- **Amigo designer:** experiência e identidade visual. O grande desafio é como uma IA "desenha e escreve" de um jeito bonito e fácil de acompanhar: o ritmo em que as coisas aparecem, a escrita à mão e a organização visual da explicação.
 
## 12. Referências
 
- [whiteboard-tutor](https://github.com/harjothkhara/whiteboard-tutor): tutor por voz que desenha num quadro tldraw. Open source, pequeno e novo.
- **Kit inicial de agente do tldraw:** permite ao modelo ler e desenhar no quadro.
- **ChalkTalk:** usa o Excalidraw como quadro.
- **ECC** ([ecc.tools](https://ecc.tools)): o comando `/orch-build-mvp` pode construir o MVP a partir deste arquivo.
 