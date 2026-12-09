## Ambiente independente do Giro+

O Giro+ roda com Node.js e usa Supabase administrado pelo responsável pelo projeto. Mantenha o histórico do Git, os arquivos gerados e as migrações já publicadas. Use novas migrações para evoluir o esquema e guarde credenciais nos painéis dos provedores ou em configurações locais ignoradas pelo Git.

## Acompanhamento do Giro+

Consulte [docs/CHECKLIST.md](docs/CHECKLIST.md) antes de começar uma tarefa. Atualize o checklist na mesma alteração que concluir uma tarefa e registre a verificação realizada. Mantenha pendentes os itens ainda bloqueados ou sem verificação.


Rodar sistema

Set-Location 'C:\Users\willa\Documents\Ws.Projetos\store_promo'
$env:PATH = (Resolve-Path '.tools.local\node-v22.23.2-win-x64').Path + ';' + $env:PATH
npm.cmd run dev -- --mode demonstracao --host 127.0.0.1 --port 5197 --strictPort