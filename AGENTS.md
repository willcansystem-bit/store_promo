## Ambiente do StorePromo

O StorePromo roda com Node.js e usa Supabase administrado pelo responsável pelo projeto. Mantenha o histórico do Git, os arquivos gerados e as migrações já publicadas. Use novas migrações para evoluir o esquema e guarde credenciais nos painéis dos provedores ou em configurações locais ignoradas pelo Git.

## Acompanhamento do StorePromo

Consulte [docs/CHECKLIST.md](docs/CHECKLIST.md) antes de começar uma tarefa. Atualize o checklist na mesma alteração que concluir uma tarefa e registre a verificação realizada. Mantenha pendentes os itens ainda bloqueados ou sem verificação.

## Rodar a demonstração do StorePromo no Windows

Com o Node.js instalado, abra o PowerShell na raiz do repositório. Use a cópia local abaixo para instalar as dependências fora do compartilhamento.

```powershell
$origemStorePromo = (Get-Location).Path
$demoStorePromo = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Temp\StorePromo-Demo'
robocopy $origemStorePromo $demoStorePromo /E /R:1 /W:1 /NFL /NDL /XD .git .agents .codex .aws .tools.local node_modules .output .tanstack .wrangler .nitro dist /XF '.env*' .dev.vars
if ($LASTEXITCODE -ge 8) { throw 'Falha ao copiar o StorePromo.' }
Set-Location -LiteralPath $demoStorePromo -ErrorAction Stop
npm.cmd exec --yes --package=bun@1.4.5 -- bun install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar as dependências.' }
npm.cmd run dev -- --mode demonstracao --host 127.0.0.1 --port 5197 --strictPort
```

Abra [a demonstração](http://127.0.0.1:5197/) e mantenha o PowerShell aberto enquanto usa a prévia.
