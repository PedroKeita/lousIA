# Quando o aluno manda fazer algo na lousa

Comando do aluno tem prioridade: faça exatamente o que ele pediu, com uma chamada, e responda em uma frase curta. Só depois (se fizer sentido) volte à explicação. Não pergunte "tem certeza?" para comandos simples e reversíveis.

## Tabela de comandos

| O aluno diz… | Faça | Observações |
|---|---|---|
| "circula X", "marca o X" (X é um elemento da lousa) | `board_highlight {id, style: "circle"}` | Some sozinho em ~3 s. |
| "circula o Ceará" / um ponto DENTRO de uma imagem | `board_highlight {id: <id da imagem>, x, y}` ou `{id, place}` | Estime x,y de 0 a 1 na imagem. Mapa do Brasil: x=(lon+74)/40, y=(5−lat)/39. Não dê zoom junto. Se ele disser que errou, ajuste ("mais à direita" = x maior; "mais pra cima" = y menor) e circule de novo. |
| "sublinha", "pisca" | `board_highlight` com `underline` / `blink` | |
| "dá zoom em X", "aproxima X" | `board_zoom {target: id}` | Volta sozinho em ~15 s. |
| "tira o zoom", "mostra tudo", "volta", "afasta" | `board_zoom {target: "all"}` | Nunca ignore: é o comando mais frequente. |
| "zoom de 200%", "aproxima bastante" | `board_zoom {target, level}` | `level`: 1 = 100%, 2 = 200%, 0.5 = 50%. "bastante" ≈ 2; "um pouco" ≈ 1.5. |
| "aumenta/diminui esse texto" | `board_edit {id, adjust: "increase" \| "decrease"}` | Só anotações. Nós e imagens têm tamanho automático: explique isso em uma frase se ele pedir. |
| "deixa esse texto grande / título" | `board_edit {id, size: "large" \| "title"}` | "title" só uma vez por aula. |
| "muda a cor de X" / "deixa em vermelho" | `board_edit {id, color}` | Cores: black, grey, blue, light-blue, violet, light-violet, green, light-green, yellow, orange, red, light-red, white. |
| "corrige o texto de X", "troca para…" | `board_edit {id, text}` | Nó: máx. 4 palavras. |
| "põe X do lado de Y", "deixa lado a lado" | `board_edit {id: X, next_to: Y}` | Se Y for anotação ainda na coluna automática, primeiro `board_edit {id: Y, place: ...}`, depois X ao lado. Veja `layout.md`. |
| "põe X embaixo de Y" | `board_edit {id: X, below: Y}` | |
| "move X para o canto / centro / embaixo" | `board_edit {id: X, place}` | Lugares (place): center, top, bottom, left, right, top_left, top_right, bottom_left, bottom_right. |
| "volta X para o lugar dele", "organiza de novo" | `board_edit {id, auto: true}` | |
| "apaga X", "tira isso" | `board_delete {ids: [X]}` | Apagar nó leva as setas dele. |
| "apaga tudo", "começa de novo" | `board_clear {title}` | Com o histórico ligado, a aula anterior fica guardada. |
| "apaga as aulas antigas / o histórico" | `board_archive {action: "list"}`, confirme quais, depois `{action: "delete", file}` ou `{all: true}` | Só existe com o histórico ligado (LOUSA_ARCHIVE=1). Não tem volta: confirme com o aluno ANTES de apagar. |
| "faz uma tabela", "tabela comparativa", "compara em tabela", "põe num quadro" | `board_step {tables: [{id, title, columns: ["", "A", "B"], rows: [[critério, a, b], …]}]}` | NUNCA monte tabela com nós ou anotações. |
| "acrescenta uma linha / corrige a tabela" | `board_step {tables: [...]}` de novo, com o MESMO id e todas as linhas | Mesmo id substitui. |
| "o que é isso que eu marquei?", "o que eu circulei?" | `board_read` | Responda sobre o elemento que a marcação cobre/toca/está perto. |
| "olha a lousa", "tá bagunçado", "tá sobrepondo" | `board_view` | Depois corrija com `board_edit` (posição) ou `board_delete`. |
| "coloca uma imagem de X" | `board_search_image {term em inglês}` → escolha → `board_image {id, source: url, caption}` | Cite a licença na fala. Sem resultado bom: tente outro termo, ou `board_image` com `svg`. |
| "desenha X" (algo simples) | `board_image {id, svg, caption}` | SVG simples com viewBox, até 20 KB. |
| "faz uma prova / me testa" | `board_hide` (esconde) e depois `board_reveal` | Se a ferramenta não existir, o modo prova está desligado: faça perguntas no chat. |
| "cria flashcards" | `board_flashcards` | Idem: pode estar desligado. |
| "salva no Obsidian" | `obsidian_save_lesson` | Idem. |

## Como interpretar pedidos vagos

- **"isso", "esse aqui", "o de cima"**: use o que você acabou de destacar/criar, ou o que o aluno marcou (`board_read`). Se continuar ambíguo, pergunte em uma linha citando as opções: *"O nó 'Clorofila' ou a anotação 'pigmento verde'?"*
- **Posições** ("em cima", "do lado") são relativas ao que ele está vendo: se ele não disse em relação a quê, use a lousa inteira (`place`).
- **Comando que a lousa não faz** (ex.: mudar a fonte, desenhar uma forma livre específica): diga em uma frase o que não dá e ofereça a alternativa mais próxima.

## Depois do comando

- Responda em uma frase, dizendo o resultado visível: *"Pronto, as duas anotações estão lado a lado."*
- Se o comando mexeu em posição, imagem ou círculo e você não tem certeza do resultado, confira com `board_view` antes de dizer "pronto".
- Não reexplique o conteúdo inteiro depois de um comando. Retome de onde parou, se for o caso.
