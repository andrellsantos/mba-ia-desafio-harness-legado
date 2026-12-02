# Registro de incidentes

Cada vez que um agente erra, o erro vira uma mudança no harness (gate, hook, script ou documento) que impede a repetição. Cada entrada cita o hash do commit que traz a mudança. Este arquivo lista cada caso.

## Formato da entrada

```
### AAAA-MM-DD · <agente ou ferramenta> · <título curto>

- Agente: <agente ou ferramenta, e o papel quando houver>
- O que aconteceu: <sintoma observado>
- Mudança no harness: <gate, hook, script ou documento que impede a repetição>
- Commit: <hash>
```

## Entradas

### 2026-12-01 · Claude Code · Script de shell com fim de linha CRLF

- Agente: Claude Code (implementador); risco achado ao preparar o ambiente.
- O que aconteceu: no Windows, com `core.autocrlf=true`, o `kit-gates/verificar.sh` chegou à cópia de trabalho com CRLF. Um `.sh` com `\r` no fim das linhas falha em bash e em arquivos montados em container Linux (`$'\r'`).
- Mudança no harness: `.gitattributes` com `* text=auto eol=lf` (commit `087280f`) faz o Git gravar LF na cópia de trabalho e no repositório, qualquer que seja o `core.autocrlf` da máquina. A regra de não gravar CRLF em scripts e arquivos montados em container está no `AGENTS.md`, que o agente lê antes de editar.
- Commit: da7b33b (o `.gitattributes` está em `087280f`)

### 2026-12-01 · Claude Code · `down.sh` sinalizava o próprio grupo com PGID 0

- Agente: Claude Code (implementador); falha achada pelo revisor.
- O que aconteceu: `scripts/down.sh` aceitava qualquer número em `.balcao/pids/`. Com `0` no arquivo, `kill -- -0` sinalizou o grupo de quem chamou e o script terminou com código 143 (SIGTERM no próprio grupo). `1` atingiria todos os processos do usuário (não executado, por segurança).
- Mudança no harness: o `case` do `down.sh` rejeita vazio, não numérico, `0`, `1` e zeros à esquerda; o arquivo inválido é removido e o script segue com código 0. Isso fecha o caminho que mata processo alheio. A versão commitada já traz a guarda: o erro foi achado antes do commit. O `AGENTS.md` registra que grupo menor que 2 é recusado.
- Commit: 5f9b509

### 2026-12-01 · Claude Code · Runner de gates aceitava ID desconhecido

- Agente: Claude Code (implementador); falha achada pelo revisor.
- O que aconteceu: `node scripts/gates.mjs G1 XX` ignorava o `XX`, rodava só o G1 e saía com 0. Um erro de digitação no ID de um gate virava falso verde.
- Mudança no harness: `scripts/gates.mjs` compara os IDs pedidos com os conhecidos e, se sobrar algum, imprime `ID desconhecido: ... Conhecidos: ...` e sai com 2. Conferido agora: `node scripts/gates.mjs G1 XX` imprime a mensagem e sai com 2. A versão commitada já traz a checagem: o erro foi achado antes do commit.
- Commit: ccff31f

### 2026-12-01 · Claude Code · Regra de ambiente (G5) perdeu casos ao migrar para seletores

- Agente: Claude Code (implementador); falhas achadas pelo revisor.
- O que aconteceu: ao trocar `no-restricted-properties` por seletores de `no-restricted-syntax` no G5, `function f({ env } = process)` deixou de ser barrado, o que era regressão contra a versão anterior. Invólucros de tipo (`process as T`, `process!.env`, `new PrismaClient!()`) também escapavam do G5 e do B2.
- Mudança no harness: `eslint.config.mjs` ganhou o seletor `AssignmentPattern<process> > ObjectPattern.left > Property env` e seletores com até dois níveis de `as`, `!`, `<T>` e `satisfies`. A bateria de variantes em `gates/violacoes/` (V05 e VB2) transforma cada caso que escapou em exemplo que o verificador precisa barrar, então uma regressão nova aparece como violação não barrada. Fica fora, e está documentado, o caso com três invólucros empilhados. A regressão apareceu antes do primeiro commit dessas regras: o commit citado já traz a versão corrigida.
- Commit: 6f84746, 82627e4

### 2026-12-01 · Claude Code · Exemplo VB2-c não compilava e disparava G1 junto com B2

- Agente: Claude Code (implementador).
- O que aconteceu: o exemplo VB2-c da bateria de variantes usava `import { Prisma } from '@prisma/client'` e `new Prisma.PrismaClient()`. O código não compilava (TS2339) e, além do B2, acionava o G1. O exemplo acusava dois IDs em vez de um.
- Mudança no harness: o modelo passou a usar `import * as P from '@prisma/client'` e `new P.PrismaClient()`, e `gates/README.md` foi ajustado ao mesmo texto. Com o ajuste, `npm run gates` plantado com o exemplo imprime só `B2 api/src/services/banco-por-namespace.ts` (nenhuma linha G1, nenhum TS2339) e `bash gates/verificar.sh . "npm run gates" B2` dá `barrada: 6`.
- Commit: c288502

### 2026-12-01 · Claude Code · Gates não olhavam arquivos .js, .jsx, .tsx e .mts

- Agente: Claude Code (implementador); falha achada pelo revisor do portão da fase de correções.
- O que aconteceu: arquivos `.js`, `.jsx`, `.cjs`, `.mjs` e `.tsx` em `api/src` e `.mts` em `web/src` ficavam fora do ESLint e do knip (listas `files` e `project` só tinham `.ts`). O gate dizia "nenhuma" violação mesmo com violações nesses arquivos.
- Mudança no harness: `eslint.config.mjs`, `api/knip.json` e `web/knip.json` passaram a cobrir `js, jsx, cjs, mjs, ts, tsx, mts, cts`, e a bateria ganhou cinco exemplos V11 (env em `.js`, URL fixa em `.js`, `import.meta` em `.jsx`, env em `.tsx` da API, URL fixa em `.mts` do web). Com o ajuste, cinco casos plantados à mão foram barrados e `bash gates/verificar.sh . "npm run gates"` deu `barrada: 42` (37 anteriores e 5 V11). O G1 (`tsc`) continua sem ler `.js`, `.jsx`, `.cjs` e `.mjs`; o limite está em `gates/README.md`.
- Commit: e966d6e
