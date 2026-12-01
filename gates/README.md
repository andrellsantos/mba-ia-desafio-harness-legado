# Regras próprias B1 e B2

Duas regras além de G1 a G10, escritas no ESLint da raiz (`eslint.config.mjs`) e rodadas por `npm run gates`. A linha da lista final começa com o ID (`B1 api/src/main.ts`).

| Regra | Proíbe | Motivação |
|---|---|---|
| B1 | Endereço fixo (`localhost`, `127.x.x.x`, `0.0.0.0`, `[::1]`) em string, template ou atributo JSX em `api/src` e `web/src`, fora de `config/`. | Quando o Balcão sobe em duas cópias na mesma máquina, cada uma tem portas próprias. Um `'http://localhost:4000'` escrito no código faz a cópia B falar com a API da cópia A (aparece em `web/src/api/client.ts`, `web/src/api/tickets.ts` e `web/src/pages/TicketDetailPage.tsx`). |
| B2 | `new PrismaClient` em `api/src`, exceto em `api/src/repositories/prisma.ts`. | O worker criou um cliente do banco só dele e leu `process.env` por conta própria (`api/src/jobs/triage-worker.ts`), fora da camada de repositórios e da configuração. Com um único `prisma.ts` existe um só ponto de conexão. |

As exceções são por bloco de seletores, sem lista de arquivos ignorados: `config/` fica livre de B1 (e de G5), `prisma.ts` fica livre de B2, e o resto das regras continua valendo nesses arquivos.

B1 e B2 valem em `api/src` e `web/src`, incluindo os `*.test.ts` que estiverem dentro de `src`. Arquivos fora de `src` (`api/prisma/seed.ts`, `api/tests/`) não passam por elas.

B2 também pega `new Prisma.PrismaClient`, `new (await import('@prisma/client')).PrismaClient`, `require('@prisma/client')['PrismaClient']`, import ou desestruturação com alias (`PrismaClient as Cliente`), subclasse (`class X extends PrismaClient`) e invólucros de tipo do TypeScript em volta do construtor (`new (PrismaClient as typeof PrismaClient)()`, `new PrismaClient!()`). G5 pega `process.env`, `globalThis.process`, `global.process`, desestruturação (declaração, atribuição e parâmetro com padrão, `({ env } = process)`) e `import { env } from 'node:process'`, também com `as`, `!`, `<T>` ou `satisfies` em volta de `process`.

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
