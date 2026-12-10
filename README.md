# StorePromo

O StorePromo é um marketplace de lojas locais.

- Compradores acessam a vitrine em `/`, a lista em `/lojas` e a conta em `/conta`.
- Lojistas gerenciam a loja e os produtos em `/vender`.
- Administradores revisam cadastros em `/admin`.
- A interface editorial anterior continua em `/giro`.

## Rodar o StorePromo no Windows


Set-Location -LiteralPath (Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Temp\StorePromo-Demo')
npm.cmd run dev -- --mode demonstracao --host 127.0.0.1 --port 5197 --strictPort



No PowerShell, abra este diretório e rode os comandos abaixo. Em uma pasta de rede com erro de instalação, copie o projeto para um diretório local e execute os mesmos comandos na cópia.

Se a unidade `E:` estiver indisponível e você já tiver o checkout em `C:`, rode os comandos direto no checkout local. Nesta máquina, o Node.js portátil também pode ser adicionado ao PATH da sessão com `$env:PATH = (Resolve-Path '.tools.local/node-v22.23.2-win-x64').Path + ';' + $env:PATH`.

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

## Publicar no Android e no iOS

Os projetos nativos ficam em `android/` e `ios/`. Use o [guia de publicação móvel](docs/PUBLICACAO-MOBILE.md) para gerar o AAB ou arquivar o app no Xcode.

## Cadastro do comprador e compra simulada

Após entrar com Google na área do comprador, complete o nome e o endereço em **Minha conta**. O cadastro fica vinculado à conta e é exigido pelo servidor antes de abrir um pagamento real. Aplique a [migração do cadastro do comprador](supabase/migrations/202612080003_storepromo_buyer_profiles.sql) no Supabase antes de homologar esse fluxo.

Na demonstração, abra **Minha conta**, use os dados de exemplo e salve. No perfil do **Café da Esquina**, abra **Simular compra**, escolha uma variante, selecione Pix ou cartão de teste e confirme. **Meus pedidos de teste** guarda o pedido na sessão da aba. A simulação usa o cadastro fictício salvo e funciona sem cobrança, reserva de estoque ou chamadas ao Mercado Pago.

## Homologar cadastro e catálogo

1. Em um projeto Supabase separado para o StorePromo, execute no SQL Editor as migrações do [catálogo](supabase/migrations/202612040001_storepromo_catalog.sql), da [administração](supabase/migrations/202612040002_storepromo_admin.sql), do [painel de funções e métricas](supabase/migrations/202612040003_storepromo_admin_console.sql), da [localização](supabase/migrations/202612040004_storepromo_store_location.sql), das [ofertas](supabase/migrations/202612040005_storepromo_product_offers.sql) e das [variantes](supabase/migrations/202612070001_storepromo_product_variants.sql), nessa ordem.
2. Em `.env.local`, configure `VITE_STOREPROMO_SUPABASE_URL` e `VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY` com a URL e a chave pública do projeto. Use a chave com prefixo `sb_publishable_`. Reinicie o Vite.
3. No Google Cloud, crie um cliente OAuth do tipo **Web application**. Cadastre a URL de callback exibida pelo provedor Google do Supabase em **Authorized redirect URIs**. Para o projeto de homologação do StorePromo, a URL é `https://ktpdyrzndjirifynfsep.supabase.co/auth/v1/callback`. Se a tela de consentimento estiver em teste, inclua as contas Google que participarão da homologação.
4. No Supabase do StorePromo, abra **Authentication → Sign In / Providers → Google**, habilite o provedor e salve o Client ID e o Client Secret. Guarde o segredo somente no painel do Supabase.
5. Em **Authentication → URL Configuration**, configure a **Site URL** e cadastre os retornos locais abaixo em **Redirect URLs**. Use o mesmo endereço ao abrir o app e conclua o Google OAuth no mesmo navegador.

   - `http://127.0.0.1:5186/conta`
   - `http://127.0.0.1:5186/vender`
   - `http://127.0.0.1:5186/admin`

6. Faça o primeiro login em `/admin` com a conta Google escolhida. O Supabase Auth identificará o usuário, e o painel ficará bloqueado até a autorização no SQL Editor.
7. Cadastre uma loja em `/vender` e revise o cadastro em `/admin`. Na área do lojista, adicione a foto e os dados do produto. Em **Editar estoque e variantes**, cadastre as opções e suas quantidades, salve e use **Publicar**. O preço do produto vale para todas as variantes, e o estoque total é a soma das quantidades das opções.
8. Abra a vitrine em outra sessão e confira se o produto aparece. Em **Ver opções**, verifique uma variante disponível e outra esgotada. Teste que comprador e lojista sem autorização recebem acesso negado em `/admin`.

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


## Pagamento por Pix ou cartão

O piloto usa o [Checkout Pro via Orders do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/create-order) para compra de um produto por vez, com retirada gratuita. O titular da conta Mercado Pago deve ser o recebedor da loja piloto. O pagamento com cartão é em uma parcela. A vitrine mostra o botão em produtos com estoque na página dessa loja.

1. Aplique a [migração do checkout](supabase/migrations/202612070003_storepromo_checkout.sql) no Supabase do StorePromo, depois das migrações de catálogo, localização, ofertas e variantes.
2. Configure no servidor o domínio público HTTPS em `STOREPROMO_CHECKOUT_ORIGIN`, o UUID da loja aprovada em `STOREPROMO_CHECKOUT_STORE_ID` e uma chave secreta do Supabase StorePromo em `STOREPROMO_CHECKOUT_SUPABASE_KEY`. A URL pública do Supabase deve ser a mesma do build. No servidor Node, carregue o arquivo de ambiente local com `node --env-file=.env.local .output/server/index.mjs` ou configure as variáveis no provedor de hospedagem.
3. Na aplicação vinculada à conta recebedora da loja, selecione **Teste → Credenciais**. Configure `STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN` com o Access Token de teste e `STOREPROMO_MERCADO_PAGO_SELLER_ID` com o ID do vendedor correspondente ao ambiente escolhido. Os dois ficam apenas na configuração do servidor. [Credenciais do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/resources/credentials).
4. Em **Configuração de Webhooks**, selecione **Teste**, cadastre `https://SEU-DOMINIO/api/storepromo/mercadopago/webhook` e escolha o evento **Order (Mercado Pago)**. Salve a assinatura em `STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET` no servidor e cadastre o domínio HTTPS de retorno do Google no Supabase para `/conta`. [Webhooks do Checkout Pro](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/notifications).
5. Antes de habilitar produção, faça uma compra por cartão e outra por Pix com contas de teste disponíveis para essa integração. Acompanhe o status em **Minha conta → Meus pedidos**. Confira o número do pedido com a referência externa no Mercado Pago antes da retirada. Revise pagamentos estornados, contestados ou recebidos depois do fim da reserva no painel do provedor antes de liberar o produto.

Cada pedido guarda o preço do catálogo e reserva o estoque por até 24 horas e 10 minutos. A janela inclui a tolerância para criar a order do Mercado Pago, que é válida por 24 horas. O retorno do navegador mostra **Meus pedidos**. A confirmação depende do webhook assinado e da consulta do valor, moeda e recebedor no Mercado Pago. Split, entrega, cupons e pontos seguem pendentes no checkout.

## Clube de Fidelidade

Depois das migrações do catálogo, aplique a [migração da fidelidade](supabase/migrations/202612070002_storepromo_loyalty.sql) no Supabase do StorePromo.

1. Como Administrador principal, abra **Administração → Lojas → Aprovadas → Configurar loja**. Em **Clube de Fidelidade**, salve o percentual de acúmulo de 0% a 10%. Use 0% para pausar novos pontos. Os pontos já acumulados podem ser usados em lojas aprovadas.
2. O comprador entra com Google em **Minha conta** para obter seu código e consultar o saldo por loja. Uma compra de R$ 100,00 em produtos com regra de 5% gera 500 pontos, que valem R$ 5,00 em uma compra futura na mesma loja. O cálculo usa o valor pago pelos produtos após o resgate, sem frete.
3. Enquanto o checkout integrado está pendente, o Administrador principal usa **Registrar compra confirmada** na configuração da loja. Informe a referência única do comprovante, o código do cliente, o subtotal dos produtos e o desconto em reais quando o cliente tiver autorizado e usado pontos na compra. Se uma tentativa falhar, use a mesma referência para confirmar o registro sem duplicar pontos.

Na demonstração, configure o Café da Esquina em **Administração** e confira o percentual na página da loja na mesma aba.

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
