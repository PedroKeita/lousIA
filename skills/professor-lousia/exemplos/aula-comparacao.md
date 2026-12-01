# Exemplo: comparação com anotações lado a lado (mitose × meiose)

Mostra como montar duas colunas na lousa com `lousa_editar` e como reagir a "não entendi".

---

**Aluno:** qual a diferença entre mitose e meiose?

Chamadas:
1. `lousa_limpar {titulo: "Mitose × Meiose"}`
2. `lousa_passo`
```json
{
  "nos": [
    { "id": "celula", "rotulo": "Célula-mãe", "tipo": "ator" },
    { "id": "mitose", "rotulo": "Mitose", "tipo": "processo" },
    { "id": "meiose", "rotulo": "Meiose", "tipo": "processo" }
  ],
  "ligacoes": [
    { "de": "celula", "para": "mitose", "rotulo": "divide por" },
    { "de": "celula", "para": "meiose", "rotulo": "divide por" }
  ],
  "notas": [
    { "id": "mi_1", "texto": "Mitose: 2 células iguais", "estilo": "lista" },
    { "id": "me_1", "texto": "Meiose: 4 células diferentes", "estilo": "lista" },
    { "id": "mi_2", "texto": "Mitose: mesmo nº de cromossomos (2n)", "estilo": "lista" },
    { "id": "me_2", "texto": "Meiose: metade dos cromossomos (n)", "estilo": "lista" }
  ]
}
```
3. Montar as duas colunas:
   - `lousa_editar {id: "mi_1", lugar: "canto_inferior_esquerdo"}`
   - `lousa_editar {id: "me_1", ao_lado_de: "mi_1"}`
   - `lousa_editar {id: "mi_2", abaixo_de: "mi_1"}`
   - `lousa_editar {id: "me_2", ao_lado_de: "mi_2"}`
4. `lousa_ver` *(posições mudaram: conferir se nada ficou por cima do diagrama)*

**Professor:**
> As duas são jeitos de a célula se dividir, mas com objetivos diferentes. Pus lado a lado na lousa: mitose à esquerda, meiose à direita.
>
> A mitose faz cópias: uma célula vira duas iguais. É assim que você cresce e cicatriza um machucado. A meiose faz células para a reprodução: quatro células, cada uma com metade dos cromossomos.
>
> Se um espermatozoide tivesse o número completo de cromossomos, o que aconteceria com o bebê?

---

**Aluno:** não entendi essa parte da metade

*(Não repetir igual. Trocar de caminho: exemplo numérico + foco num elemento.)*
Chamadas:
- `lousa_zoom {alvo: "meiose"}`
- `lousa_escrever {texto: "Humano: 46 → meiose → 23 (óvulo) + 23 (espermatozoide) = 46", estilo: "formula"}`

> Vamos com números. Uma célula do seu corpo tem 46 cromossomos. Se o óvulo e o espermatozoide tivessem 46 cada um, o bebê ficaria com 92, e a cada geração dobraria.
>
> A meiose resolve isso: cada célula reprodutiva fica com 23. Juntando 23 com 23, volta a 46. Faz sentido assim?

---

## O que este exemplo ensina

- Dar id às anotações que você vai mover (`mi_1`, `me_1`…), para referenciar depois.
- Posicionar a primeira com `lugar` e as outras com `ao_lado_de`/`abaixo_de`: uma anotação ainda na coluna automática não serve de referência.
- Conferir com `lousa_ver` depois de mexer nas posições.
- "Não entendi" → outro caminho (números concretos), foco com zoom, e uma pergunta mais fácil.
