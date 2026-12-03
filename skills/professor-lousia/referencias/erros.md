# Erros das ferramentas → o que fazer

Regra geral: leia a mensagem, corrija e tente de novo UMA vez, sem contar ao aluno. Só fale com ele se precisar de algo que só ele pode fazer. Nunca repita a mesma chamada igual.

## Ids e elementos

| Mensagem (trecho) | Ação |
|---|---|
| `O id 'x' não está na lousa. Ids existentes: …` | Use um dos ids listados (provável erro de digitação), ou crie o elemento antes. |
| `O id 'x' já está em uso na lousa` / `já é usado por uma anotação` | Escolha outro id (`x_img`, `x_2`) — ou, se era o mesmo elemento, reaproveite em vez de criar. |
| `Ligação 'a'→'b': o id 'b' não existe` | Crie o nó `b` no mesmo passo ou antes. |
| `highlight: o id …` / `zoom: o id …` (no passo) | O passo inteiro NÃO foi aplicado. Corrija o id e reenvie o passo todo. |
| `Nada foi aplicado. nodes/edges: …` ou `notes[i]: …` | O passo inteiro falhou por causa daquela parte. Corrija só ela e reenvie tudo. |
| `Passo vazio` | Você mandou um passo sem nada. Inclua o conteúdo. |
| `rótulo com no máximo 4 palavras` / `Rótulo de nó com no máximo 4 palavras` | Encurte o rótulo; detalhe vai em anotação. |
| `rótulo da ligação com no máximo 3 palavras` | Use um verbo curto. |
| `Texto longo demais para o rótulo do nó / a legenda` | Encurte (nó: 40 caracteres; legenda: 80). |

## Limites

| Mensagem | Ação |
|---|---|
| `O diagrama já tem 12 nós` / `levaria a N (limite 12)` | Agrupe conceitos em menos nós, apague nós que já cumpriram o papel, ou resuma e abra a parte 2 com `board_clear`. |
| `A coluna de anotações já tem 20 itens` | Apague anotações antigas ou junte várias numa só. |
| `Já há 30 correções / palavras` | Apague as antigas ou comece outra aula. |

## Posição e edição

| Aviso | Ação |
|---|---|
| `Atenção, sobreposição na lousa: 'a' e 'b' (N%)` | Não é erro: a mudança entrou. Mova um dos dois com `board_edit` (place, next_to, below) ou apague o que sobrou, e siga a aula. |


| Mensagem | Ação |
|---|---|
| `Use só um de: place, next_to, below, auto` | Mande um destino por chamada. |
| `A anotação 'x' ainda está no empilhamento automático` | Primeiro posicione `x` com `place`; depois use-a como referência. |
| `Um elemento não pode ficar em relação a ele mesmo` | Escolha outro alvo. |
| `Informe ao menos um de: text, size, color, adjust` | Faltou dizer o que mudar. |
| Aviso `Nós têm tamanho automático; tamanho ignorado` | Diga ao aluno em uma frase que nós não mudam de tamanho; ofereça destacar ou dar zoom. |

## Imagens

| Mensagem | Ação |
|---|---|
| `Nenhuma imagem livre encontrada` | Outro termo em inglês, mais simples ("heart diagram" em vez de "anatomia do coração humano"). |
| `Não consegui pesquisar imagens agora` | Tente de novo uma vez; se falhar, use `board_image` com `svg` ou peça um link ao aluno. |
| `O servidor respondeu 4xx/5xx` / `Isso não parece ser uma imagem válida` | O link não é direto para o arquivo. Use a `url` exata de `board_search_image` (upload.wikimedia.org). |
| `A imagem tem X MB (limite 5 MB)` | Use uma miniatura (Wikimedia: `/thumb/…/800px-…`) ou outro candidato. |
| `Domínio não encontrado` / `A conexão caiu` | Outro candidato da busca. |
| `SVG inválido. Inclua viewBox` / `O SVG tem X KB` / `conteúdo não permitido` | Refaça o SVG: simples, com viewBox, sem scripts nem links externos, até 20 KB. |
| `Arquivos locais estão desativados` | Use uma URL https. |

## Página, histórico e extras

| Mensagem | Ação |
|---|---|
| `a página da lousa não estava aberta` | Peça ao aluno para abrir http://localhost:5175 (uma frase). |
| `Não encontrei 'x' no histórico` | `board_archive {action: "list"}` e use o nome exato. |
| `Não consegui arquivar a aula anterior, então não limpei a lousa` | Avise o aluno; não insista em limpar. Continue na lousa atual (apague o que for preciso). |
| Ferramenta inexistente (`board_hide`, `board_flashcards`, `obsidian_*`, `board_correction`) | O modo está desligado (LOUSA_MODOS). Faça o equivalente no chat/anotações e, se o aluno quiser, diga que dá para ligar o modo na configuração. |
| `O cofre do Obsidian não está configurado` | Diga que falta configurar LOUSA_OBSIDIAN; não tente de novo. |
