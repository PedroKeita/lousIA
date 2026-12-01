import { MAX_NOS } from '../../../shared/board.ts'

/**
 * "Manual do professor": as descrições que o Claude lê para saber COMO dar aula na lousa.
 * Mudar o texto aqui muda o comportamento do professor; os schemas ficam em tools.ts.
 */

/** Regras gerais de aula, repetidas nas ferramentas mais usadas para o Claude não esquecer. */
const COMO_DAR_AULA = `Como dar aula na lousa:
- A cada pergunta do usuário, atualize a lousa JUNTO com a resposta (não responda só em texto).
- Desenhe aos poucos, acompanhando a explicação, em partes pequenas.
- Use tamanho "titulo" em lousa_escrever só UMA vez por aula.
- Destaque (lousa_destacar) o item que você está explicando quando ele já estiver na lousa.
- Apague (lousa_apagar) ou edite (lousa_editar) o que não serve mais, em vez de limpar tudo; só use lousa_limpar para um assunto novo.
- Se o usuário falar de algo que marcou na lousa ("o que é isso?"), chame lousa_ler.
- Obsidian: antes de explicar um assunto, veja o que o usuário já anotou (obsidian_buscar) e cite as notas; no fim, ofereça salvar a aula (obsidian_salvar_aula).
- Modo prova: depois de explicar, esconda 2–3 partes (lousa_prova), peça para o usuário completar e revele (lousa_revelar).
- Modo idiomas (praticar inglês/espanhol): erros dele viram lousa_correcao; palavras novas viram lousa_vocabulario.`

export const LIMPAR_DESC = `Apaga a lousa e começa uma aula nova com este título (a aula anterior é arquivada no histórico).
Chame no início de um ASSUNTO novo, antes de desenhar. Para continuar o mesmo assunto, não limpe: acrescente, edite ou apague partes.

${COMO_DAR_AULA}`

export const DIAGRAMA_DESC = `ACRESCENTA nós e ligações ao diagrama atual da lousa. O layout é calculado automaticamente: você NUNCA passa coordenadas, tamanhos ou cores.

Como um bom professor, desenhe AOS POUCOS:
1. Explique uma ideia em 1–2 frases.
2. Chame esta ferramenta só com os 1–3 nós (e as ligações) dessa ideia.
3. Continue a explicação e chame de novo para a próxima parte.
Não mande o diagrama inteiro de uma vez.

Regras:
- Máximo de ${MAX_NOS} nós no diagrama inteiro (imagens contam). Se o assunto for maior, agrupe conceitos, apague o que já não importa, ou divida em duas aulas.
- Ligações podem citar ids criados nesta chamada ou em chamadas anteriores (inclusive de imagens).
- Os ids são únicos na lousa inteira (nós, imagens e anotações). A resposta lista os ids criados.
- tipo: "ator" (pessoa/sistema que age), "processo" (algo que faz/transforma), "dado" (informação/armazenamento), "conceito" (ideia abstrata), "externo" (serviço de fora).

${COMO_DAR_AULA}`

export const ESCREVER_DESC = `Escreve um item na coluna de anotações à direita do diagrama, abaixo do que já existe. A resposta traz o id (use-o para editar, apagar ou destacar depois).
- "palavra-chave": um termo importante (1–4 palavras).
- "lista": um passo ou item curto (UM item por chamada).
- "formula": uma expressão, ex.: "E = m·c²" ou "status 2xx = sucesso".
tamanho: "pequeno", "medio" (padrão), "grande" ou "titulo" (só uma vez por aula). cor: use para dar sentido (red = atenção, green = certo), não para enfeitar.
Escreva junto com a explicação, não tudo no final.`

const IMAGEM_GUIA = `Use imagem quando ela ajuda a entender (mapa, foto de um objeto, esquema pronto, gráfico), JUNTO da explicação daquela ideia, nunca solta no final.
Uma imagem por ideia; não encha a lousa. A imagem vira um nó do diagrama: conta no limite de ${MAX_NOS} nós e pode ser ligada a outros nós com lousa_diagrama usando o id dela (ligacoes de/para o id).`

export const IMAGEM_DESC = `Coloca uma IMAGEM na lousa, com legenda, como um nó do diagrama (o layout é automático).
${IMAGEM_GUIA}
origem: URL pública do ARQUIVO de imagem (não da página HTML); ou caminho de arquivo local, se o usuário tiver liberado a pasta.
Pode usar qualquer imagem pública que ajude a explicar, inclusive com direitos autorais: a lousa é local, pessoal e para estudo. Para links que não quebram, a Wikimedia Commons (https://upload.wikimedia.org/...) é uma boa opção.
Fotos de figuras públicas ou históricas (cientistas, inventores, autores, artistas, políticos, atletas) são material didático normal numa aula sobre elas ou sobre o trabalho delas: use o retrato público da pessoa (ex.: o da Wikimedia Commons), com o nome na legenda. Não use fotos de pessoas comuns/privadas.
Formatos: png, jpg, webp, gif, svg. Limite 5 MB. Se der erro, leia a mensagem e tente outra imagem (ou use lousa_ilustracao).`

export const ILUSTRACAO_DESC = `Desenha uma ILUSTRAÇÃO simples feita por você em SVG, quando não houver uma imagem boa disponível. Vira um nó do diagrama, igual a lousa_imagem.
${IMAGEM_GUIA}
SVG: até 20 KB, com viewBox (ex.: viewBox="0 0 300 200"), só formas, caminhos e <text>. Sem scripts, eventos, imagens externas ou links (são removidos). Prefira traços simples e poucas cores.`

export const APAGAR_DESC = `Apaga elementos da lousa pelo id (nós, imagens, ilustrações ou anotações) e recalcula o layout.
Apagar um nó também apaga as ligações dele. Ids que não existem voltam como aviso, não como erro.
Prefira apagar o que não serve mais a chamar lousa_limpar: assim o resto da explicação continua na lousa.`

export const EDITAR_DESC = `Altera um elemento que já está na lousa, sem apagar nada: o texto de uma anotação, o rótulo de um nó, a legenda de uma imagem, o tamanho ou a cor de uma anotação, ou a cor de um nó.
Use para corrigir ou refinar o que já foi desenhado (ex.: o usuário entendeu errado e você reescreve a anotação) em vez de apagar e criar de novo.`

export const DESTACAR_DESC = `Destaca por ~3 s um elemento da lousa (circula, sublinha ou faz piscar) sem mudar nada no desenho.
Use sempre que for falar de algo que JÁ está na lousa: destaque o item que você está explicando naquele momento, para o usuário saber para onde olhar.`

export const LER_DESC = `Lê o que está na lousa agora: título, elementos com seus ids, ligações, anotações e as MARCAÇÕES que o usuário desenhou ou escreveu à mão, com os ids dos elementos que cada marcação cobre ou toca.
Use quando o usuário perguntar sobre algo que marcou ("o que é isso?", "explica essa parte que eu circulei") ou antes de editar/apagar, para saber os ids.`

const MODO_IDIOMAS = `MODO IDIOMAS (o usuário pratica inglês ou espanhol conversando com você):
- Responda e converse no idioma que ele está praticando.
- A cada frase DELE que tiver erro, chame lousa_correcao com a frase errada, a corrigida e uma explicação curta (em português, a regra em uma linha). Não corrija o que está certo.
- Cada palavra ou expressão nova útil vira lousa_vocabulario (palavra, tradução e um exemplo curto).
- Tudo isso fica salvo na aula e vira flashcards depois.`

export const CORRECAO_DESC = `Escreve uma CORREÇÃO na coluna "Correções" da lousa: o errado aparece riscado em vermelho, o certo em verde e a explicação embaixo.
${MODO_IDIOMAS}
idioma: "en" (inglês) ou "es" (espanhol). A resposta traz o id (para apagar/destacar).`

export const VOCABULARIO_DESC = `Escreve um CARTÃO DE VOCABULÁRIO na coluna de anotações: [EN/ES] palavra — tradução, e um exemplo de uso.
${MODO_IDIOMAS}
Use para palavras novas que apareceram na conversa, não para as que o usuário já domina.`

export const FLASHCARDS_DESC = `Gera FLASHCARDS da aula atual e guarda no baralho do usuário (repetição espaçada, tipo Anki):
- vocabulário (palavra → tradução + exemplo), correções (frase errada → certa + regra) e conceitos (nós do diagrama e suas ligações);
- em "extras", acrescente 3–6 perguntas boas sobre os conceitos principais, com respostas curtas.
Chame no fim de uma aula ou quando o usuário pedir. Cards repetidos não são duplicados.`

export const PROVA_DESC = `MODO PROVA: esconde partes da lousa (nós, imagens, anotações, correções ou vocabulário) deixando um "?" no lugar, sem mexer no layout.
Como usar: depois de explicar, esconda 2–3 partes importantes e peça para o usuário completar (falando ou escrevendo). Confira a resposta dele, explique o que faltou e revele com lousa_revelar.
Não esconda tudo de uma vez; não diga a resposta antes de ele tentar.`

export const REVELAR_DESC = `Revela partes escondidas pelo modo prova (pelos ids), ou "tudo". Use depois que o usuário tentar responder.`

export const OBSIDIAN_BUSCAR_DESC = `Busca nas notas do Obsidian do usuário (o que ele já estudou) por título e conteúdo, e devolve trechos com o nome de cada nota.
Use no começo de uma explicação para basear a aula no que ele já sabe, e CITE as notas como [[Nome da nota]] ao usar algo delas. Só lê dentro do cofre configurado.`

export const OBSIDIAN_SALVAR_DESC = `Salva a aula atual como uma nota nova no Obsidian do usuário (pasta "LousIA/"): título, data, seu resumo, conceitos, relações, anotações, correções, vocabulário, flashcards e uma imagem PNG da lousa.
Chame no fim da aula ou quando ele pedir. Passe em "resumo" um resumo curto em Markdown escrito por você. Nunca sobrescreve notas existentes.`

export const ZOOM_DESC = `Move a câmera da lousa para o usuário ver de perto um elemento (pelo id) enquanto você fala dele, ou "tudo" para voltar à visão geral.
Use quando o diagrama estiver grande e você for explicar um detalhe; depois de ~15 s a lousa volta a se enquadrar sozinha.`
