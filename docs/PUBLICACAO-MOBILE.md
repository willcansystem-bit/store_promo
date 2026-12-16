# Publicação móvel do StorePromo

Este repositório contém os projetos Android e iOS do Capacitor. A interface compilada é incluída no aplicativo. Catálogo, login e checkout conectado usam o Supabase e o servidor StorePromo hospedados.

## Onde paramos em 10/12/2026

A primeira publicação será na **Google Play** e na **App Store**. O identificador `com.storepromo.app` é provisório e precisa ser confirmado antes do primeiro envio.

- [APK Android de demonstração](../dist/mobile/StorePromo-demo-android.apk). Pode ser instalado para teste. A assinatura de depuração foi verificada.
- [AAB Android de demonstração](../dist/mobile/StorePromo-demo-android-sem-assinatura.aab). Compilado com alvo API 36. Para envio, falta gerar a versão de produção com a chave de upload.
- [Projeto iOS](../ios/App/App.xcodeproj/project.pbxproj) e [opções de exportação](../ios/ExportOptions.plist). O projeto foi sincronizado. Falta arquivar e assinar em um Mac com Xcode e a equipe do Apple Developer.

Os arquivos em `dist/mobile/` são locais e ficam fora do Git. Os comandos deste guia permitem recriá-los.

Passaram 117 testes, TypeScript e os builds web e móvel. A vitrine e a lista de lojas abriram no Chrome a partir dos arquivos empacotados.

## Próximos passos

1. **Testar em um Android real.** Instalar o [APK de demonstração](../dist/mobile/StorePromo-demo-android.apk) e conferir a vitrine, a navegação e a compra simulada.
2. **Verificar as contas de publicação em paralelo.** Confirmar a empresa, o D‑U‑N‑S, o acesso ao Play Console e ao Apple Developer. Definir se `com.storepromo.app` será o identificador definitivo.
3. **Preparar o ambiente conectado.** Disponibilizar o servidor em HTTPS, configurar o retorno do Google no Supabase e validar com uma conta real o percurso do login até um pedido de teste.
4. **Preparar a revisão das lojas.** Publicar a política de privacidade, implementar a exclusão de conta e oferecer no iOS uma opção de login equivalente ao Google.
5. **Assinar e distribuir para teste.** Gerar o AAB de produção para o teste interno na Google Play. Arquivar e assinar o app iOS em um Mac com Xcode para o TestFlight.

**Teste local do APK em 10/12/2026.** No emulador Android 36, a vitrine abriu sem rolagem horizontal em 390 px. A loja favoritada persistiu após recarregar. O cadastro fictício retornou ao produto e o histórico registrou dois pedidos simulados, por Pix e cartão, sem requisições de pagamento. O teste em aparelho físico permanece pendente.

## Configurar a compilação

- Instale as dependências do repositório pelo `bun.lock` com Node.js 22 ou posterior.
- Confirme o identificador **com.storepromo.app** antes de cadastrar qualquer versão nas lojas. Foi escolhido para esta preparação. Se o identificador definitivo mudar, atualize `capacitor.config.json`, `android/app/build.gradle`, o pacote de `MainActivity.java`, o Bundle ID no Xcode e o esquema em `src/lib/storepromo-mobile.ts`.
- Para uma versão conectada, defina em `.env.mobile.local` somente as variáveis públicas do StorePromo. Use a URL pública e a chave publicável do Supabase. O app deriva a URL de checkout do projeto. As chaves privadas e os tokens de pagamento ficam no Supabase.

```dotenv
VITE_STOREPROMO_SUPABASE_URL=
VITE_STOREPROMO_SUPABASE_PUBLISHABLE_KEY=
```

Sem as variáveis do Supabase, o pacote de teste abre a demonstração. Para o Google no app nativo, habilite o provedor no Supabase e adicione aos endereços de redirecionamento `com.storepromo.app://auth/conta`, `com.storepromo.app://auth/vender` e `com.storepromo.app://auth/admin`. Teste entrada, cancelamento e retorno com app aberto e fechado.

## Checkout no Supabase

O app chama `/functions/v1/storepromo-checkout` no projeto configurado na compilação. O checkout móvel dispensa o servidor web. O endpoint Node em `/api/storepromo/checkout` continua disponível para a versão web.

1. Confira o projeto StorePromo antes de publicar. A função em `supabase/functions/storepromo-checkout` reutiliza os módulos de servidor em `src/lib`. Execute `deno test --config supabase/functions/storepromo-checkout/deno.json supabase/functions/storepromo-checkout/handler_test.ts` na raiz.
   Para o editor do painel, execute `npm.cmd run checkout:edge` na raiz com as dependências instaladas e use o conteúdo de `dist/edge/storepromo-checkout/index.ts`. O arquivo reúne a função e os módulos compartilhados sem incluir o ambiente local.
2. A configuração `verify_jwt = false` é exclusiva dessa função. O próprio código exige sessão via `auth.getUser` nas compras e no histórico. A assinatura do webhook é validada antes de consultar a order no Mercado Pago.
3. Em Edge Functions → Secrets, configure `STOREPROMO_CHECKOUT_STORE_ID`, `STOREPROMO_MERCADO_PAGO_SELLER_ID`, `STOREPROMO_MERCADO_PAGO_ACCESS_TOKEN` e `STOREPROMO_MERCADO_PAGO_WEBHOOK_SECRET`. Use credenciais de teste na homologação. A função usa `SUPABASE_URL` e a chave default de `SUPABASE_SECRET_KEYS` do ambiente. Se necessário, configure `STOREPROMO_CHECKOUT_SUPABASE_KEY` apenas nos segredos da função. Sem configuração completa a consulta pública retorna `{"storeId":null}`.
4. Configure o evento de order no Mercado Pago com a URL `https://ktpdyrzndjirifynfsep.supabase.co/functions/v1/storepromo-checkout/webhook`. O retorno HTTPS em `/functions/v1/storepromo-checkout/retorno` redireciona para `com.storepromo.app://auth/conta?pagamento=retorno`. O app abre Meus pedidos e consulta o estado do pagamento. O redirecionamento não confirma a compra.
5. Execute `npm.cmd run checkout:edge:check` após publicar e novamente após configurar os segredos. A verificação usa apenas GET e OPTIONS, sem criar pedidos. Com pagamentos desativados, espera a resposta de indisponibilidade do webhook (503). Com a loja piloto identificada pelo `STOREPROMO_CHECKOUT_STORE_ID` local, espera a recusa do GET (405). O teste confere o redirecionamento sem abrir o app.
6. Gere e instale uma nova versão conectada. Teste a volta ao app aberto e fechado, notificações repetidas, recusa de assinatura inválida e atualização do estoque com contas de teste.

## Google Play

Use JDK 21, Android SDK 36 e Build Tools 36. Em PowerShell, na raiz do projeto, sincronize a interface e gere o pacote:

```powershell
npm.cmd run mobile:sync:android
Push-Location android
.\gradlew.bat :app:bundleRelease
Pop-Location
```

O arquivo é `android/app/build/outputs/bundle/release/app-release.aab`. Sem uma chave de upload configurada, ele é **sem assinatura**, para inspeção local. Para assinar, configure no ambiente de build `STOREPROMO_ANDROID_KEYSTORE` com o caminho absoluto da chave de upload, `STOREPROMO_ANDROID_KEY_ALIAS`, `STOREPROMO_ANDROID_STORE_PASSWORD` e `STOREPROMO_ANDROID_KEY_PASSWORD`. Depois gere o AAB novamente e verifique a assinatura com `jarsigner -verify`. Para instalar um APK de teste, use `gradlew.bat :app:assembleDebug`.

O ícone de 512 × 512 px para a ficha da Google Play fica em [mobile/play-store-icon.png](../mobile/play-store-icon.png). Confirme o código da versão em `android/app/build.gradle` antes de enviar cada atualização.

## App Store

Em um Mac com Xcode 26 ou posterior, instale as dependências, configure a mesma origem de homologação e sincronize o projeto:

```bash
npm run mobile:sync:ios
open ios/App/App.xcodeproj
```

No alvo **App**, selecione a equipe Apple em **Signing & Capabilities** e vincule o Bundle ID ao registro no App Store Connect. Arquive pelo menu **Product → Archive** e use **Distribute App** para TestFlight/App Store Connect. A configuração [ExportOptions.plist](../ios/ExportOptions.plist) permite exportar um arquivo para upload com `xcodebuild -exportArchive` após gerar o archive assinado.

## Privacidade e solicitações de exclusão

As páginas `/privacidade` e `/excluir-conta` já existem. Configure `VITE_STOREPROMO_PRIVACY_EMAIL` com o e-mail público real, confirme a identidade da empresa, as regras de retenção e o prazo de tratamento antes de publicar o texto como política definitiva.

O app registra a solicitação de exclusão para a conta autenticada na tabela `storepromo_account_deletion_requests`. A conta permanece ativa até o processamento. A equipe autorizada pode consultar a fila em um ambiente protegido. A migração [202612100001_storepromo_account_deletion_requests.sql](../supabase/migrations/202612100001_storepromo_account_deletion_requests.sql) foi validada localmente e aguarda aplicação e homologação no Supabase do StorePromo.

Antes de habilitar esse fluxo ao público, defina quem recebe a fila, o prazo e como comunicar a conclusão. Homologue o tratamento em uma conta de teste com e sem pedidos ou loja própria. Confira os vínculos com lojas, pedidos, pagamentos e outros serviços antes de remover a identidade de autenticação.

## Antes de enviar à revisão

- Confirmar em aparelhos reais login, retorno ao app, checkout HTTPS, retirada ou entrega e histórico do pedido.
- Na App Store, oferecer login equivalente ao Google que cumpra a regra 4.8 e implementar a exclusão de conta dentro do app. Na Google Play, disponibilizar também um endereço web para solicitar a exclusão.
- Completar a ficha das lojas, os dados de privacidade, a classificação etária, as capturas e o acesso para revisão. Confirmar a assinatura e subir primeiro para teste interno ou TestFlight.

[Requisitos da Google Play](https://support.google.com/googleplay/android-developer/answer/11926878) · [Requisitos de SDK da Apple](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a/) · [Regras de revisão da Apple](https://developer.apple.com/app-store/review/guidelines/)
