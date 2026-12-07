## Ambiente independente do Giro+

O Giro+ roda com Node.js e usa Supabase administrado pelo responsável pelo projeto. Mantenha o histórico do Git, os arquivos gerados e as migrações já publicadas. Use novas migrações para evoluir o esquema e guarde credenciais nos painéis dos provedores ou em configurações locais ignoradas pelo Git.

## Acompanhamento do Giro+

Consulte [docs/CHECKLIST.md](docs/CHECKLIST.md) antes de começar uma tarefa. Atualize o checklist na mesma alteração que concluir uma tarefa e registre a verificação realizada. Mantenha pendentes os itens ainda bloqueados ou sem verificação.


Rodar sistema

$origem = 'E:\TI\Uiliam\Sistemas_Dev\ProjetosWill\StorePromo'
$destino = Join-Path $env:LOCALAPPDATA 'StorePromo-Dev'

robocopy $origem $destino /E /R:2 /W:1 /XD .git .agents .codex .aws node_modules .output .tanstack .wrangler .nitro dist /XF .env .env.* .dev.vars
if ($LASTEXITCODE -ge 8) { throw 'Falha ao copiar o StorePromo.' }

Set-Location -LiteralPath $destino -ErrorAction Stop
npm.cmd exec --yes --package=bun@1.4.5 -- bun install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar as dependências.' }

npm.cmd exec --yes --package=bun@1.4.5 -- bun run dev --mode demonstracao --host 127.0.0.1 --port 5197 --strictPort