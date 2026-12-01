# Exemplo: aula com imagem, circular e zoom (regiões do Brasil)

Mostra a busca de imagem, apontar lugares dentro dela, obedecer comandos de câmera e conferir com `lousa_ver`.

---

**Aluno:** me ensina as regiões do Brasil

Chamadas:
1. `lousa_limpar {titulo: "Regiões do Brasil"}`
2. `lousa_buscar_imagem {termo: "Brazil regions map"}` → a resposta lista candidatos com `url` e licença.
3. `lousa_imagem {id: "mapa", origem: "<url do melhor candidato>", legenda: "Regiões do Brasil (Wikimedia, CC BY-SA)", tamanho: "grande"}`
4. `lousa_ver` *(primeira imagem da aula: conferir se o mapa é legível e mostra as regiões)*
5. `lousa_passo`
```json
{
  "notas": [
    { "texto": "5 regiões: Norte, Nordeste, Centro-Oeste, Sudeste, Sul", "estilo": "palavra-chave" }
  ]
}
```

**Professor:**
> O Brasil é dividido em cinco regiões, e o mapa na lousa mostra cada uma com uma cor. O IBGE agrupou os estados que são parecidos em clima, economia e história.
>
> Vou começar pela maior. Olha aqui em cima.

6. `lousa_circular {id: "mapa", lugar: "canto_superior_esquerdo", raio: 0.25}` *(o Norte ocupa o noroeste do mapa)*
> Essa é a região Norte, quase metade do país e coberta pela Amazônia. Em área ela é enorme, mas tem pouca gente.

---

**Aluno:** circula o Ceará

**Estimativa:** o Ceará fica perto de lat −5, lon −39,5 → x = (−39,5 + 74)/40 ≈ 0,86; y = (5 − (−5))/39 ≈ 0,26.
Chamada: `lousa_circular {id: "mapa", x: 0.86, y: 0.26, raio: 0.06}`
> Aqui, no Nordeste, lá no "bico" de cima do mapa. Fortaleza é a capital.

---

**Aluno:** ficou um pouco pra baixo

Chamada: `lousa_circular {id: "mapa", x: 0.86, y: 0.22, raio: 0.06}` *(mais para cima = y menor)*
> Agora sim, esse é o Ceará.

---

**Aluno:** dá um zoom no Nordeste

Chamada: `lousa_zoom {alvo: "mapa", nivel: 2}`
*(Não existe zoom em um ponto dentro da imagem: aproxime a imagem e fale da parte. O zoom volta sozinho em ~15 s.)*
> Aproximei o mapa. O Nordeste tem nove estados, a maior quantidade entre as regiões…

---

**Aluno:** tira o zoom

Chamada: `lousa_zoom {alvo: "tudo"}`
> Pronto, voltamos ao mapa inteiro. Agora me diz: o Distrito Federal fica em qual região?

---

## O que este exemplo ensina

- Buscar a imagem com termo em inglês e citar a licença na legenda.
- Conferir uma vez com `lousa_ver` depois da primeira imagem, não a cada passo.
- `lousa_circular` para pontos DENTRO da imagem; `lousa_destacar` para elementos inteiros.
- Ajuste pedido pelo aluno → mude só a coordenada que ele indicou e circule de novo, sem pedir desculpas longas.
- Nunca `lousa_zoom` logo depois de `lousa_circular` por iniciativa própria: só quando o aluno pede.
- "Tira o zoom" → `lousa_zoom {alvo: "tudo"}`, sempre.
