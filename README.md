# StorePromo

O StorePromo é um marketplace de lojas locais.

- Compradores acessam a vitrine em `/`, a lista em `/lojas` e a conta em `/conta`.
- Lojistas gerenciam a loja e os produtos em `/vender`.
- Administradores revisam cadastros em `/admin`.
- A interface editorial anterior continua em `/giro`.

## Rodar o StorePromo no Windows

No PowerShell, abra este diretório e rode os comandos abaixo. Em uma pasta de rede com erro de instalação, copie o projeto para um diretório local e execute os mesmos comandos na cópia.

```powershell
npm.cmd exec --yes --package=bun@1.4.5 -- bun install --frozen-lockfile
npm.cmd exec --yes --package=bun@1.4.5 -- bun run dev --host 127.0.0.1 --port 5186 --strictPort
```

Abra [http://127.0.0.1:5186/](http://127.0.0.1:5186/). Sem as variáveis do StorePromo, o app exibe lojas e produtos demonstrativos.

## Testar com lojas fictícias

Inicie o demo em uma porta separada, mesmo se a conexão real estiver no `.env.local`.

```powershell
npm.cmd exec --yes --package=bun@1.4.5 -- bun run dev --mode demonstracao --host 127.0.0.1 --port 5187 --strictPort
```

Em [Administração](http://127.0.0.1:5187/admin), teste as cinco lojas, os perfis administrativos e a comissão por loja. Em [Área do lojista](http://127.0.0.1:5187/vender), escolha o perfil fictício de uma loja. A [vitrine](http://127.0.0.1:5187/lojas) mostra apenas as aprovadas. As alterações de teste valem dentro da mesma aba até recarregar ou restaurar os exemplos.

## Homologar cadastro e catálogo

1. Em um projeto Supabase separado para o StorePromo, execute a [migração do catálogo](supabase/migrations/202612040001_storepromo_catalog.sql) no SQL Editor. Em seguida, execute a [migração administrativa](supabase/migrations/202612040002_storepromo_admin.sql) e a [migração do painel de funções e métricas](supabase/migrations/202612040003_storepromo_admin_console.sql).
2. Em `.env.local`, configure `VITE_STOREPROMO_SUPABASE_URL` e `VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY` com a URL e a chave pública do projeto. Use a chave com prefixo `sb_publishable_`. Reinicie o Vite.
3. No Google Cloud, crie um cliente OAuth do tipo **Web application**. Cadastre a URL de callback exibida pelo provedor Google do Supabase em **Authorized redirect URIs**. Para o projeto de homologação do StorePromo, a URL é `https://ktpdyrzndjirifynfsep.supabase.co/auth/v1/callback`. Se a tela de consentimento estiver em teste, inclua as contas Google que participarão da homologação.
4. No Supabase do StorePromo, abra **Authentication → Sign In / Providers → Google**, habilite o provedor e salve o Client ID e o Client Secret. Guarde o segredo somente no painel do Supabase.
5. Em **Authentication → URL Configuration**, configure a **Site URL** e cadastre os retornos locais abaixo em **Redirect URLs**. Use o mesmo endereço ao abrir o app e conclua o Google OAuth no mesmo navegador.

   - `http://127.0.0.1:5186/conta`
   - `http://127.0.0.1:5186/vender`
   - `http://127.0.0.1:5186/admin`

6. Faça o primeiro login em `/admin` com a conta Google escolhida. O Supabase Auth identificará o usuário, e o painel ficará bloqueado até a autorização no SQL Editor.
7. Cadastre uma loja em `/vender` e revise o cadastro em `/admin`. Na área do lojista, adicione a foto e os dados do produto e use **Publicar**.
8. Abra a vitrine em outra sessão e confira se os produtos aparecem. Teste que comprador e lojista sem autorização recebem acesso negado em `/admin`.

No SQL Editor, troque o e-mail de exemplo pelo da conta administrativa confirmada. Se nenhuma linha for retornada, confira se a conta já entrou com Google ou se já está autorizada.

```sql
insert into public.storepromo_admins (user_id)
select id from auth.users
where lower(email) = lower('admin@exemplo.com')
  and email_confirmed_at is not null
on conflict (user_id) do nothing
returning user_id;
```

Veja as referências oficiais de [Google OAuth no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) e [endereços de retorno](https://supabase.com/docs/guides/auth/redirect-urls).


# Giro+

Plataforma editorial com canais oficiais, timeline de notícias e participação dos leitores.

## Rodar no Windows

Use Node.js 22.22.2 ou superior da série 22. Para este repositório na unidade de rede `E:`, mantenha o código no repositório e rode o Giro+ em uma cópia no disco local. A instalação do Bun na unidade de rede falhou com `ENOENT`, deixando pacotes ausentes em `node_modules`.

Execute o bloco abaixo no PowerShell para preparar a cópia local. Repita o bloco quando precisar incorporar alterações feitas no repositório.

```powershell
$origemGiro = 'E:\TI\Uiliam\Sistemas_Dev\G-'
$destinoGiro = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Giro+-Dev'
robocopy $origemGiro $destinoGiro /E /R:2 /W:1 /XD .git .agents .codex .aws node_modules .output .tanstack .wrangler .nitro dist /XF .env.local .env.*.local .dev.vars
if ($LASTEXITCODE -ge 8) { throw 'Falha ao copiar o Giro+ para o disco local.' }
Set-Location -LiteralPath $destinoGiro -ErrorAction Stop
npm.cmd exec --yes --package=bun@1.4.5 -- bun install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'A instalação falhou. O Giro+ precisa de todas as dependências para iniciar.' }
```

### Abrir ou iniciar o Giro+

Abra [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Se o Giro+ carregar, o servidor já está em execução e você pode usar a página. O aviso `Found another Vite dev process` indica que o Vite já encontrou um processo do projeto nesse endereço.

Execute os comandos abaixo quando o servidor estiver parado. Mantenha o terminal aberto enquanto usa o Giro+ e pressione Ctrl+C para parar o servidor iniciado nele.

```powershell
Set-Location -LiteralPath (Join-Path $env:LOCALAPPDATA 'Giro+-Dev')
npm.cmd exec --yes --package=bun@1.4.5 -- bun run dev --host 127.0.0.1 --port 5173 --strictPort
```

## Configurar o Supabase e o login Google

1. Crie um projeto na sua conta [Supabase](https://supabase.com/dashboard).
2. Na pasta local, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com a URL e a chave pública do projeto. O Giro+ exibe uma tela de configuração enquanto esses campos estiverem vazios ou inválidos. A configuração antiga em `.env` fica preservada, e `.env.local` aponta a aplicação para o backend novo.
3. Disponibilize a URL PostgreSQL do projeto em `DATABASE_URL` na sessão do PowerShell. Use conexão direta ou o **Session pooler** se a rede não oferecer IPv6. A URL contém a senha do banco e deve ficar fora do repositório. Inicialize o esquema de um projeto novo:

   ```powershell
   npm.cmd exec --yes --package=bun@1.4.5 -- bun run db:migrate --bootstrap
   ```

   O comando aplica a base com conteúdo demonstrativo e as migrações de comunidade e visitantes na mesma transação. Para um banco do Giro+ já existente, use `bun run db:migrate` para aplicar somente as migrações incrementais.
4. No Google Cloud, crie um cliente OAuth do tipo **Web application**. Cadastre no Google a URL de callback exibida pelo provedor Google do Supabase, normalmente `https://<projeto>.supabase.co/auth/v1/callback`. Em **Authentication → Sign In / Providers → Google**, habilite o provedor e salve o Client ID e o Client Secret. Guarde o segredo no painel do Supabase.
5. Em **Authentication → URL Configuration** do Supabase, adicione `http://127.0.0.1:5173/entrar` em **Redirect URLs**. Se a tela de consentimento estiver em teste, adicione sua conta Google à lista de usuários de teste. Reinicie o Vite para ler o `.env.local` e teste **Continuar com Google**.

Veja a [configuração oficial de Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) e os [endereços de retorno permitidos](https://supabase.com/docs/guides/auth/redirect-urls).

## Rodar um build de produção

Com as variáveis públicas do ambiente disponíveis na compilação, execute:

```powershell
npm.cmd exec --yes --package=bun@1.4.5 -- bun run build
npm.cmd exec --yes --package=bun@1.4.5 -- bun run start
```

O Nitro serve o build em Node.js. Cadastre também o endereço publicado com `/entrar` no Supabase Auth.

## Validar alterações

```powershell
npm.cmd exec --yes --package=bun@1.4.5 -- bun run test
npm.cmd exec --yes --package=bun@1.4.5 -- bun run test:database
npm.cmd exec --yes --package=bun@1.4.5 -- bun run tsc --noEmit
npm.cmd exec --yes --package=bun@1.4.5 -- bun run lint
npm.cmd exec --yes --package=bun@1.4.5 -- bun run build
```

Acompanhe o trabalho no [checklist do Giro+](docs/CHECKLIST.md) e consulte as [notas de implementação e banco](docs/GIRO_IMPLEMENTACAO.md).
