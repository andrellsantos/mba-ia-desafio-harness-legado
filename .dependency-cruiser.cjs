// Gates de arquitetura: G4 (rotas sem banco), G6 (serviços sem HTTP), G7 (openai só em integrations),
// G8 (front sem api/) e G9 (sem import circular). O nome de cada regra é o ID que o runner imprime.
// tsPreCompilationDeps: true mantém imports só de tipo (import type, import { type X }, export type ... from);
// sem ele o compilador os apaga antes de o grafo ser montado. Import dinâmico e require já entram no grafo.
// Pacotes de node_modules aparecem como destino (por isso nada é retirado do grafo), mas o conteúdo deles não é lido.
// Os padrões de pacote valem para o caminho resolvido (node_modules/<pacote>/...) e para o nome cru,
// que é o que sobra quando o pacote não está instalado.

const pacote = (nomes) => `(^|/)node_modules/${nomes}(/|$)|^${nomes}(/|$)`

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'Nada em api/src/http/ importa o cliente do banco nem módulos de repositories.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: `${pacote('(@prisma/client|\\.prisma)')}|^api/src/repositories/` },
    },
    {
      name: 'G6',
      comment: 'Nada em api/src/services/ (testes inclusive) importa express, multer ou módulos de http.',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: `${pacote('(@types/)?(express|multer)')}|^api/src/http/` },
    },
    {
      name: 'G7',
      comment: 'O pacote openai só é importado em api/src/integrations/.',
      severity: 'error',
      from: { path: '^api/src/', pathNot: '^api/src/integrations/' },
      to: { path: pacote('openai') },
    },
    {
      name: 'G8',
      comment: 'Nada em web/ importa arquivos de api/, inclusive imports só de tipo.',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      comment: 'Sem import circular em api/src/ e web/src/.',
      severity: 'error',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
  },
}
