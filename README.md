# StorePromo

O StorePromo é um marketplace de lojas locais.

- Compradores acessam a vitrine em `/`, a lista em `/lojas` e a conta em `/conta`.
- Lojistas gerenciam a loja e os produtos em `/vender`.
- Administradores revisam cadastros em `/admin`.

## Rodar o StorePromo no Windows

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

Após entrar na área do comprador, complete o nome e o endereço em **Minha conta**. O cadastro fica vinculado à conta e é exigido pelo servidor antes de abrir um pagamento real. Aplique a [migração do cadastro do comprador](supabase/migrations/202612080003_storepromo_buyer_profiles.sql) no Supabase antes de homologar esse fluxo.

Na demonstração, abra **Minha conta**, use os dados de exemplo e salve. No perfil do **Café da Esquina**, abra **Simular compra**, escolha uma variante, informe quem vai retirar e sugira uma data e um horário futuros ou escolha a entrega. Selecione Pix ou cartão de teste e confirme. **Meus pedidos de teste** guarda o pedido na sessão da aba. A simulação usa o cadastro fictício salvo e funciona sem cobrança, reserva de estoque ou chamadas ao Mercado Pago.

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


## Login do comprador

Em **Minha conta**, o comprador pode entrar com Google ou escolher **Entrar com e-mail**. O cadastro por e-mail exige confirmação. Em **Esqueci minha senha**, o comprador solicita um link para definir uma nova senha. Abra o link de confirmação ou recuperação no mesmo navegador ou aparelho em que iniciou o fluxo.

No Supabase do StorePromo, mantenha **Email** e **Confirm email** habilitados. Em **Authentication → URL Configuration**, inclua os retornos de confirmação e recuperação abaixo. Repita os caminhos para o domínio HTTPS publicado e para o app instalado, se aplicável.

- `http://127.0.0.1:5186/conta?email=confirmar`
- `http://127.0.0.1:5186/conta?email=recuperar`
- `com.storepromo.app://auth/conta?email=confirmar`
- `com.storepromo.app://auth/conta?email=recuperar`

Se o projeto usar modelos de e-mail personalizados, mantenha o link de confirmação ou recuperação gerado pelo Supabase. Configure [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp) para o envio de e-mails a compradores e teste confirmação, nova senha e nova entrada com um endereço controlado.

Para corrigir o nome exibido no login Google, confira o Client ID configurado no provedor **Google** do Supabase do StorePromo. No projeto correspondente, abra **Google Auth Platform → Branding** e configure o nome **StorePromo**. Se o Client ID pertencer a um projeto compartilhado com outro aplicativo, use um cliente no projeto Google dedicado ao StorePromo e mantenha o callback do Supabase do StorePromo. Valide a marca na tela de consentimento com uma conta de teste. [Configuração da marca no Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).


## Pagamento por Pix ou cartão

O piloto usa o [Checkout Pro via Orders do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/create-order) para compra direta ou pagamento conjunto de até 20 itens da mesma loja. O carrinho permite combinar entrega e retirada. O valor cobrado inclui apenas os produtos. Combine eventual custo de entrega com a loja. A compra conjunta requer a [migração do carrinho](supabase/migrations/202612140002_storepromo_cart_payment.sql) após a de retirada. O titular da conta Mercado Pago deve ser o recebedor da loja piloto. O pagamento com cartão é em uma parcela. A vitrine mostra o botão em produtos com estoque na página dessa loja.

Para Android e iOS, siga o [checkout móvel no Supabase](docs/PUBLICACAO-MOBILE.md#checkout-no-supabase). As instruções de servidor Node abaixo se aplicam à versão web.

Para verificar a configuração local no PowerShell, execute na raiz do repositório com Node.js 22.23 ou posterior.

```powershell
npm.cmd run checkout:check
```

O comando lê as variáveis do processo e do arquivo local `.env.local`, lista campos ausentes ou inválidos e consulta a loja piloto e os produtos disponíveis com a chave pública. O código de saída 1 indica pendências. O diagnóstico não faz cobranças, reservas nem autenticação no Mercado Pago. O resultado positivo ainda exige testar as credenciais, o webhook e o retorno no ambiente publicado.

Sem uma URL HTTPS pública e uma aplicação de teste no Mercado Pago, use a demonstração local. Para homologar, publique o servidor Node em um endereço HTTPS estável. Pode ser o endereço fornecido pela hospedagem. Configure os segredos diretamente no servidor e mantenha-os fora do Git.

1. Aplique a [migração do checkout](supabase/migrations/202612070003_storepromo_checkout.sql) no Supabase do StorePromo, depois das migrações de catálogo, localização, ofertas e variantes.
2. Configure no servidor o domínio público HTTPS em `STOREPROMO_CHECKOUT_ORIGIN`, o UUID da loja aprovada em `STOREPROMO_CHECKOUT_STORE_ID` e uma chave secreta do Supabase StorePromo em `STOREPROMO_CHECKOUT_SUPABASE_KEY`. A URL pública do Supabase deve ser a mesma do build. No servidor Node, carregue o arquivo de ambiente local com `node --env-file=.env.local .output/server/index.mjs` ou configure as variáveis no provedor de hospedagem.
3. Na aplicação vinculada à conta recebedora da loja, selecione **Teste → Credenciais**. Configure `STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN` com o Access Token de teste e `STOREPROMO_MERCADO_PAGO_SELLER_ID` com o ID do vendedor correspondente ao ambiente escolhido. Os dois ficam apenas na configuração do servidor. [Credenciais do Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/resources/credentials).
4. Em **Configuração de Webhooks**, selecione **Teste**, cadastre `https://SEU-DOMINIO/api/storepromo/mercadopago/webhook` e escolha o evento **Order (Mercado Pago)**. Salve a assinatura em `STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET` no servidor e cadastre o domínio HTTPS de retorno do Google no Supabase para `/conta`. [Webhooks do Checkout Pro](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/notifications).
5. Antes de habilitar produção, faça uma compra por cartão e outra por Pix com contas de teste disponíveis para essa integração. Acompanhe o status em **Minha conta → Meus pedidos**. Confira o número do pedido com a referência externa no Mercado Pago antes da retirada. Revise pagamentos estornados, contestados ou recebidos depois do fim da reserva no painel do provedor antes de liberar o produto.

Cada pedido guarda o preço do catálogo e reserva o estoque por até 24 horas e 10 minutos. A janela inclui a tolerância para criar a order do Mercado Pago, que é válida por 24 horas. O retorno do navegador mostra **Meus pedidos**. A confirmação depende do webhook assinado e da consulta do valor, moeda e recebedor no Mercado Pago. O custo de entrega é combinado com a loja. Split, cupons e pontos seguem pendentes no checkout conectado.

## Mídia dos anúncios

Na área do lojista, selecione uma foto JPG, PNG ou WebP ou um vídeo MP4, MOV ou WebM de até oito segundos. A mesma opção fica em **Editar mídia** para anúncios existentes. O app gera a foto ou capa antes do envio, com até 720 px no lado maior e 220 KiB. O vídeo é compactado sem áudio, com até 480 px no lado maior e 640 KiB.

Os arquivos ficam no Supabase Storage. A vitrine usa a foto ou capa e solicita o vídeo somente depois de **Assistir vídeo**. Para liberar o envio e a troca de mídia, aplique a [migração de mídia dos anúncios](supabase/migrations/202612110003_storepromo_product_media.sql) após as migrações anteriores e confira o fluxo com um lojista e um visitante.

## Carrinho, pedidos e mensagens

O carrinho guarda os itens deste comprador no aparelho e os agrupa por loja. É possível selecionar cada produto, uma loja inteira ou todos os itens disponíveis, editar quantidades e opções e revisar apenas os selecionados. O pagamento pode reunir até 20 itens da mesma loja habilitada, com escolha de entrega ou retirada por item. Ao escolher entrega, o comprador pode usar o endereço cadastrado ou informar outro para aquele pedido. A cidade selecionada na vitrine filtra as ofertas e pode ser alterada a qualquer momento.

Para homologar no Supabase, aplique as migrações de [pedidos e vendas](supabase/migrations/202612110001_storepromo_order_experience.sql) e [mensagens privadas](supabase/migrations/202612110002_storepromo_product_messages.sql) após as migrações anteriores. Verifique a publicação `supabase_realtime` nas tabelas de pedidos e conversas. Um pagamento confirmado entra na contagem de unidades vendidas. A loja muda as etapas em **Pedidos da loja**, o comprador acompanha em **Meus pedidos** e ambos podem conversar pelo ícone de **Mensagens**.

## Clube de Fidelidade

Depois das migrações do catálogo, aplique a [migração da fidelidade](supabase/migrations/202612070002_storepromo_loyalty.sql) no Supabase do StorePromo.

1. Como Administrador principal, abra **Administração → Lojas → Aprovadas → Configurar loja**. Em **Clube de Fidelidade**, salve o percentual de acúmulo de 0% a 10%. Use 0% para pausar novos pontos. Os pontos já acumulados podem ser usados em lojas aprovadas.
2. O comprador entra em **Minha conta** para obter seu código e consultar o saldo por loja. Uma compra de R$ 100,00 em produtos com regra de 5% gera 500 pontos, que valem R$ 5,00 em uma compra futura na mesma loja. O cálculo usa o valor pago pelos produtos após o resgate, sem frete.
3. Enquanto o checkout integrado está pendente, o Administrador principal usa **Registrar compra confirmada** na configuração da loja. Informe a referência única do comprovante, o código do cliente, o subtotal dos produtos e o desconto em reais quando o cliente tiver autorizado e usado pontos na compra. Se uma tentativa falhar, use a mesma referência para confirmar o registro sem duplicar pontos.

Na demonstração, configure o Café da Esquina em **Administração** e confira o percentual na página da loja na mesma aba.

## Validar alterações

```powershell
npm.cmd exec --yes --package=bun@1.4.5 -- bun run test
npm.cmd exec --yes --package=bun@1.4.5 -- bun run test:database
npm.cmd exec --yes --package=bun@1.4.5 -- bun run tsc --noEmit
npm.cmd exec --yes --package=bun@1.4.5 -- bun run build
```

Acompanhe as verificações e pendências no [checklist do StorePromo](docs/CHECKLIST.md).
