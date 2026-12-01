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
1. `lousa_limpar {titulo: "Fotossíntese"}`
2. `lousa_passo`
```json
{
  "nos": [
    { "id": "luz", "rotulo": "Luz do sol", "tipo": "externo" },
    { "id": "agua", "rotulo": "Água", "tipo": "dado" },
    { "id": "co2", "rotulo": "Gás carbônico", "tipo": "dado" },
    { "id": "folha", "rotulo": "Folha", "tipo": "processo" }
  ],
  "ligacoes": [
    { "de": "luz", "para": "folha", "rotulo": "energia" },
    { "de": "agua", "para": "folha", "rotulo": "entra" },
    { "de": "co2", "para": "folha", "rotulo": "entra" }
  ],
  "notas": [ { "texto": "Fotossíntese = planta fabrica o próprio alimento", "estilo": "palavra-chave" } ],
  "destacar": "folha"
}
```
3. `lousa_passo`
```json
{
  "nos": [ { "id": "clorofila", "rotulo": "Clorofila", "tipo": "conceito" } ],
  "ligacoes": [ { "de": "clorofila", "para": "folha", "rotulo": "captura luz" } ],
  "notas": [ { "texto": "Clorofila: pigmento verde que absorve a luz", "estilo": "lista" } ],
  "destacar": "clorofila"
}
```
4. `lousa_passo`
```json
{
  "nos": [
    { "id": "glicose", "rotulo": "Glicose", "tipo": "dado" },
    { "id": "oxigenio", "rotulo": "Oxigênio", "tipo": "dado" }
  ],
  "ligacoes": [
    { "de": "folha", "para": "glicose", "rotulo": "produz" },
    { "de": "folha", "para": "oxigenio", "rotulo": "libera" }
  ],
  "notas": [ { "texto": "6CO₂ + 6H₂O + luz → C₆H₁₂O₆ + 6O₂", "estilo": "formula" } ],
  "destacar": "glicose"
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

**Professor:** chamada `lousa_destacar {id: "luz", estilo: "circular"}`
> Você está pensando na respiração, e ela existe mesmo, mas a pergunta é sobre a fotossíntese. Olha a seta que eu circulei: sem luz, falta a energia que faz a cozinha funcionar. Então a produção de glicose para, e a planta passa a gastar as reservas que tinha.
>
> Agora uma de prova: de onde vem o oxigênio que a planta libera, da água ou do gás carbônico?

---

**Aluno:** pode aumentar a fórmula? tá pequena

**Professor:** chamada `lousa_editar {id: "nota_3", ajuste: "aumentar"}`
*(O id veio da resposta do passo 3, "ids: …, nota_3". Se não souber o id, `lousa_ler` antes.)*
> Pronto, aumentei. E aí, da água ou do gás carbônico?

---

**Fechamento (depois de algumas trocas):**
chamada `lousa_passo {notas: [{texto: "Luz + água + CO₂ → glicose + O₂ (na clorofila)", estilo: "palavra-chave", tamanho: "grande", cor: "green"}]}`
> Resumindo o que está na lousa: a planta usa a luz, capturada pela clorofila, para transformar água e gás carbônico em glicose, e solta oxigênio. Quer que eu faça umas perguntas no estilo da prova?
