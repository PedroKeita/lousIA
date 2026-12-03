# Roadmap

Pontos para melhorar a LousIA, com o estado de cada um.

## Problemas que prejudicam o projeto

| # | Problema | Estado |
|---|---|---|
| 1 | **O Claude trabalha às cegas.** O servidor estima alturas e larguras, a página mede de verdade, e o Claude não recebia aviso de sobreposição. | Resolvido: a página mede cada elemento depois de desenhar e manda ao servidor; `board_step`, `board_edit`, `board_table` e `board_image` avisam em texto quais elementos se sobrepõem, e o `board_read` também. Falta: texto cortado e elementos fora da tela |
| 2 | **Cada reclamação virava uma ferramenta nova.** Eram quase 20, várias parecidas, o que atrapalha o Claude a escolher. | Resolvido: o modo básico tem 10 ferramentas (eram 13, e quase 20 no total). A tabela entrou no `board_step`, o círculo dentro de imagem no `board_highlight` e o SVG no `board_image`; `board_diagram` e `board_write` (que só repetiam o `board_step`) foram removidos. O custo fixo caiu de ~2.600 para ~2.000 tokens por mensagem |
| 3 | **A lousa não é realmente compartilhada.** O servidor manda tudo e a página só obedece, então o que o usuário faz à mão briga com o servidor. | Resolvido: apagar, mover e redimensionar à mão ficam. A página percebe o que o usuário mexeu (nós, imagens e legendas, anotações, tabelas), espera o gesto acabar e manda as novas posições; o servidor fixa a posição (e o tamanho, em imagens) no estado, então o próximo passo do Claude não desfaz. Correções e vocabulário continuam automáticos |
| 4 | **Infraestrutura frágil.** Ponte, servidor principal, relay, porta 5175, reiniciar o Desktop. | Resolvido em boa parte: o servidor roda como serviço (WinSW no Windows, systemd no Linux) e os clientes só conectam nele (Claude Desktop via mcp-remote, Claude Code via HTTP). Há /health, logs em arquivo com rotação (pino), PM2 para desenvolvimento, MCP Inspector, monitoramento com Uptime Kuma e acesso pelo tablet com Tailscale (MCP continua só local). Falta: remover o modo relay e a ponte antiga quando todos usarem o serviço, e avisar o cliente quando a lista de ferramentas mudar. Guia: [deploy/README.md](../deploy/README.md) |
| 5 | **Sem como medir se a aula ficou boa.** Os testes conferem código, não a qualidade do ensino. | Não resolvido |

## O que fazer, em ordem

1. ~~**Dar olhos baratos ao Claude.**~~ Feito (avisos de sobreposição). A página devolve ao servidor as caixas reais de cada elemento, e a resposta das ferramentas avisa em texto ("a nota_3 ficou por cima da tabela", "a tabela saiu da tela"). Custa poucos tokens, ao contrário de uma imagem. Recomendado começar por aqui, junto com o item 2.
2. **Uma única fonte de layout.** A página mede e posiciona; o servidor guarda só a intenção (o que existe e onde foi pedido). Acabam as estimativas divergentes.
3. ~~**Enxugar as ferramentas.**~~ Feito: 10 no modo básico (ver problema 2).
4. **Respeitar o que o usuário faz à mão.** Mover ou redimensionar na página vira posição fixa no servidor, como já acontece com apagar.
5. **Avaliação de verdade.** Um conjunto de 10 a 15 pedidos reais, rodados periodicamente, com a captura da lousa julgada por critérios ("tem tabela quando pediu?", "sobrepôs?", "respondeu como professor?"). Usar a API para isso custa dinheiro, então é uma decisão a tomar.
6. **Infra estável.** O servidor sobe junto com o Windows, como serviço sempre ligado, e o Desktop só conecta. Some a dança de reiniciar.

## Funcionalidades pedidas e ainda não feitas

- **PDF na lousa.** Colocar um PDF (por exemplo, um livro de geografia) e o Claude recortar páginas ou trechos, como um mapa, para a lousa. O Claude Desktop já lê PDFs anexados, e a lousa já aceita imagens. Falta uma ferramenta nova (algo como `board_pdf`) que abra o PDF no servidor, renderize uma página ou um recorte como imagem e coloque na lousa como nó. Circular, zoom e legenda já funcionam com essa imagem.
- **Formas do Excalidraw.** Retângulo, elipse, losango, linhas e setas (as formas da barra do Excalidraw). Proposta: uma ferramenta que coloca uma forma com tipo, rótulo opcional, cor e posição (os mesmos `place` e `next_to`), que pode ser ligada com setas como um nó.
- **Biblioteca de assets (ícones e formas).** Como a biblioteca do Excalidraw: um conjunto curado de ícones (pessoas, computador, nuvem, casa, sol, planta…) com licença permissiva (MIT ou CC0), guardado no projeto e usado sem internet, mais uma biblioteca pessoal para o que o usuário reutiliza (mapas, diagramas, recortes). Uma ferramenta de busca por nome (algo como `board_asset`) devolve nomes e ids, e o item entra na lousa como nó ou forma, com `place` e `next_to`. O Claude passa a usar um asset existente em vez de desenhar SVG do zero, o que economiza tokens. Sobreposição com o item de formas: a ferramenta de colocação é a mesma, então as formas vêm primeiro. Com o Excalidraw, as bibliotecas `.excalidrawlib` podem ser carregadas direto no painel "Biblioteca".

## Outras IAs (além do Claude)

A LousIA é um servidor MCP, que é um protocolo aberto: outros clientes que falam MCP (ChatGPT com MCP, Cursor, Continue, Zed etc.) podem usar as mesmas ferramentas. Caminhos, do mais barato ao mais trabalhoso:

1. **Só MCP:** o mesmo servidor, sem mudança. Começar por aqui.
2. **API própria:** um endpoint HTTP que aceita a conversa de qualquer modelo e chama as ferramentas. Controle total, mas exige chave e custo de cada provedor.
3. **Agente de ensino à parte:** um programa que usa o modelo escolhido (por exemplo, Gemini para imagens, modelo local para não pagar) e fala com a lousa pelas mesmas ferramentas.

Evitar: um manual separado para cada modelo. Melhor um manual só, curto, que cada modelo adapta.

## Agentes de apoio

**Durante a aula:**
- **Conferência da lousa** (prioridade): confere sobreposição, legibilidade e texto cortado, e avisa sem interromper. Ataca o problema 1 sem depender de o Claude lembrar de olhar.
- **Preparação da aula:** monta roteiro, imagens e tabelas antes da aula, a partir do que o usuário quer estudar.
- **Perguntas de prova:** gera perguntas a partir do que está na lousa.
- O que **não** fazer: um agente que responde o aluno em paralelo ao tutor. Dois agentes falando com a mesma pessoa tendem a se atrapalhar.

**No desenvolvimento:**
- Revisão automática de cada mudança (hoje feita manualmente com o Opus).
- Testes de regressão com pedidos reais (item 5 acima).
- Agente que mantém a documentação quando os nomes das ferramentas mudam.

## Débitos menores

- 53 avisos de estilo do lint (por exemplo, preferir `toSorted` a `sort`).
- O `tutor-lousa-ia.md` teve só os nomes das ferramentas atualizados; o resto do texto é da visão original.
- Mover ou redimensionar à mão ainda é desfeito (ver problema 3).
