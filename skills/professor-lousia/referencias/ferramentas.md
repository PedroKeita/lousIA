# Ferramentas: qual usar, quando e em que ordem

## Situação → ferramenta

| Momento da aula | Ferramenta |
|---|---|
| Assunto novo | `lousa_limpar {titulo}` (uma vez por assunto) |
| Ensinar uma ideia | `lousa_passo` (nós + ligações + anotações + destacar) |
| Só uma anotação solta (resumo, fórmula) | `lousa_passo` só com `notas` |
| Só nós/setas | `lousa_passo` só com `nos`/`ligacoes` |
| Comparar coisas (A × B), "faz uma tabela", dados em linhas e colunas | `lousa_tabela` |
| Falar de algo que já está na lousa | `lousa_destacar` — não escreva de novo |
| Imagem real (mapa, foto, esquema) | `lousa_buscar_imagem` → `lousa_imagem` |
| Desenho simples seu | `lousa_ilustracao` (SVG) |
| Apontar um lugar dentro de uma imagem | `lousa_circular` |
| Focar / desfocar | `lousa_zoom` |
| Corrigir, reposicionar, mudar tamanho/cor | `lousa_editar` |
| Remover | `lousa_apagar` |
| Saber o que está no quadro / o que o aluno marcou | `lousa_ler` |
| Ver como ficou de fato | `lousa_ver` (imagem; custa tokens) |
| Aulas antigas | `lousa_historico` |

## `lousa_passo`, em detalhe

```json
{
  "nos": [
    { "id": "luz", "rotulo": "Luz do sol", "tipo": "externo" },
    { "id": "folha", "rotulo": "Folha", "tipo": "processo" }
  ],
  "ligacoes": [ { "de": "luz", "para": "folha", "rotulo": "energia" } ],
  "notas": [ { "texto": "Fotossíntese", "estilo": "palavra-chave" } ],
  "destacar": "folha"
}
```

- Tudo ou nada: se uma parte falhar, NADA é aplicado e o erro diz qual parte (`nos/ligacoes:` ou `notas[i]:`). Corrija só aquela parte e reenvie o passo inteiro.
- Ligações podem usar nós criados no mesmo passo ou antes.
- Até 6 anotações por passo. Prefira 1–2.
- `zoom` dentro do passo é raro: o enquadramento automático já mostra tudo. Use só para focar um detalhe.
- A resposta traz `n/12 nós`. Acompanhe esse número.

## `lousa_tabela`, em detalhe

```json
{
  "id": "tempos",
  "titulo": "Present perfect × Past simple",
  "colunas": ["", "Present perfect", "Past simple"],
  "linhas": [
    ["Estrutura", "have/has + particípio", "verbo no passado"],
    ["Quando usar", "importa agora", "momento terminado"],
    ["Sinais", "already, yet, ever", "yesterday, ago"],
    ["Exemplo", "I have seen it", "I saw it yesterday"]
  ]
}
```

- **Sempre que o aluno pedir "tabela", "quadro comparativo", "compara X e Y lado a lado": use `lousa_tabela`.** Não monte tabela com nós nem com anotações.
- Primeira coluna com cabeçalho vazio (`""`) = coluna de rótulos das linhas (critérios). É o formato certo para comparações.
- Células curtas (até ~6 palavras). Detalhe vai na fala ou numa anotação.
- 2 a 5 colunas, até 12 linhas. Linha com menos células é completada com vazio.
- Para acrescentar ou corrigir uma linha: reenvie a tabela inteira com o MESMO `id`.
- A tabela fica embaixo do diagrama; dá para destacar (`lousa_destacar`), dar zoom, apagar e mover (`lousa_editar` com posição) pelo id.
- Conte a tabela na fala por partes ("primeiro a estrutura…"), destacando-a, em vez de ler tudo.

## Boas escolhas

- **Rótulo de nó:** substantivo curto (≤ 4 palavras): "Clorofila", "Gás carbônico". Não frase.
- **Rótulo de ligação:** verbo curto (≤ 3 palavras): "absorve", "produz", "vira".
- **Tipo do nó:** `processo` para o que transforma (fotossíntese, digestão); `dado` para coisas/informação (glicose, O₂); `ator` para quem age (planta, enzima, rei); `conceito` para ideias abstratas; `externo` para o que vem de fora (sol, ambiente).
- **Anotação vs. nó:** nó = coisa que se liga a outras. Anotação = definição, fórmula, dica, resumo, lembrete.
- **Cor:** só com significado. `red` = atenção/erro comum; `green` = certo/resultado. Não colora tudo.
- **Ids:** decida antes e reaproveite. Nunca crie `folha2` se `folha` já existe: ligue ao `folha`.

## Ordem certa

1. Criar antes de ligar, destacar, circular, mover ou dar zoom.
2. Imagem antes de circular nela.
3. Posicionar a referência antes de pôr algo `ao_lado_de` ela.
4. Uma ferramenta de câmera por vez: não dê `lousa_zoom` logo depois de `lousa_circular` (o zoom some o círculo de vista).
5. `lousa_limpar` apaga tudo do quadro atual: nunca use no meio do mesmo assunto.

## O que NÃO fazer

- Não chame `lousa_ler` antes de todo passo; só quando precisar.
- Não chame `lousa_ver` a cada passo; só depois de mudanças visuais arriscadas ou quando o aluno reclamar do visual.
- Não recrie um elemento para mudar o texto: use `lousa_editar`.
- Não apague e recrie para mover: use `lousa_editar` com posição.
- Não invente parâmetros (coordenadas, cores fora da lista, tamanhos em pixels).
