# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.
- `gates/` e `kit-gates/`: exemplos de violação e o script que prova que os gates barram.

## Como rodar

Pré-requisitos: Linux, macOS ou Windows com WSL; Docker com `docker compose` (v2); Git; Node.js LTS 22 ou superior. Nada mais: o script de subida usa só Bash, Git, Node e Docker.

```bash
bash scripts/up.sh      # sobe banco, API, worker e front desta cópia
bash scripts/down.sh    # derruba esta cópia
npm run gates           # roda todas as verificações (G1 a G10, B1 e B2)
```

`bash scripts/up.sh` instala as dependências (`npm ci`), gera o Prisma Client, cria o `api/.env` da cópia, sobe o Postgres, aplica as migrations e a seed, sobe API, worker e front e só termina quando a API e o front respondem. No fim, informa os endereços desta cópia:

```
API: http://localhost:<porta>
Front: http://localhost:<porta>
Banco: postgresql://balcao:***@localhost:<porta>/balcao (container <projeto>-db-1)
Anexos: <raiz da cópia>/.balcao/uploads
```

As portas são sorteadas entre as livres na primeira subida e guardadas, então rodar `up.sh` de novo reaproveita tudo e termina sem erro. Os logs de cada processo ficam em `.balcao/logs/`. `bash scripts/down.sh` para os processos e o banco da cópia, mas não apaga o banco nem os anexos.

A subida também ativa o hook de pre-commit (`git config core.hooksPath .githooks`), que roda só G1 (tipos) e G2 (lint) e bloqueia o commit se falharem.

### Duas cópias ao mesmo tempo

Cada clone ou worktree sobe sozinho, sem colidir com os outros:

```bash
git worktree add ../balcao-b
cd ../balcao-b
bash scripts/up.sh
```

A cópia original continua no ar. Derrubar uma não afeta a outra.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`npm run gates` roda todas as verificações sem parar na primeira falha e termina com uma linha por violação (`G4 api/src/http/routes/stats.ts`; para dependência sem uso, a linha traz também o nome dela). Sai com código diferente de zero se alguma falhar. Para rodar só algumas: `npm run gates -- G1 G2`.

| ID | Ferramenta | O que barra |
|---|---|---|
| G1 | tsc | Erro de tipo em `api/` e em `web/` |
| G2 | eslint | Erro ou warning de lint, incluindo variável ou import sem uso e `any` explícito |
| G3 | vitest | Teste unitário da API (`api/src/**/*.test.ts`) que falha |
| G4 | dependency-cruiser | `api/src/http/` importando `@prisma/client` ou `api/src/repositories/` |
| G5 | eslint | `process.env` fora de `api/src/config/` e `import.meta.env` fora de `web/src/config/` |
| G6 | dependency-cruiser | `api/src/services/` importando `express`, `multer` ou `api/src/http/` (inclusive só de tipo) |
| G7 | dependency-cruiser | Pacote `openai` fora de `api/src/integrations/` |
| G8 | dependency-cruiser | Código de `web/` importando arquivo de `api/` (inclusive só de tipo) |
| G9 | dependency-cruiser | Import circular em `api/src/` ou em `web/src/` |
| G10 | knip | Arquivo, export (inclusive de tipo) ou dependência sem uso em `api/` e em `web/` |
| B1 | eslint | Endereço fixo (`localhost`, `127.x.x.x`, `0.0.0.0`, `[::1]`) em `api/src` e `web/src`, fora de `config/` |
| B2 | eslint | `new PrismaClient` fora de `api/src/repositories/prisma.ts` |

**Por que B1.** Em `web/src/api/client.ts`, `web/src/api/tickets.ts` e `web/src/pages/TicketDetailPage.tsx` o front caía em `http://localhost:4000` quando faltava `VITE_API_URL`, e o `main.ts` imprimia `http://localhost:${port}`; com duas cópias na máquina, isso faria a cópia B falar com a API da cópia A. O compose e o `.env.example` fixavam as portas 5432 e 4000 e o `DATABASE_URL`, o que impedia a segunda cópia de subir; a regra impede que o endereço fixo volte para o código.

**Por que B2.** O worker (`api/src/jobs/triage-worker.ts`) criava o próprio `new PrismaClient()` com o `DATABASE_URL` lido do ambiente, uma segunda conexão fora de `api/src/repositories/prisma.ts` e da camada de repositórios. A regra mantém um único ponto de conexão com o banco.

**Provar que B1 e B2 barram.** Com o `git status` limpo e depois do `bash scripts/up.sh`:

```bash
bash gates/verificar.sh . "npm run gates" B1
bash gates/verificar.sh . "npm run gates" B2
```

O script planta um exemplo de cada vez, roda os gates, confere que a violação aparece com o ID e o arquivo certos (`barrada`) e desfaz tudo. À mão, para um exemplo (os exemplos ficam em `gates/violacoes/<pasta>/arquivos/<caminho>.modelo`):

```bash
cp gates/violacoes/B2-prisma-proprio-no-job/arquivos/api/src/jobs/limpeza.ts.modelo api/src/jobs/limpeza.ts
npm run gates        # falha, com a linha "B2 api/src/jobs/limpeza.ts"
rm api/src/jobs/limpeza.ts
```

Os exemplos principais de B1 estão em `gates/violacoes/B1-*` e os de B2 em `gates/violacoes/B2-*`; o `verificar.sh` roda também as variantes `V*` e `VB2-*` de cada regra. O `gates/README.md` guarda os detalhes: os limites de cada regra e a lista das demais variantes versionadas em `gates/violacoes/`. O `kit-gates/` testa G1 a G10 do mesmo jeito (`bash kit-gates/verificar.sh . "npm run gates"`).

Avisos:

- Rode `bash scripts/up.sh` (ou `npx prisma generate` dentro de `api/`) antes dos gates: sem o Prisma Client gerado, o G1 acusa erro de tipo.
- O G1 só lê `.ts`, `.tsx`, `.mts` e `.cts` (os `tsconfig.json` não têm `allowJs`). Em `.js`, `.jsx`, `.cjs` e `.mjs` valem os demais gates.
- As regras olham a sintaxe e não seguem valores. Não são vistos, por exemplo, `const p = process; p.env`, `Reflect.construct(PrismaClient, [])` e endereço montado por concatenação (`'local' + 'host'`); a lista completa está em `gates/README.md`.
- Para o knip (G10), arquivos `*.test.ts` e `test/**` são ponto de entrada: código usado só por teste não é acusado como sem uso.
- O hook de pre-commit roda só G1 e G2; os demais gates ficam por conta de `npm run gates`.

## Testes

**Unitários** (G3 também os roda), sem banco:

```bash
cd api && npm test
```

**Integração**, com o banco da cópia no ar. Usam um banco separado, `balcao_test`, criado e migrado uma vez (a porta e o nome do projeto compose estão em `.balcao/copia.env`):

```bash
. .balcao/copia.env
docker compose -p "$PROJ" exec -T db psql -U balcao -c "CREATE DATABASE balcao_test"
export DATABASE_URL_TEST="postgresql://balcao:balcao@localhost:$DB_PORT/balcao_test"
(cd api && DATABASE_URL="$DATABASE_URL_TEST" npx prisma migrate deploy && npm run test:integration)
```

**Caixa-preta**, com API e worker no ar, apontando para o endereço `API:` da subida:

```bash
cd blackbox && npm ci && API_URL=http://localhost:<porta da API> npm test
```

## IA

Por padrão a API usa o modo fake (`AI_MODE=fake`), que classifica os chamados por palavras-chave e não precisa de chave nenhuma. Para usar a OpenAI, a API e o worker precisam de `AI_MODE=openai` e `OPENAI_API_KEY`. O `up.sh` regrava o `api/.env` com `AI_MODE=fake` quando o conteúdo muda, então edições manuais nele não são confiáveis; uma alternativa é exportar as duas variáveis no shell antes de `bash scripts/up.sh` (o Node dá precedência ao ambiente sobre o arquivo; não testado com chave real).

## Problemas comuns

- **Os gates acusam erro de tipo em tudo que usa o Prisma**: o Prisma Client não foi gerado. Rode `bash scripts/up.sh` ou `npx prisma generate` dentro de `api/`.
- **Chamado fica "Em triagem" para sempre**: o worker caiu. Veja `.balcao/logs/worker.log` e rode `bash scripts/up.sh` de novo, que sobe só o que não está no ar.
- **A subida diz que um serviço não respondeu**: o fim do log dele (`.balcao/logs/<serviço>.log`) aparece na própria mensagem.
- **Erro de CORS no navegador**: abra o front pelo endereço `Front:` da subida (com `localhost`, não `127.0.0.1`).
- **Quero o banco do zero**: `bash scripts/down.sh`, depois `. .balcao/copia.env && docker compose -p "$PROJ" down -v` (apaga só o banco desta cópia) e `bash scripts/up.sh`.
- **Esqueci os endereços**: estão em `.balcao/copia.env` (portas e projeto); `bash scripts/up.sh` imprime tudo de novo.

## Decisões

### Isolamento das cópias

- Cada cópia tem o próprio Postgres: um projeto compose `balcao-<nome da pasta>-<número derivado do caminho>`, com volume próprio. Duas pastas com o mesmo nome em lugares diferentes não colidem.
- As portas da API, do front e do banco são escolhidas pelo Node entre as livres e guardadas em `.balcao/copia.env` (pasta ignorada pelo git). O compose lê a porta do banco de `BALCAO_DB_PORT`; o padrão continua 5432.
- O `api/.env` é gerado a partir dessas portas: `DATABASE_URL`, `PORT`, `CORS_ORIGIN` (origem do front desta cópia, em vez de 5173 fixo) e `UPLOAD_DIR`. O front sobe com `VITE_API_URL` apontando para a API da mesma cópia.
- Os anexos ficam em `.balcao/uploads`, por cópia, em vez de `/tmp/balcao/uploads`.
- Os processos são gravados em `.balcao/pids` por grupo, e o `down.sh` encerra só esses grupos e o projeto compose da cópia. Nada é encerrado por porta, então não encosta em outra cópia nem em outro sistema. Sem `-v`, o banco e os anexos sobrevivem.
- A seed é idempotente (rodar de novo no mesmo banco não falha), o que permite repetir a subida.

### Correção das violações existentes

Os gates passam na `main` porque o código foi corrigido, sem comentário de supressão nem arquivo excluído da verificação.

- Variáveis de ambiente (G5, B1): `api/src/config/env.ts` e `web/src/config/env.ts` são os únicos lugares que leem `process.env` e `import.meta.env`; o restante importa de lá. Sumiu o `localhost:4000` fixo do front e do log do `main.ts`.
- Serviços sem Express (G6): os serviços lançam `DomainError` (em `api/src/domain/errors.ts`) e a camada HTTP traduz para status e corpo, mantendo a resposta da API. O upload de anexo recebe o usuário e o arquivo, não a `Request`.
- Rotas sem banco (G4): as rotas deixam de importar Prisma e repositórios. `createApp` recebe os serviços e `api/src/main.ts` faz a composição. Health e estatísticas viraram serviço e repositório, e o worker usa o repositório de chamados em vez do próprio `PrismaClient` (B2).
- `openai` só em `integrations/` (G7): a sugestão de resposta que a rota montava com o cliente da OpenAI passou a chamar `integrations/ai-client.ts`.
- Front sem `api/` (G8): o front importava um tipo de `api/src/domain/ticket`; os tipos agora são declarados em `web/src/api/`.
- Ciclo quebrado (G9): `formatTicketRef` saiu de `ticket-service` para `domain/ticket`, o que desfez o ciclo com `notification-service`.
- Código morto e dependências (G10): removidos `api/src/utils/legacy-sla.ts`, exports e funções sem uso e as dependências `lodash` (API) e `axios` (front), que ninguém importava.
- Sem `any` e sem variável sem uso (G2): `catch` com `unknown` e tipos explícitos nos lugares dos `any`. O comportamento da API não mudou: a suíte caixa-preta é o contrato.

### Documentação para agentes

O `CLAUDE.md` virou um ponteiro de uma linha para o `AGENTS.md`, que é o índice (no máximo 60 linhas): como subir, derrubar e rodar os gates, as contas da seed, as regras de camada e onde está o detalhe. O resto vive aqui e em `docs/incidentes.md`. Do `CLAUDE.md` original (114 linhas) foi cortado:

- O que estava errado, não existia ou deixou de valer: `npm run migrate` (não há esse script), `api/src/controllers/` (as rotas ficam em `api/src/http/routes/`), `api/tests/` e a regra de nunca pôr teste em `src/` (os unitários ficam ao lado do código), `store/` e o axios (o front usa `fetch`), a seed que "não pode rodar duas vezes".
- O que ensinava o agente a errar: usar `any` para destravar o TypeScript, `console.log` para depurar, `kill -9` no processo que está na porta, nunca mudar as portas 4000, 5173 e 5432 e nunca usar a 3000.
- O que o `README.md` e os scripts já cobrem: o fluxo de nove passos, a ordem de subida e os "problemas conhecidos" de porta ocupada.

## Incidentes

Cada erro de agente vira uma mudança no harness (gate, hook, script ou documento), registrada com o commit que a fez. O registro está em [docs/incidentes.md](docs/incidentes.md).
