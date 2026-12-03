# Como contribuir com a LousIA

[English](../../.github/CONTRIBUTING.md) · **Português** · [Español](CONTRIBUTING.es.md) · [日本語](CONTRIBUTING.ja.md) · [简体中文](CONTRIBUTING.zh-CN.md) · [Русский](CONTRIBUTING.ru.md)

Obrigado pela ajuda. Relatos de bug, ideias, traduções e código são todos bem-vindos.

## Antes de começar

- **Bugs e ideias:** abra uma issue primeiro, para combinarmos o caminho antes de você escrever código.
- **Problemas de segurança:** não abra issue pública. Siga o [SECURITY.md](../../.github/SECURITY.md).
- **Correções pequenas** (erro de digitação, documentação, um bug óbvio): pode mandar o pull request direto.

## Preparar o ambiente

Você precisa do **Node.js 22 ou mais novo**.

```bash
npm install
npm run dev     # servidor na 5175 + página com hot reload em http://localhost:5173
npm run demo    # em outro terminal: uma aula roteirizada, para ver a lousa sem o Claude
```

## Verificações

Rode antes de abrir um pull request. O CI roda as mesmas:

```bash
npm run check   # typecheck + lint (oxlint) + formatação (Prettier) + testes (Vitest)
npm run knip    # arquivos, exports e dependências sem uso
npm run build   # página + servidor
```

`npm run format` corrige a formatação.

## Como o código está organizado

Veja a seção "Arquitetura" do [README](README.pt-BR.md). As regras que mais importam quando você muda o código:

- **Camadas:** `server/src/domain` é puro (sem disco, rede ou relógio), `application` só usa `domain`, e `infrastructure` nunca importa `interfaces`. O oxlint confere isso.
- **A página só desenha.** O servidor decide onde fica cada coisa; `web/src/canvas` transforma a lousa em elementos do Excalidraw com funções puras.
- **Contrato compartilhado:** toda mensagem entre servidor e página é um schema zod em [shared/board.ts](../../shared/board.ts). Mude o schema primeiro.
- **Testes:** comportamento novo vem com teste em `tests/`, espelhando o caminho do código. Prefira testar funções puras.
- **Orçamento de tokens:** as descrições das ferramentas vão para o Claude em toda mensagem. Um teste falha se elas passarem do orçamento; mantenha-as curtas.

## Idiomas

- Código, comentários, mensagens de commit e a documentação em inglês ficam em **inglês**.
- Os textos que o Claude lê (descrições das ferramentas, instruções do servidor, a skill de professor) e os rótulos da página ficam em **português do Brasil**. É de propósito: eles moldam o jeito de o Claude dar aula.
- Traduções do README e deste guia são bem-vindas. Mantenha os links de idioma no topo de todas as versões iguais.

## Commits e pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `perf:`, `ci:`.
- Uma mudança por pull request. Explique o que mudou e como você testou; mande um print quando a lousa ficar diferente.
- Não commite segredos, arquivos `.env` nem arquivos de `.lousa-cache/` ou `assets/`.

## Licença

Ao contribuir, você concorda que sua contribuição fica sob a [licença MIT](../../LICENSE).
