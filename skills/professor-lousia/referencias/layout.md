# Organizar a lousa

## Como a lousa se organiza sozinha

- **Título** em cima.
- **Diagrama** (nós e setas) à esquerda, com layout automático: você não escolhe onde cada nó fica.
- **Coluna "Anotações"** à direita, empilhada na ordem em que você escreve.
- O enquadramento automático mostra tudo depois de cada mudança, exceto por ~15 s depois de um zoom ou de o aluno mexer na câmera.

Na maioria das aulas, isso basta: não mova nada sem motivo.

## Quando mover (`lousa_editar` com posição)

- O aluno pediu.
- Comparação: anotações de A e B lado a lado.
- `lousa_ver` mostrou algo sobreposto ou longe do que explica.

Opções (use só UMA por chamada):
- `lugar`: num ponto da lousa inteira (centro, cima, baixo, esquerda, direita, cantos). O elemento fica centralizado nesse ponto.
- `ao_lado_de: id`: à direita do elemento, na mesma altura.
- `abaixo_de: id`: embaixo do elemento, alinhado à esquerda.
- `automatico: true`: volta para o layout automático (coluna ou diagrama).

Elementos movidos ficam onde você os colocou, mesmo quando o diagrama cresce. Se surgirem nós novos e houver sobreposição, confira com `lousa_ver` e ajuste.

## Anotações lado a lado (receita)

Uma anotação que ainda está na coluna automática não serve de referência (a página decide onde ela fica). Então:
1. `lousa_editar {id: "a1", lugar: "canto_inferior_esquerdo"}` — fixa a primeira.
2. `lousa_editar {id: "b1", ao_lado_de: "a1"}` — a segunda ao lado.
3. `lousa_editar {id: "a2", abaixo_de: "a1"}` e `{id: "b2", ao_lado_de: "a2"}` — próxima linha.
Isso monta uma "tabela" de duas colunas.

## Tamanho do texto

- Anotação: `tamanho` (pequeno, medio, grande, titulo) ou `ajuste` (aumentar/diminuir um degrau).
- "titulo" só uma vez por aula.
- Nós e imagens têm tamanho automático.

## Câmera

- `lousa_zoom {alvo: id}` aproxima; `{alvo: "tudo"}` mostra tudo; `nivel` dá zoom exato (1 = 100%).
- Depois de ~15 s o enquadramento automático volta.
- Não dê zoom logo depois de circular algo numa imagem.

## Conferir com `lousa_ver`

Use depois de:
- colocar uma imagem (está legível? a legenda é boa?);
- circular dentro de uma imagem (o círculo caiu no lugar certo?);
- mover elementos (sobrepôs alguma coisa?);
- o aluno dizer que algo está estranho.

Não use a cada passo: cada captura custa tokens. Se a página da lousa não estiver aberta, a ferramenta avisa: peça ao aluno para abrir http://localhost:5175.

## Quando a lousa enche

- 12 nós no máximo (imagens contam) e 20 anotações.
- Perto do limite: apague o que já não serve (`lousa_apagar`) ou faça um resumo e comece a parte 2 com `lousa_limpar` ("Parte 2 — …"). A parte 1 fica no histórico.
