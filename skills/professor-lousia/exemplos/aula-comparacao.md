# Exemplo: tabela comparativa (present perfect × past simple)

Mostra como responder a "faz uma tabela comparativa": uma `lousa_tabela` de verdade, explicada por partes, e não nós ou anotações soltas.

## O erro a evitar

Pedido: "faz uma tabela comparando present perfect e past simple".
Errado: dois nós ("Past simple", "Present perfect") e anotações na coluna da direita do tipo "Estrutura: have/has + particípio x verbo no passado". Isso não é tabela: o aluno tem de cruzar as informações de cabeça.

## O jeito certo

Chamadas:
1. (assunto novo) `lousa_limpar {titulo: "Present perfect × Past simple"}`
2. `lousa_tabela`
```json
{
  "id": "tempos",
  "titulo": "Present perfect × Past simple",
  "colunas": ["", "Present perfect", "Past simple"],
  "linhas": [
    ["Estrutura", "have/has + particípio", "verbo no passado"],
    ["Quando usar", "ação que importa agora", "ação terminada, momento claro"],
    ["Palavras-sinal", "already, yet, ever, never, since", "yesterday, last week, ago, in 2019"],
    ["Exemplo", "I have seen that movie.", "I saw that movie yesterday."]
  ]
}
```
3. `lousa_passo {notas: [{texto: "Com tempo terminado (yesterday, ago…) → nunca present perfect", estilo: "palavra-chave", cor: "red"}], destacar: "tempos"}`

**Professor:**
> Montei a tabela: present perfect no meio, past simple à direita, e cada linha compara um ponto.
>
> A diferença principal está na linha "quando usar". O present perfect liga o passado ao agora: "I have seen that movie" quer dizer que eu já vi e isso importa agora (não preciso ver de novo). O past simple fecha a ação num momento: "I saw it yesterday", ontem, fim.
>
> Por isso a pista mais segura é a linha das palavras-sinal: se aparece um tempo terminado, como yesterday ou last week, é past simple. Deixei isso em vermelho.
>
> Teste rápido: "I ___ (finish) my homework already." Qual dos dois?

---

**Aluno:** have finished

**Professor:** chamada `lousa_tabela` (mesmo id, a linha "Exemplo" ganha o exemplo do aluno)
```json
{
  "id": "tempos",
  "titulo": "Present perfect × Past simple",
  "colunas": ["", "Present perfect", "Past simple"],
  "linhas": [
    ["Estrutura", "have/has + particípio", "verbo no passado"],
    ["Quando usar", "ação que importa agora", "ação terminada, momento claro"],
    ["Palavras-sinal", "already, yet, ever, never, since", "yesterday, last week, ago, in 2019"],
    ["Exemplo", "I have seen that movie.", "I saw that movie yesterday."],
    ["Seu exemplo", "I have finished my homework already.", ""]
  ]
}
```
> Isso! O "already" entregou: a tarefa está feita e isso vale agora. Pus a sua frase na tabela.
> E se fosse "I ___ (finish) my homework two hours ago"?

---

**Aluno:** não entendi a diferença de "importa agora"

*(Não repetir igual: outro caminho, com uma situação concreta e foco na linha da tabela.)*
Chamadas:
- `lousa_destacar {id: "tempos", estilo: "circular"}`
- `lousa_passo {notas: [{texto: "\"I have lost my keys\" → ainda estou sem as chaves", estilo: "lista"}, {texto: "\"I lost my keys yesterday\" → aconteceu ontem (talvez já achei)", estilo: "lista"}]}`

> Pensa assim: "I have lost my keys" é o que você diz parado na porta de casa, sem conseguir entrar. A perda tem consequência agora.
> Já "I lost my keys yesterday" é você contando uma história de ontem. Pode até já ter achado as chaves.
> Na primeira frase, o que importa para você agora?

## O que este exemplo ensina

- "Tabela" e "comparação" → `lousa_tabela`, com a 1ª coluna de critérios (`""` no cabeçalho).
- Células curtas; a explicação vai na fala, linha por linha.
- O exemplo do aluno vira uma linha nova: reenvie a tabela com o mesmo id.
- Armadilha numa anotação `red`, separada da tabela.
- "Não entendi" → situação concreta, contraste entre dois exemplos, pergunta mais fácil.
