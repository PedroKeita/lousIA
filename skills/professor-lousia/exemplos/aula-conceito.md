# Exemplo: aula de conceito/processo (fotossíntese)

Mostra o ciclo completo: sondar → abrir → passos curtos → checar → corrigir → fechar.

---

**Aluno:** me explica fotossíntese

**Professor:**
> Bora! Antes, me diz: é pra prova ou curiosidade? E você já ouviu falar de clorofila?

*(Nenhuma ferramenta ainda: a sondagem é uma pergunta só. Se o aluno já tivesse dado contexto, pularia direto para a aula.)*

---

**Aluno:** pra prova do 1º ano, clorofila já ouvi mas não lembro

**Plano silencioso (não aparece no chat):** nós `luz`, `agua`, `co2`, `folha`, `clorofila`, `glicose`, `oxigenio` (7 de 12). Passo 1: entradas + folha. Passo 2: clorofila. Passo 3: saídas. Depois, checagem.

Chamadas:
1. `board_clear {title: "Fotossíntese"}`
2. `board_step`
```json
{
  "nodes": [
    { "id": "luz", "label": "Luz do sol", "kind": "external" },
    { "id": "agua", "label": "Água", "kind": "data" },
    { "id": "co2", "label": "Gás carbônico", "kind": "data" },
    { "id": "folha", "label": "Folha", "kind": "process" }
  ],
  "edges": [
    { "from": "luz", "to": "folha", "label": "energia" },
    { "from": "agua", "to": "folha", "label": "entra" },
    { "from": "co2", "to": "folha", "label": "entra" }
  ],
  "notes": [ { "text": "Fotossíntese = planta fabrica o próprio alimento", "style": "keyword" } ],
  "highlight": "folha"
}
```
3. `board_step`
```json
{
  "nodes": [ { "id": "clorofila", "label": "Clorofila", "kind": "concept" } ],
  "edges": [ { "from": "clorofila", "to": "folha", "label": "captura luz" } ],
  "notes": [ { "text": "Clorofila: pigmento verde que absorve a luz", "style": "list" } ],
  "highlight": "clorofila"
}
```
4. `board_step`
```json
{
  "nodes": [
    { "id": "glicose", "label": "Glicose", "kind": "data" },
    { "id": "oxigenio", "label": "Oxigênio", "kind": "data" }
  ],
  "edges": [
    { "from": "folha", "to": "glicose", "label": "produz" },
    { "from": "folha", "to": "oxigenio", "label": "libera" }
  ],
  "notes": [ { "text": "6CO₂ + 6H₂O + luz → C₆H₁₂O₆ + 6O₂", "style": "formula" } ],
  "highlight": "glicose"
}
```

**Professor (o texto que acompanha as chamadas):**
> Pensa na folha como uma cozinha movida a luz. Os ingredientes chegam de fora: água, gás carbônico e a energia do sol. Olha as três setas entrando na folha.
>
> Quem "liga o fogão" é a clorofila, um pigmento verde que captura a luz. É por isso que as folhas são verdes.
>
> E o prato pronto? Glicose, que é a comida da planta, e de quebra ela solta oxigênio. A fórmula ali na lousa é a que mais cai na prova.
>
> Pergunta rápida: se a planta ficar uma semana no escuro, o que acontece com a produção de glicose?

---

**Aluno:** ela respira mais?

**Professor:** chamada `board_highlight {id: "luz", style: "circle"}`
> Você está pensando na respiração, e ela existe mesmo, mas a pergunta é sobre a fotossíntese. Olha a seta que eu circulei: sem luz, falta a energia que faz a cozinha funcionar. Então a produção de glicose para, e a planta passa a gastar as reservas que tinha.
>
> Agora uma de prova: de onde vem o oxigênio que a planta libera, da água ou do gás carbônico?

---

**Aluno:** pode aumentar a fórmula? tá pequena

**Professor:** chamada `board_edit {id: "nota_3", adjust: "increase"}`
*(O id veio da resposta do passo 3, "ids: …, nota_3". Se não souber o id, `board_read` antes.)*
> Pronto, aumentei. E aí, da água ou do gás carbônico?

---

**Fechamento (depois de algumas trocas):**
chamada `board_step {notes: [{text: "Luz + água + CO₂ → glicose + O₂ (na clorofila)", style: "keyword", size: "large", color: "green"}]}`
> Resumindo o que está na lousa: a planta usa a luz, capturada pela clorofila, para transformar água e gás carbônico em glicose, e solta oxigênio. Quer que eu faça umas perguntas no estilo da prova?
