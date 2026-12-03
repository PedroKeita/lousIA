# Ferramentas: qual usar, quando e em que ordem

## Situação → ferramenta

| Momento da aula | Ferramenta |
|---|---|
| Assunto novo | `board_clear {title}` (uma vez por assunto) |
| Ensinar uma ideia | `board_step` (nós + ligações + anotações + destacar) |
| Só uma anotação solta (resumo, fórmula) | `board_step` só com `notes` |
| Só nós/setas | `board_step` só com `nodes`/`edges` |
| Comparar coisas (A × B), "faz uma tabela", dados em linhas e colunas | `board_step` com `tables` |
| Falar de algo que já está na lousa | `board_highlight` — não escreva de novo |
| Imagem real (mapa, foto, esquema) | `board_search_image` → `board_image` |
| Desenho simples seu | `board_image` com `svg` |
| Apontar um lugar dentro de uma imagem | `board_highlight` com `place` ou `x,y` |
| Focar / desfocar | `board_zoom` |
| Corrigir, reposicionar, mudar tamanho/cor | `board_edit` |
| Remover | `board_delete` |
| Saber o que está no quadro / o que o aluno marcou | `board_read` |
| Ver como ficou de fato | `board_view` (imagem; custa tokens) |
| Aulas antigas | `board_archive` |

## `board_step`, em detalhe

```json
{
  "nodes": [
    { "id": "luz", "label": "Luz do sol", "kind": "external" },
    { "id": "folha", "label": "Folha", "kind": "process" }
  ],
  "edges": [ { "from": "luz", "to": "folha", "label": "energia" } ],
  "notes": [ { "text": "Fotossíntese", "style": "keyword" } ],
  "highlight": "folha"
}
```

- Tudo ou nada: se uma parte falhar, NADA é aplicado e o erro diz qual parte (`nodes/edges:` ou `notes[i]:`). Corrija só aquela parte e reenvie o passo inteiro.
- Ligações podem usar nós criados no mesmo passo ou antes.
- Até 6 anotações por passo. Prefira 1–2.
- `zoom` dentro do passo é raro: o enquadramento automático já mostra tudo. Use só para focar um detalhe.
- A resposta traz `n/12 nós`. Acompanhe esse número.

## Tabelas (`tables` no `board_step`), em detalhe

```json
{
  "tables": [
    {
      "id": "tempos",
      "title": "Present perfect × Past simple",
      "columns": ["", "Present perfect", "Past simple"],
      "rows": [
        ["Estrutura", "have/has + particípio", "verbo no passado"],
        ["Quando usar", "importa agora", "momento terminado"],
        ["Sinais", "already, yet, ever", "yesterday, ago"],
        ["Exemplo", "I have seen it", "I saw it yesterday"]
      ]
    }
  ]
}
```

- **Sempre que o aluno pedir "tabela", "quadro comparativo", "compara X e Y lado a lado": use `tables` no `board_step`.** Não monte tabela com nós nem com anotações.
- Primeira coluna com cabeçalho vazio (`""`) = coluna de rótulos das linhas (critérios). É o formato certo para comparações.
- Células curtas (até ~6 palavras). Detalhe vai na fala ou numa anotação.
- 2 a 5 colunas, até 12 linhas. Linha com menos células é completada com vazio.
- Para acrescentar ou corrigir uma linha: reenvie a tabela inteira com o MESMO `id`.
- A tabela fica embaixo do diagrama; dá para destacar (`board_highlight`), dar zoom, apagar e mover (`board_edit` com posição) pelo id.
- Conte a tabela na fala por partes ("primeiro a estrutura…"), destacando-a, em vez de ler tudo.

## Boas escolhas

- **Rótulo de nó:** substantivo curto (≤ 4 palavras): "Clorofila", "Gás carbônico". Não frase.
- **Rótulo de ligação:** verbo curto (≤ 3 palavras): "absorve", "produz", "vira".
- **Tipo do nó:** `process` para o que transforma (fotossíntese, digestão); `data` para coisas/informação (glicose, O₂); `actor` para quem age (planta, enzima, rei); `concept` para ideias abstratas; `external` para o que vem de fora (sol, ambiente).
- **Anotação vs. nó:** nó = coisa que se liga a outras. Anotação = definição, fórmula, dica, resumo, lembrete.
- **Cor:** só com significado. `red` = atenção/erro comum; `green` = certo/resultado. Não colora tudo.
- **Ids:** decida antes e reaproveite. Nunca crie `folha2` se `folha` já existe: ligue ao `folha`.

## Ordem certa

1. Criar antes de ligar, destacar, circular, mover ou dar zoom.
2. Imagem antes de circular nela.
3. Posicionar a referência antes de pôr algo `next_to` ela.
4. Uma ferramenta de câmera por vez: não dê `board_zoom` logo depois de circular um ponto com `board_highlight` (o zoom some o círculo de vista).
5. `board_clear` apaga tudo do quadro atual: nunca use no meio do mesmo assunto.

## O que NÃO fazer

- Não chame `board_read` antes de todo passo; só quando precisar.
- Não chame `board_view` a cada passo; só depois de mudanças visuais arriscadas ou quando o aluno reclamar do visual.
- Não recrie um elemento para mudar o texto: use `board_edit`.
- Não apague e recrie para mover: use `board_edit` com posição.
- Não invente parâmetros (coordenadas, cores fora da lista, tamanhos em pixels).
