# AGENTS.md

Balcão: central de chamados. API (Express + Prisma), worker de triagem e front (React + Vite).
Este arquivo é o índice. Só consta aqui o que foi conferido no repositório.

## Estado atual (em construção)

- Os comandos de subir e derrubar uma cópia e o comando de gates ainda não existem. Não invente nem cite scripts.
- Enquanto isso, a subida é a do `README.md` (passos 1 a 6). Detalhe: `README.md`.
- O `README.md` omite `npx prisma generate`. Sem ele, seed e API falham com "did not initialize yet". Rode dentro de `api/` depois do `npm install`.
- Porta ocupada: não mate o processo que a usa. Pode ser de outra cópia do projeto ou de outro sistema.
- `UPLOAD_DIR=/tmp/balcao/uploads` (de `api/.env.example`) não é caminho absoluto no Windows e o download de anexo devolve 500. Use um caminho absoluto.

## Estrutura (pastas fixas, não renomear nem mover)

- `api/src/http/`: rotas, middlewares e app Express.
- `api/src/services/`: regras de negócio.
- `api/src/repositories/`: acesso ao banco (Prisma).
- `api/src/integrations/`: clientes externos (IA).
- `api/src/jobs/`: worker de triagem.
- `api/src/config/`: leitura de variáveis de ambiente.
- `api/src/domain/`, `api/src/utils/`: tipos, regras puras e utilitários.
- `api/prisma/`: schema, migrations e `seed.ts`.
- `api/test/integration/`: testes de integração.
- `web/src/`: front (subpastas api, components, pages e utils).
- `blackbox/`: testes caixa-preta da API. `kit-gates/`: kit de violações dos gates.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

A seed ainda não é idempotente: rodar duas vezes no mesmo banco falha com "Unique constraint".

## Testes

- Unitários: `cd api && npm test` (sem banco).
- Integração: `cd api && npm run test:integration` (banco `balcao_test`, ver `README.md`).
- Caixa-preta: `cd blackbox && npm ci && API_URL=<url da API> npm test`. Comportamento não pode mudar.

## Regras de camada (alvo; o código atual ainda viola várias)

- G4: `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/`.
- G5: `process.env` só em `api/src/config/`; `import.meta.env` só na pasta config de `web/src/` (ainda não criada).
- G6: `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (nem só tipo).
- G7: o pacote `openai` só em `api/src/integrations/`.
- G8: `web/` não importa arquivos de `api/` (nem só tipo).
- G9: sem import circular em `api/src/` e `web/src/`.

## Proibido

- Comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) e excluir arquivo de verificação.
- Mudar comportamento da API ou texto de resposta ao refatorar.

## Onde está o detalhe

- Enunciado do desafio: `ENUNCIADO.md`.
- Registro de erros de agentes e correções do harness: `docs/incidentes.md`.
- Kit de violações dos gates: `kit-gates/README.md`.
