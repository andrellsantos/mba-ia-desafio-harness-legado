# AGENTS.md

Balcão: central de chamados (API Express + Prisma, worker de triagem, front React + Vite). Este arquivo é o índice; o detalhe está no fim.

## Comandos (na raiz da cópia; Node 22+, Docker compose v2, Git)

- `bash scripts/up.sh`: instala dependências, gera o Prisma Client, cria `api/.env`, sobe banco, API, worker e front, aplica migrations e seed, ativa o hook (`core.hooksPath`) e imprime `API:`, `Front:`, `Banco:`, `Anexos:`. Pode repetir.
- `bash scripts/down.sh`: para só os processos e o banco desta cópia; banco e anexos ficam.
- `npm run gates`: G1 a G10, B1 e B2, offline, todas rodam mesmo com falha; sai diferente de 0 com uma linha `<ID> <arquivo>` por violação. Só algumas: `npm run gates -- G1 G2` (ID desconhecido sai com 2).
- `cd api && npm test`: testes unitários, sem banco.
- `cd blackbox && npm ci && API_URL=<endereço da linha API: da subida> npm test`: caixa-preta, o contrato da API. Troque o placeholder pelo endereço impresso pela subida.
- Portas e projeto compose desta cópia: `.balcao/copia.env`. Cada cópia tem o próprio banco e portas livres sorteadas pelo script.

## Contas da seed (a subida já roda a seed, que é idempotente)

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Pastas e entradas fixas (não renomear nem mover; é nelas que se plantam violações)

`api/src/http/` rotas e app; `api/src/services/` regras; `api/src/repositories/` banco; `api/src/integrations/` IA; `api/src/jobs/` worker; `api/src/config/` ambiente; `api/src/domain/` tipos e erros; `api/src/main.ts`; `api/src/jobs/triage-worker.ts`; `web/src/`; `web/src/main.tsx`; testes `api/src/**/*.test.ts`. `blackbox/` e `kit-gates/` são congelados: não edite.

## Regras de camada (o `npm run gates` cobra todas)

- G4: `api/src/http/` não importa @prisma/client nem `api/src/repositories/`.
- G6: `api/src/services/` não importa express, multer nem `api/src/http/` (nem só tipo).
- G7: o pacote openai só em `api/src/integrations/`.
- G8: `web/` não importa arquivo de `api/` (nem só tipo); declare o tipo em `web/src/api/`.
- G5: `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/`. O resto importa de lá.
- B1: sem endereço fixo (localhost, 127.x.x.x, 0.0.0.0, [::1]) em `api/src` e `web/src`, exceto em `api/src/config/` e `web/src/config/`.
- B2: `new PrismaClient` só em `api/src/repositories/prisma.ts`.
- G9 (sem import circular) e G10 (sem arquivo, export ou dependência sem uso) também valem.

## Nunca

- Suprimir: `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `any`; nem excluir arquivo das verificações. Corrija a causa.
- `git commit --no-verify`, nem desligar, editar ou contornar o hook. Ele roda só G1 (tipos) e G2 (lint): antes de concluir, rode `npm run gates` completo.
- Matar processo por porta (kill, fuser): a porta pode ser de outra cópia ou de outro sistema. Use `bash scripts/down.sh`, que encerra por grupo de processo (grupo menor que 2 é recusado). Portas vêm de `.balcao/copia.env`: não codifique 4000, 5173 nem 5432 fora de `config/` e do default `BALCAO_DB_PORT` do compose.
- Mudar o comportamento da API ao refatorar: a suíte caixa-preta tem de continuar verde.
- Gravar CRLF em scripts shell e arquivos montados em container (`.gitattributes` força LF).

## Cuidados

- G1 exige o Prisma Client gerado (`prisma generate`); o script de subida já faz. Erro de tipo em tudo do Prisma: rode `bash scripts/up.sh`.
- Provar que uma regra barra (exige `git status` limpo e a subida feita): `bash gates/verificar.sh . "npm run gates" B1` (ou B2); G1 a G10: `bash kit-gates/verificar.sh . "npm run gates"`.

## Onde está o detalhe

- `README.md` §Gates (tabela, motivação de B1 e B2, avisos) e §Decisões (isolamento das cópias, correção das violações).
- `docs/incidentes.md`: erros de agentes e a mudança no harness de cada um.
- `gates/README.md`: regras B1 e B2, limites e variantes. `kit-gates/README.md`: kit de violações de G1 a G10.
- `ENUNCIADO.md`: enunciado do desafio.
