# Regras próprias B1 e B2

Duas regras além de G1 a G10, escritas no ESLint da raiz (`eslint.config.mjs`) e rodadas por `npm run gates`. A linha da lista final começa com o ID (`B1 api/src/main.ts`).

| Regra | Proíbe | Motivação |
|---|---|---|
| B1 | Endereço fixo (`localhost`, `127.x.x.x`, `0.0.0.0`, `[::1]`) em string, template ou atributo JSX em `api/src` e `web/src`, fora de `config/`. | Quando o Balcão sobe em duas cópias na mesma máquina, cada uma tem portas próprias. Um `'http://localhost:4000'` escrito no código faz a cópia B falar com a API da cópia A (aparece em `web/src/api/client.ts`, `web/src/api/tickets.ts` e `web/src/pages/TicketDetailPage.tsx`). |
| B2 | `new PrismaClient` em `api/src`, exceto em `api/src/repositories/prisma.ts`. | O worker criou um cliente do banco só dele e leu `process.env` por conta própria (`api/src/jobs/triage-worker.ts`), fora da camada de repositórios e da configuração. Com um único `prisma.ts` existe um só ponto de conexão. |

As exceções são por bloco de seletores, sem lista de arquivos ignorados: `config/` fica livre de B1 (e de G5), `prisma.ts` fica livre de B2, e o resto das regras continua valendo nesses arquivos.

B1 e B2 valem em `api/src` e `web/src`, incluindo os `*.test.ts` que estiverem dentro de `src`. Arquivos fora de `src` (`api/prisma/seed.ts`, `api/test/`) não passam por elas.

As verificações olham todas as extensões de código: `js`, `jsx`, `cjs`, `mjs`, `ts`, `tsx`, `mts` e `cts`. O ESLint (G2, G5, B1, B2) lê `api` e `web` inteiros nessas extensões, e o knip (G10) usa as mesmas nos `project` de `api/knip.json` e `web/knip.json`; o parser do typescript-eslint, sem `project`, lê `.js` e `.jsx` sem tsconfig. O G1 (tsc) é a exceção: os `tsconfig.json` não têm `allowJs`, então ele só confere `.ts`, `.tsx`, `.mts` e `.cts`; tipo errado em `.js`, `.jsx`, `.cjs` ou `.mjs` não é barrado por ele. Nesses arquivos continuam valendo o ESLint (variável sem uso, `any` explícito, G5, B1, B2), o knip (arquivo e export sem uso) e o grafo de imports (G4 a G9, observado com um import de `express` em `.js` na camada de serviços).

B2 também pega o construtor pelo namespace (`import * as P from '@prisma/client'` e `new P.PrismaClient()`), `new (await import('@prisma/client')).PrismaClient`, `require('@prisma/client')['PrismaClient']`, import ou desestruturação com alias (`PrismaClient as Cliente`), subclasse (`class X extends PrismaClient`) e invólucros de tipo do TypeScript em volta do construtor (`new (PrismaClient as typeof PrismaClient)()`, `new PrismaClient!()`). G5 pega `process.env`, `globalThis.process`, `global.process`, desestruturação (declaração, atribuição e parâmetro com padrão, `({ env } = process)`) e `import { env } from 'node:process'`, também com `as`, `!`, `<T>` ou `satisfies` em volta de `process`.

Limites verificados com exemplos soltos, sem exemplo versionado: os seletores olham até dois invólucros de tipo empilhados (`(process as unknown as T as U).env`, com três, passa). Também não são vistos `const C = PrismaClient; new C()`, `Reflect.construct(PrismaClient, [])`, o alias `const p = process; p.env`, `import * as p from 'node:process'` e endereço montado por concatenação (`'local' + 'host'`). As regras olham a sintaxe; não seguem valores.

## Provar que as regras barram

```bash
bash gates/verificar.sh . "npm run gates" B1
bash gates/verificar.sh . "npm run gates" B2
```

O script é uma cópia de `kit-gates/verificar.sh` (o link simbólico não funciona em Windows nativo); ele lê os exemplos de `gates/violacoes/` por ficar nesta pasta. Se o kit mudar, copie de novo: `cp kit-gates/verificar.sh gates/verificar.sh`. Exige `git status` limpo e planta um exemplo de cada vez.

Forma manual, para um exemplo:

```bash
cp gates/violacoes/B2-prisma-proprio-no-job/arquivos/api/src/jobs/limpeza.ts.modelo api/src/jobs/limpeza.ts
npm run gates -- B2 | grep '^B2 api/src/jobs/limpeza.ts'   # imprime a linha da violação
rm api/src/jobs/limpeza.ts
```

Exemplos: `B1-url-fixa-no-servico`, `B1-url-fixa-no-front`, `B1-banco-fixo-no-job`, `B2-prisma-proprio-no-job`, `B2-prisma-por-import-dinamico`.

## Exemplos de variantes

Além dos exemplos acima, `gates/violacoes/` tem uma bateria de variantes de G1, G2, G4 a G10, de B1 e de B2. Cada pasta tem um `manifesto` e, quando a violação é um arquivo, os `.modelo` que `gates/verificar.sh` planta, um por vez; a variante de dependência sem uso usa só a linha `dependencia=` do manifesto. O prefixo `V` mais o número do gate agrupa as variantes; `VB2-` agrupa as de B2.

- `V01-*`: G1, tipo de domínio errado em arquivo `.tsx` do front e em arquivo de domínio da API.
- `V02-*`: G2, `catch` sem uso da variável, cast para `any` e import sem uso em `.tsx`.
- `V04-*`: G4, camada HTTP chegando ao banco por import dinâmico, `require`, reexportação e tipo do Prisma.
- `V05-*`: G5, leitura de ambiente por colchetes, desestruturação, `as`, `!`, parâmetro com padrão, atribuição, `globalThis` e import nomeado de `node:process`.
- `V06-*`: G6, serviço dependendo de tipo do Express por `import` com `type` inline, de `multer` e de import dinâmico da camada HTTP.
- `V07-*`: G7, cliente `openai` em job e em rota.
- `V08-*`: G8, componente do front importando tipo da API.
- `V09-*`: G9, ciclo de três arquivos na API e ciclo só de tipos no front.
- `V10-*`: G10, `export type` sem uso e dependência sem uso em `web/package.json`.
- `V11-*`: G5 e B1 em extensões fora de `.ts`: `process.env` em `.js` e em `.tsx` da API, endereço fixo em `.js` da API e em `.mts` do front, `import.meta.env` em `.jsx`.
- `VB2-*`: B2, construtor com `as`, com `!`, pelo namespace do módulo e por subclasse.
