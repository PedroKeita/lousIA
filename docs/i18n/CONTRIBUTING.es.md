# Cómo contribuir a LousIA

[English](../../.github/CONTRIBUTING.md) · [Português](CONTRIBUTING.pt-BR.md) · **Español** · [日本語](CONTRIBUTING.ja.md) · [简体中文](CONTRIBUTING.zh-CN.md) · [Русский](CONTRIBUTING.ru.md)

Gracias por ayudar. Los informes de errores, las ideas, las traducciones y el código son bienvenidos.

## Antes de empezar

- **Errores e ideas:** abre primero un issue, para acordar el enfoque antes de escribir código.
- **Problemas de seguridad:** no abras un issue público. Sigue [SECURITY.md](../../.github/SECURITY.md).
- **Arreglos pequeños** (erratas, documentación, un error obvio): puedes enviar el pull request directamente.

## Preparar el entorno

Necesitas **Node.js 22 o superior**.

```bash
npm install
npm run dev     # servidor en 5175 + página con hot reload en http://localhost:5173
npm run demo    # en otra terminal: una clase guionizada, para ver la pizarra sin Claude
```

## Comprobaciones

Ejecútalas antes de abrir un pull request. La CI ejecuta las mismas:

```bash
npm run check   # typecheck + lint (oxlint) + formato (Prettier) + tests (Vitest)
npm run knip    # archivos, exports y dependencias sin uso
npm run build   # página + servidor
```

`npm run format` corrige el formato.

## Cómo está organizado el código

Consulta la sección "Arquitectura" del [README](README.es.md). Las reglas más importantes al cambiar el código:

- **Capas:** `server/src/domain` es puro (sin disco, red ni reloj), `application` solo usa `domain`, e `infrastructure` nunca importa `interfaces`. oxlint lo comprueba.
- **La página solo dibuja.** El servidor decide dónde va cada cosa; `web/src/canvas` convierte la pizarra en elementos de Excalidraw con funciones puras.
- **Contrato compartido:** cada mensaje entre servidor y página es un schema zod en [shared/board.ts](../../shared/board.ts). Cambia primero el schema.
- **Tests:** el comportamiento nuevo llega con un test en `tests/`, que refleja la ruta del código. Prefiere probar funciones puras.
- **Presupuesto de tokens:** las descripciones de las herramientas se envían a Claude en cada mensaje. Un test falla si superan el presupuesto; mantenlas cortas.

## Idiomas

- El código, los comentarios, los mensajes de commit y la documentación en inglés están en **inglés**.
- Los textos que lee Claude (descripciones de las herramientas, instrucciones del servidor, la skill de profesor) y las etiquetas de la página están en **portugués de Brasil**. Es intencionado: definen cómo enseña Claude.
- Las traducciones del README y de esta guía son bienvenidas. Mantén sincronizados los enlaces de idioma al principio de cada versión.

## Commits y pull requests

- Usa [Conventional Commits](https://www.conventionalcommits.org/es/): `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `perf:`, `ci:`.
- Un cambio por pull request. Explica qué cambió y cómo lo probaste; añade una captura cuando la pizarra se vea distinta.
- No subas secretos, archivos `.env` ni archivos de `.lousa-cache/` o `assets/`.

## Licencia

Al contribuir aceptas que tu contribución se publique bajo la [licencia MIT](../../LICENSE).
