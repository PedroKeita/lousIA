# Organizar a lousa

## Como a lousa se organiza sozinha

- **Título** em cima.
- **Diagrama** (nós e setas) à esquerda, com layout automático: você não escolhe onde cada nó fica.
- **Coluna "Anotações"** à direita, empilhada na ordem em que você escreve.
- O enquadramento automático mostra tudo depois de cada mudança, exceto por ~15 s depois de um zoom ou de o aluno mexer na câmera.

Na maioria das aulas, isso basta: não mova nada sem motivo.

## Quando mover (`board_edit` com posição)

- O aluno pediu.
- Comparação: anotações de A e B lado a lado.
- `board_view` mostrou algo sobreposto ou longe do que explica.

Opções (use só UMA por chamada):
- `place`: num ponto da lousa inteira (centro, cima, baixo, esquerda, direita, cantos). O elemento fica centralizado nesse ponto.
- `next_to: id`: à direita do elemento, na mesma altura.
- `below: id`: embaixo do elemento, alinhado à esquerda.
- `auto: true`: volta para o layout automático (coluna ou diagrama).

Elementos movidos ficam onde você os colocou, mesmo quando o diagrama cresce. Se surgirem nós novos e houver sobreposição, confira com `board_view` e ajuste.

## Anotações lado a lado (receita)

Uma anotação que ainda está na coluna automática não serve de referência (a página decide onde ela fica). Então:
1. `board_edit {id: "a1", place: "bottom_left"}` — fixa a primeira.
2. `board_edit {id: "b1", next_to: "a1"}` — a segunda ao lado.
3. `board_edit {id: "a2", below: "a1"}` e `{id: "b2", next_to: "a2"}` — próxima linha.
Isso monta uma "tabela" de duas colunas.

## Tamanho do texto

- Anotação: `size` (small, medium, large, title) ou `adjust` (increase/decrease um degrau).
- "title" só uma vez por aula.
- Nós e imagens têm tamanho automático.

## Câmera

- `board_zoom {target: id}` aproxima; `{target: "all"}` mostra tudo; `level` dá zoom exato (1 = 100%).
- Depois de ~15 s o enquadramento automático volta.
- Não dê zoom logo depois de circular algo numa imagem.

## Avisos de sobreposição (automáticos)

Depois de `board_step`, `board_edit`, `board_table` ou `board_image`, a página mede a lousa e a resposta traz, quando há problema:

> Atenção, sobreposição na lousa: 'note_3' e 'tempos' (60%). Mova um deles…

O número é quanto do elemento menor ficou coberto. Corrija antes de seguir: mova o menor com `board_edit {id, below: <outro>}` ou `{id, place: ...}`, ou apague o que não serve mais. O `board_read` também lista as sobreposições atuais. Sem a página aberta, não há medição nem aviso.

## Conferir com `board_view`

Use depois de:
- colocar uma imagem (está legível? a legenda é boa?);
- circular dentro de uma imagem (o círculo caiu no lugar certo?);
- mover elementos (sobrepôs alguma coisa?);
- o aluno dizer que algo está estranho.

Não use a cada passo: cada captura custa tokens. Se a página da lousa não estiver aberta, a ferramenta avisa: peça ao aluno para abrir http://localhost:5175.

## Quando a lousa enche

- 12 nós no máximo (imagens contam) e 20 anotações.
- Perto do limite: apague o que já não serve (`board_delete`) ou faça um resumo e comece a parte 2 com `board_clear` ("Parte 2 — …"). Se o histórico estiver ligado (LOUSA_ARCHIVE=1), a parte 1 fica guardada.
