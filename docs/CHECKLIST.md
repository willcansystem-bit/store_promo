# Checklist do StorePromo

## Marketplace de lojas locais

- [x] Corrigir o procedimento de inicialização da demonstração no Windows. Em 10/12/2026, a cópia local com caminho completo instalou 445 dependências pelo bun.lock, incluindo Nitro. A vitrine, o perfil Café da Esquina e Minha conta responderam HTTP 200 na porta 5197.

- [x] Abrir Minha conta do comprador após o login, sem aguardar a consulta de função administrativa, e identificar a indisponibilidade do formulário de nome e endereço. Em 09/12/2026, passaram TypeScript e 102 testes de interface. O Chrome com Supabase simulado mostrou a conta ativa e Favoritos enquanto a consulta administrativa estava pendente. A aprovação continua reservada às lojas.

- [x] Simplificar o topo de Lojas Locais e manter Venda no StorePromo em destaque. Em 09/12/2026, passaram TypeScript e 101 testes de interface. O Chrome em 344 px verificou os dois temas, a busca em largura total, os atalhos Ver lojas e Favoritos, os filtros recolhidos que conservam a seleção e o acesso à área do lojista pelo aviso.

- [x] Permitir ao lojista trocar a foto do perfil da loja e exibi-la no perfil público e na lista de lojas. Em 09/12/2026, passaram TypeScript, 101 testes de interface e 35 testes de banco. O Chrome com Supabase simulado confirmou upload, atualização do perfil, remoção da foto anterior e exibição pública. O banco descartável confirmou que outras contas não podem gravar ou remover a foto e que a foto em uso fica protegida contra remoção.
- [ ] Aplicar a [migração de foto da loja](../supabase/migrations/202612090005_storepromo_store_avatar.sql) no Supabase do StorePromo e testar o upload com uma loja real. Em 10/12/2026, a API retornou `42703` para `avatar_path`.

- [x] Mover o convite Tem uma loja? para o topo de Lojas Locais, acima do destaque da vitrine, e tornar o cartão inteiro um link para a área do lojista. Em 09/12/2026, passaram TypeScript e 17 testes da vitrine. O Chrome confirmou a posição e o clique em 320 px nos temas claro e escuro.

- [x] Permitir data e hora opcionais para encerrar a promoção no horário de Brasília. Em 09/12/2026, passaram TypeScript, 97 testes de interface e 34 testes de banco. Os 19 testes direcionados passaram após o ajuste final do formulário. O Chrome, com oferta simulada, confirmou que o selo sumiu e a vitrine voltou ao preço normal sem recarregar, mantendo o produto ativo. A aba Promo retirou a oferta vencida. O banco confirmou preço normal para novas reservas e conservação do preço das reservas anteriores.
- [ ] Aplicar a [migração de expiração de promoções](../supabase/migrations/202612090004_storepromo_promotion_expiry.sql) no Supabase do StorePromo e verificar uma promoção real com prazo. Em 10/12/2026, a API retornou `42703` para `promotion_expires_at`.

- [x] Exibir em Favoritos as contas Google que o comprador escolheu lembrar em Minha conta. Em 10/12/2026, os 117 testes confirmaram consentimento, remoção e seleção da conta nas duas coleções. O Chrome em 344 px confirmou a posição da lista e a entrega ao Google da sugestão de conta com e-mail fictício. A conclusão com uma conta real segue pendente.

- [x] Reunir lojas e produtos salvos na página Favoritos, com duas coleções e um único atalho em Minha conta. Em 09/12/2026, passaram TypeScript e 95 testes de interface. O Chrome em 320 px confirmou o destaque da coleção ativa, a separação entre uma loja e um produto favoritados e a persistência após recarregar.

- [x] Usar apenas Indicação no selo do feed Promo e Limpar preferência na ação. Em 09/12/2026, passaram TypeScript e 10 testes de catálogo, incluindo a ordenação por categoria e o retorno à ordem padrão ao limpar a preferência. A prévia respondeu HTTP 200 e mostrou o selo atualizado.

- [x] Separar as curtidas dos favoritos. Na Promo, o coração exibe a contagem e a bandeirinha adiciona aos Produtos favoritos. Na vitrine e na lista de lojas, Favoritar usa a bandeirinha nas cores do tema. Em 09/12/2026, passaram TypeScript, 95 testes de interface e 33 testes de banco. No Chrome em 344 px e tema escuro, o total foi de 0 a 1 e voltou a 0 sem remover o favorito. O favorito persistiu após recarregar e apareceu na lista. O banco descartável comprovou a soma entre contas, a remoção da própria curtida e o bloqueio de duplicatas.
- [x] Confirmar a disponibilidade da [migração de curtidas de produtos](../supabase/migrations/202612090003_storepromo_product_likes.sql) no Supabase do StorePromo. Em 10/12/2026, a função pública de contagem respondeu HTTP 200 e retornou a contagem de Velas Brancas.
- [ ] Homologar a inclusão, remoção e atualização do contador de curtidas com contas reais.

- [x] Adicionar coração aos cartões da vitrine e botão Favoritos ao lado da busca, com página Produtos favoritos acessível também em Minha conta. Em 09/12/2026, passaram TypeScript, 94 testes de interface e 32 testes de banco. No Chrome em 344 px, o coração salvou sem abrir o cartão, o produto permaneceu após recarregar e pôde ser removido. Na prévia conectada, o coração abriu o pop-up de login para visitantes. O banco descartável confirmou isolamento e restrição a produtos publicados em lojas aprovadas.
- [x] Confirmar a disponibilidade da tabela criada pela [migração de produtos favoritos](../supabase/migrations/202612090002_storepromo_product_favorites.sql) no Supabase do StorePromo. Em 10/12/2026, a API retornou HTTP 401 com código `42501` para uma consulta sem sessão.
- [ ] Conferir a inclusão e a remoção de produtos favoritos com contas reais.

- [x] Criar Lojas favoritas com coração na lista e no perfil, acesso pela lista e por Minha conta e armazenamento por conta. Em 09/12/2026, passaram TypeScript, 93 testes de interface e 31 testes de banco. O Chrome confirmou inclusão, persistência após recarregar e remoção na prévia demonstrativa, além do acesso ao pop-up de login na prévia conectada. O banco descartável confirmou isolamento entre compradores e restrição a lojas aprovadas.
- [x] Aplicar a [migração de lojas favoritas](../supabase/migrations/202612090001_storepromo_store_favorites.sql) no Supabase do StorePromo. Em 09/12/2026, o usuário confirmou que conseguiu favoritar uma loja. A API do destino retornou HTTP 401 com código `42501` sem sessão, confirmando que a tabela existe e o acesso anônimo é recusado.
- [ ] Conferir a remoção e a sincronização de lojas favoritas entre dispositivos com uma conta real.

- [x] Concentrar o acesso à lista de lojas em Lojas Locais, com o botão Ver lojas no topo e três atalhos no menu. Em 09/12/2026, passaram TypeScript e 24 testes de interface. O Chrome confirmou o percurso da vitrine para a lista e o perfil de uma loja, com Lojas Locais em destaque e retorno à vitrine, nas prévias conectada e demonstrativa.

- [x] Verificar o pop-up de login na prévia conectada. Em 09/12/2026, o Chrome confirmou que Conta abre o pop-up sobre a vitrine na porta 5186, que Entrar com Google está habilitado e que o Supabase redireciona para accounts.google.com com retorno para a rota Conta. Em 10/12/2026, a prévia conectada foi reativada na porta 5186. O Chrome confirmou o botão habilitado e o redirecionamento do Supabase para accounts.google.com com retorno para /conta. A conclusão do login com uma conta real segue pendente.

- [x] Usar a largura e a altura do diálogo do StorePromo como dimensões externas da janela do Google. Em 10/12/2026, o Chrome em uma área de 344 × 640 px mediu 312 × 319 px no diálogo e na janela do Google, mantendo a vitrine aberta. Na prévia incorporada simulada, ambos mediram 357 × 318 px. Passaram 113 testes.

- [x] Conter a abertura do login com Google na prévia compacta. Em 10/12/2026, o Chrome em 344 px chegou ao Google na mesma aba, sem criar outra janela. Em 900 px, a janela solicitou 406 px de largura centralizados sobre a vitrine de 430 px. Na simulação de uma prévia incorporada, o diálogo manteve a página aberta e mostrou o atalho para abrir o StorePromo no navegador. TypeScript e 112 testes passaram.

- [x] Centralizar e limitar o tamanho da janela do Google à área disponível do app. Em 10/12/2026, o Chrome confirmou largura solicitada de 366 px e altura de 640 px em uma área de 390 × 720 px, com a vitrine preservada na aba original. A página do Google respondeu com X-Frame-Options: DENY.
- [ ] Conferir o cliente OAuth associado ao Supabase do StorePromo e configurar a marca StorePromo no Google Auth Platform. Em 10/12/2026, a tela apresentada pelo usuário ainda mostrava Giro+.

- [x] Abrir a tela do Google em uma janela separada ao clicar em Entrar com Google. Em 10/12/2026, o Chrome confirmou que a janela chegou ao Google enquanto a vitrine permaneceu aberta na porta 5186. O teste de interface verificou a abertura e a possibilidade de tentar novamente após fechar a janela. Com pop-ups bloqueados, continua disponível a entrada na mesma aba. O retorno com conta real segue pendente.

- [x] Permitir navegação pública e abrir o pop-up de login com Google apenas em Conta, compra, curtida e comentários. Em 09/12/2026, passaram TypeScript e 92 testes de interface. Em 344 px, o Chrome confirmou a saída para a vitrine, a navegação até Promo, os quatro gatilhos, o fechamento sem sair da página e o acesso direto a Conta com o pop-up sobre a vitrine. A homologação com uma conta Google real segue pendente.

- [x] Encerrar a sessão ao clicar em Sair e abrir Minha conta para interações de visitantes no StorePromo. Em 09/12/2026, passaram TypeScript, a suíte de 90 testes de interface e os 21 testes direcionados após acrescentar dois casos de sessão simulada. O Chrome confirmou a saída demonstrativa, a persistência após recarregar, o retorno ao login ao clicar na vitrine, na Promo, nas lojas, na área do lojista e na administração, e a reentrada na demonstração. A homologação do Google com conta real segue pendente.

- [x] Colocar Promo na primeira posição e renomear Início para Lojas Locais na segunda posição. Em 09/12/2026, passaram 24 testes de navegação e catálogo. O Chrome confirmou a ordem, os destinos e a exibição em uma linha em 320, 390 e 1280 px.

- [x] Exibir Sair no topo de Minha conta. Em 09/12/2026, passaram TypeScript e 35 testes de interface. O Chrome verificou a visibilidade em 390 px e o retorno para o Início na demonstração. A verificação com sessão real segue na homologação de autenticação.

- [x] Exibir na aba Promo apenas produtos elegíveis com desconto ou selo de promoção vigente, inclusive nas recomendações do Jarvis. Em 09/12/2026, passaram TypeScript e 90 testes de interface, incluindo exclusão de itens esgotados, de preço normal e de selos vencidos, além do aviso sem ofertas. A prévia mostrou apenas o café com desconto na Promo e manteve o item de preço normal no Início.

- [x] Criar um rodapé opaco para a barra inferior do comprador. Em 09/12/2026, o Chrome confirmou que a faixa cobre a borda inferior da vitrine em 344, 390 e 1280 px, nos temas claro e escuro, e que o link final fica acessível ao rolar. A Promo manteve a barra flutuante e as margens de 8 px.

- [x] Expandir o cartão da Promo para ocupar as faixas vazias no topo e acima do menu. Em 09/12/2026, o Chrome confirmou apenas 8 px de margem em cada faixa nas larguras de 320, 390 e 1280 px, com a foto inteira, o botão acima do menu e sem rolagem horizontal.

- [x] Renomear For You para Promo, redirecionar `/for-you` para `/promo` e compactar a navegação inferior do comprador e os cartões do feed. Em 09/12/2026, passaram TypeScript e 89 testes de interface. A prévia demonstrativa respondeu HTTP 200 em `/` e `/promo` e redirecionou `/for-you` com HTTP 307. No Chrome em 320, 390 e 1280 px, a barra mediu 50 px, os links mantiveram 44 px de altura e o botão de compra ficou acima da navegação, sem rolagem horizontal.

- [x] Preparar o commit `subindo jarvis e ajustes` em 08/12/2026. Revisados os arquivos pendentes e os commits locais. `git diff --check origin/main` passou, e a lista de arquivos ficou sem configurações locais ou dependências instaladas.

- [x] Mostrar indicações do Jarvis somente no For You e até 20 publicações em ordem decrescente de publicação no Início. Em 08/12/2026, passaram TypeScript, 89 testes de interface e 30 testes de banco. Os testes confirmaram a consulta automática a cada 30 segundos com a página ativa, a entrada de um item novo, a republicação e a exclusão de rascunhos da consulta pública. As duas rotas responderam HTTP 200 na prévia.
- [ ] Aplicar a [migração da data de publicação](../supabase/migrations/202612080004_storepromo_product_publication.sql) no Supabase conectado e homologar uma publicação real na primeira posição do Início. Em 10/12/2026, a API retornou `42703` para `published_at`.

- [x] Mostrar no painel do lojista quando um produto ativo aguarda a aprovação da loja ou pertence a uma loja suspensa. Em 09/12/2026, passaram TypeScript e 110 testes de interface, incluindo os estados aprovada, pendente, suspensa e produto em rascunho.
- [x] Verificar a publicação de Velas Brancas, da loja Gus. Em 09/12/2026, o responsável confirmou que o produto apareceu na vitrine. Em 10/12/2026, uma consulta pública ao Supabase retornou HTTP 200 com Velas Brancas associado à Gus, com a loja aprovada.

- [x] Suavizar a tipografia e os botões do StorePromo, com pesos menores, botões arredondados e ícones de traço fino na navegação e no For You. Em 08/12/2026, passaram TypeScript e 88 testes. A prévia serviu os estilos e ícones atualizados, e o CSS manteve áreas de toque de pelo menos 44 px nos controles principais.

- [x] Aplicar azul-marinho na navegação, fundo claro e cartões brancos no tema padrão, e laranja queimado nas ações de compra. Em 08/12/2026, passaram TypeScript e 88 testes. A prévia serviu o botão de compra do For You e a nova folha de estilo. O contraste calculado entre o texto branco e o botão laranja foi de 5,77:1.

- [x] Ajustar os cartões do For You com bordas, foto inteira, curtida e comentários locais, compartilhamento e link direto de compra. Em 08/12/2026, passaram TypeScript, 88 testes e a verificação da rota e do CSS na prévia. O teste específico conferiu o registro local, o link para compartilhar manualmente e a exibição do botão de compra.
- [ ] Homologar o enquadramento das fotos e os controles do For You em tela de celular, incluindo o compartilhamento nativo.

- [x] Exibir todos os produtos publicados no For You, em cartões com altura de tela e encaixe durante a rolagem vertical. Em 08/12/2026, passaram TypeScript e 88 testes. A prévia respondeu HTTP 200 com três produtos, menu inferior e CSS de encaixe. O teste conferiu produtos em promoção, com preço normal e esgotados.
- [ ] Conferir o gesto de deslizar e o encaixe do feed For You em um celular físico.

- [x] Manter o layout móvel do StorePromo em telas grandes, com conteúdo centralizado de até 430 px, grades ajustadas à largura do app e menu inferior centralizado. Em 08/12/2026, passaram 88 testes e a prévia serviu a página For You e o CSS atualizado.
- [ ] Conferir visualmente o layout móvel fixo no navegador e em um celular físico. Em 08/12/2026, a inspeção automatizada do navegador ficou sem resultado.

- [x] Adicionar a página For You ao menu do comprador, com rolagem vertical e promoções agrupadas por loja. Em 08/12/2026, passaram TypeScript, 88 testes e o build demonstrativo. O teste conferiu duas lojas, ofertas disponíveis e a exclusão de itens esgotados, sem desconto ou com selo vencido. A rota `/for-you` respondeu HTTP 200 com o menu ativo e o link para o produto na prévia.

- [x] Recomendar produtos na seção Para você com Jarvis. Em 08/12/2026, passaram TypeScript, 87 testes de interface e integração simulada e o build demonstrativo. Os testes conferiram ofertas, preferência por categoria na sessão da aba, limpeza da preferência, produtos esgotados e uso da busca. A vitrine demonstrativa respondeu HTTP 200 na porta 5197 com a seção Jarvis.

- [x] Instalar as dependências no checkout local do StorePromo. Em 08/12/2026, Node.js 22.23.2 e Bun 1.4.5 instalaram 445 pacotes com `--frozen-lockfile`. Passaram TypeScript, 86 testes de interface e integração simulada, 29 testes de banco e o build demonstrativo.

Manter a navegação inferior e os cartões translúcidos do StorePromo com tema claro próprio e opção de tema escuro.

- [x] Aplicar o visual do Giro+ à vitrine, à lista de lojas e à área do lojista. Em 04/12/2026, TypeScript, build e 37 testes de interface passaram. O preview respondeu HTTP 200 nas quatro telas e serviu o CSS. O navegador integrado do VS Code exibiu a vitrine e os atalhos Início, Lojas e Lojista.
- [x] Reformular o StorePromo com fundo claro, painéis translúcidos, navegação flutuante e preços destacados na vitrine. Passaram TypeScript, 76 testes de interface e o build demonstrativo. Em 07/12/2026, o Chrome conferiu a vitrine em 390 e 1280 px, o preço acima da navegação no celular e a persistência do tema escuro após recarregar. A prévia também exibiu Lojas, o perfil público de uma loja, Minha conta, Área do lojista e Administração sem rolagem horizontal em 390 px.
- [x] Combinar cartões claros de catálogo com degradê azul para ofertas, preço em destaque e botões alinhados de acesso à loja. Em 07/12/2026, passaram TypeScript, 76 testes de interface e o build demonstrativo. O Chrome conferiu a grade em 390 e 1280 px, botões com área de toque de pelo menos 44 px, tema escuro e separação dos itens esgotados. As prévias do computador e da rede local passaram a servir o mesmo layout.
- [x] Aplicar o degradê de azul-marinho a turquesa ao fundo de todo o StorePromo e ajustar os textos que ficam sobre ele. Em 07/12/2026, passaram TypeScript, 76 testes de interface e o build demonstrativo. O Chrome conferiu o fundo, os títulos, os cartões e o modo escuro em 390 e 1280 px.
- [x] Intensificar a translucidez, o desfoque e o brilho das bordas nos cartões de produtos e na navegação inferior. Em 07/12/2026, o Chrome confirmou o efeito nos temas claro e escuro em 390 e 1280 px. Passaram TypeScript, 76 testes de interface e o build demonstrativo. As duas prévias receberam o CSS atualizado.
- [x] Deixar o vidro dos cartões e do menu mais transparente, com menos desfoque e contraste localizado nos textos e controles. Em 07/12/2026, o Chrome conferiu os dois temas em 390 e 1280 px. Passaram TypeScript, 76 testes de interface e o build demonstrativo.
- [ ] Conferir o novo visual em um celular físico. Em 07/12/2026, a prévia demonstrativa foi disponibilizada na interface de rede local. O endereço respondeu no computador, exibiu a vitrine atual e confirmou o checkout desativado. O acesso a partir do aparelho segue pendente. Em 08/12/2026, as duas prévias foram reabertas. No computador, a vitrine demonstrativa e o CSS responderam nos endereços local e de rede.
- [x] Preparar a primeira versão do StorePromo para o GitHub. Em 04/12/2026, a cópia do índice sem configurações locais passou na instalação pelo lockfile, no TypeScript, no build, em 38 testes de interface e em 20 testes de banco.

- [x] Definir a proposta do marketplace e as regras iniciais de catálogo, checkout, entrega, retirada, promoções e comissão. Em 04/12/2026, a proposta foi revisada com base na estrutura atual de React, TanStack Start e Supabase e na documentação oficial de split dos provedores.
- [x] Disponibilizar a vitrine demonstrativa localmente na raiz, com busca, filtros de retirada e entrega e perfil público compartilhável. Em 04/12/2026, o preview local respondeu HTTP 200 nas rotas da vitrine, da loja e de `/vender` e entregou a imagem WebP. Os testes de interface conferiram busca, filtros combinados e a lista de produtos de cada loja.
- [x] Implementar a primeira versão do cadastro da loja e do catálogo de lojista, com link de acesso por e-mail, foto, descrição, preço, estoque e publicação. O banco descartável verificou cadastros pendentes, publicação, visibilidade de visitantes, isolamento entre contas e políticas de upload. O aplicativo anterior continua disponível em `/giro`. O TypeScript, o build de produção, 36 testes de interface e 20 testes de banco passaram.
- [x] Separar comprador (`/`, `/lojas`, `/conta`), lojista (`/vender`) e administração (`/admin`), com navegações próprias e o tema do Giro+. Em 04/12/2026, o preview verificou as rotas e a navegação. Os 38 testes de interface passaram.
- [x] Implementar aprovação, suspensão e reativação de lojas no painel administrativo, com registro da decisão. O PostgreSQL descartável confirmou que visitantes, compradores e lojistas comuns não podem revisar cadastros e que a suspensão remove a loja e os produtos da vitrine. A suíte de banco passou com 20 testes.
- [x] Implementar o painel administrativo com indicadores da vitrine, fila de lojas, equipe, permissões e regras de comissão por loja. O PostgreSQL descartável confirmou os limites de Administrador principal, Operações e Analista, a herança da regra padrão, a rejeição de edições antigas e os registros de alterações. Passaram 47 testes de interface e 21 de banco.
- [x] Editar a comissão da plataforma em Administração → Lojas → Configurar loja, digitando de 0% a 100% com até duas casas decimais. Em 08/12/2026, passaram TypeScript e os 78 testes de interface, incluindo 0%, decimais com vírgula e ponto, rejeição de valor acima de 100%, salvamento após confirmação e isolamento entre lojas. A prévia conectada serviu o campo atualizado.
- [x] Orientar o primeiro login com Google antes de atribuir uma função administrativa. Em 08/12/2026, a revisão confirmou que a função do banco exige e-mail confirmado. A interface passou a orientar o primeiro login e uma nova tentativa. Os 13 testes do painel passaram.
- [x] Exibir em Minha conta quando a administração ainda depende da migração do Supabase. Em 04/12/2026, cinco testes do painel passaram e o preview local serviu o novo aviso e o link para Administração.
- [x] Disponibilizar cinco lojas fictícias para validar os perfis na demonstração isolada em `http://127.0.0.1:5187`. Em 04/12/2026, o preview mostrou cinco lojas no painel e no seletor de lojista e três aprovadas na vitrine. O build, TypeScript e 49 testes de interface passaram, incluindo alternância de perfis, comissão padrão e aprovação na vitrine.
- [x] Recuperar a prévia do catálogo local quando as tabelas do Supabase estiverem indisponíveis. Em 04/12/2026, a API devolveu HTTP 404 com `PGRST205` para lojas e produtos. O Chrome confirmou o aviso demonstrativo, três produtos na vitrine, três lojas aprovadas no diretório e um produto no perfil Café da Esquina na porta 5186. TypeScript, build e 52 testes de interface passaram, incluindo a volta aos dados do Supabase após nova consulta.
- [x] Encaminhar administradores autenticados de `/conta` para `/admin` e manter compradores na própria área. A conta indicada na configuração local pode acessar o aviso de ativação enquanto o esquema ou a autorização estiverem pendentes. Em 04/12/2026, TypeScript, build e 58 testes de interface passaram, incluindo os três perfis administrativos, conta de comprador e bloqueio de controles durante a ativação. O Chrome confirmou as telas de comprador, administração e demonstração. O login administrativo real segue pendente porque a API remota ainda devolve `PGRST202`.
- [x] Aplicar as migrações do catálogo e do painel administrativo no Supabase do StorePromo. Em 04/12/2026, o responsável confirmou a execução pelo SQL Editor. A API respondeu HTTP 200 para lojas e produtos e HTTP 401 com código 42501 ao verificar a função administrativa sem sessão.
- [ ] Homologar o painel com sessões reais de Administrador principal, Operações e Analista.
- [x] Autorizar a conta administrativa indicada pelo responsável. Em 04/12/2026, o responsável confirmou o resultado `administrador_principal_configurado = true` no SQL Editor do StorePromo. A abertura do painel pela sessão Google permanece na homologação.
- [x] Configurar a conexão pública de homologação em `.env.local`. Em 04/12/2026, a autenticação com Google foi habilitada na prévia local e a API do Supabase passou a servir o catálogo após a instalação do esquema.
- [x] Implementar login com Google para comprador, lojista e administrador. Em 04/12/2026, o TypeScript, o build e 43 testes de interface passaram. Os testes do StorePromo verificaram as três URLs de retorno, o tratamento do provedor desativado e a recuperação depois de um cancelamento. As três áreas exibiram o botão no preview local.
- [x] Habilitar o provedor Google no Supabase do StorePromo. Em 04/12/2026, Auth confirmou Google ativo. Os três fluxos PKCE retornaram HTTP 302 para accounts.google.com, com o callback correto do Supabase e o retorno esperado de cada área.
- [x] Habilitar o botão Google na prévia conectada da porta 5186. Em 07/12/2026, o Chrome confirmou o botão habilitado em `/conta`, `/vender` e `/admin`. O clique em Minha conta abriu `accounts.google.com` e o Supabase retornou HTTP 302 com o callback esperado. A prévia demonstrativa da porta 5197 manteve o botão desativado. Em 08/12/2026, a prévia conectada foi reaberta na porta 5186. As três páginas responderam HTTP 200, e o Supabase retornou HTTP 302 para o Google nos três fluxos PKCE, com o callback esperado.
- [ ] Homologar o retorno autenticado do Google em `/conta`, `/vender` e `/admin` com contas reais. Em 07/12/2026, a API pública do StorePromo respondeu HTTP 200 para o catálogo e confirmou que o provedor Google está habilitado. O retorno com sessão real segue pendente.
- [ ] Aplicar as migrações do catálogo e da administração em um Supabase separado, autorizar a conta administrativa e homologar comprador, administrador e dois lojistas. Conferir retorno do Google, revisão pelo painel do StorePromo, upload HTTP e publicação em outra sessão.
- [ ] Preparar o ambiente de desenvolvimento do StorePromo com Supabase separado para homologação. Preservar o histórico do Git e as migrações do Giro+. Usar novas migrações e políticas de acesso por loja.
- [x] Detalhar a localização e o horário no cadastro e no perfil público da loja. Em 04/12/2026, passaram TypeScript, os dois builds, 60 testes de interface e 22 de banco. A migração foi testada após as três anteriores com loja preexistente, validação de endereço, edição restrita ao dono e visibilidade pública após aprovação. As duas prévias responderam HTTP 200 e o perfil de exemplo exibiu CEP e rota.
- [x] Preparar a atualização do StorePromo com login Google, painel administrativo, demonstração e localização para publicação. Em 04/12/2026, a revisão incluiu o código, a documentação, 60 testes de interface, 22 testes de banco e os builds conectado e demonstrativo. As configurações locais ficam fora do Git.
- [ ] Salvar e conferir a localização da loja real. Em 07/12/2026, a migração `202612040004_storepromo_store_location.sql` foi aplicada e a consulta de cidade respondeu HTTP 200.
- [ ] Criar cadastro, aprovação e página pública da loja, com endereço, horários e modalidades de atendimento. Verificar que uma loja só consegue editar os próprios dados e que a cobrança exige um recebedor aprovado.
- [x] Criar catálogo com fotos, descrição, preço, variantes e estoque. Adicionar busca, filtros de retirada e entrega e página compartilhável da loja. Em 07/12/2026, passaram TypeScript, 67 testes de interface, 24 de banco e o build demonstrativo. O banco descartável verificou estoque por opção, compatibilidade com produtos existentes, isolamento por loja e rejeição de edição desatualizada. A prévia respondeu HTTP 200 na vitrine, no perfil da loja e na área do lojista e exibiu a disponibilidade das opções no perfil.
- [x] Editar o horário da loja selecionando os dias da semana e as horas de abertura e fechamento. Em 08/12/2026, os testes de interface confirmaram o preenchimento, a reabertura de horários salvos e a preservação do texto de horários antigos. A prévia conectada serviu o formulário atualizado.
- [x] Cadastrar e editar produtos feitos sob pedido sem informar estoque. Em 08/12/2026, passaram 81 testes de interface, 27 de banco e TypeScript. A vitrine distingue esses produtos dos esgotados, e o banco mantém os nomes das variantes, protege reservas pendentes e recusa novas reservas de checkout para esses itens.
- [ ] Aplicar a [migração de produtos feitos sob pedido](../supabase/migrations/202612080001_storepromo_made_to_order.sql) no Supabase do StorePromo e homologar cadastro, edição e visibilidade numa loja real. Em 08/12/2026, o catálogo respondeu normalmente e a consulta de `made_to_order` retornou `42703`. A sessão da CLI não tem acesso ao projeto.
- [x] Facilitar a descoberta de ofertas na vitrine com categorias, filtro de ofertas, preço normal e promocional, esgotados separados e acesso ao cadastro de lojas. Em 04/12/2026, passaram TypeScript, os dois builds, 63 testes de interface e 23 de banco. As prévias responderam HTTP 200 e a demonstração exibiu categoria, desconto, esgotados e o acesso à área do lojista.
- [x] Marcar a promoção do dia no cadastro e na edição da oferta, com data e texto opcional de até 32 caracteres sobre a foto. Em 08/12/2026, passaram TypeScript, 83 testes de interface e 28 testes de banco. Foram verificados o selo padrão e personalizado, o horário de Brasília, a opção Só ofertas, a remoção pelo lojista e o isolamento por loja.
- [ ] Aplicar a [migração da promoção do dia](../supabase/migrations/202612080002_storepromo_daily_promotion.sql) no Supabase do StorePromo e publicar uma promoção em uma loja real. Em 08/12/2026, a prévia serviu o formulário atualizado e o Supabase retornou 42703 para as colunas do selo.
- [x] Preparar para publicação as mudanças da vitrine e do cadastro de ofertas, incluindo a migração, a documentação e os testes. O conteúdo preparado foi revisado e a configuração local foi excluída da publicação.
- [ ] Validar a edição de uma oferta em uma loja real. Em 07/12/2026, a migração `202612040005_storepromo_product_offers.sql` foi aplicada e a consulta dos campos de oferta respondeu HTTP 200.
- [ ] Homologar criação, edição e disponibilidade de variantes com uma loja real. Em 07/12/2026, a migração `202612070001_storepromo_product_variants.sql` foi aplicada e a consulta do campo respondeu HTTP 200.
- [x] Implementar o Clube de Fidelidade com regra de 0% a 10% por loja no painel, saldo privado do comprador e registro de compra confirmada com acúmulo e resgate. Em 07/12/2026, passaram TypeScript, 70 testes de interface, 25 de banco e o build demonstrativo. O banco descartável verificou o teto no servidor, as permissões administrativas, o isolamento dos pontos por loja e cliente, a repetição do mesmo comprovante sem duplicação e o uso do saldo existente com acúmulo pausado. A prévia respondeu HTTP 200 no painel, na conta e na página da loja de exemplo, que apresentou a regra de 5%.
- [ ] Aplicar `202612070002_storepromo_loyalty.sql` no Supabase do StorePromo e homologar uma compra e um resgate com contas reais em uma loja aprovada.
- [ ] Integrar o acúmulo, o resgate e os estornos da fidelidade ao checkout. O registro de compras confirmadas está disponível no painel após a aplicação da migração.
- [ ] Implementar carrinho de uma loja por pedido, reserva de estoque com expiração, cupom com validade e limite de uso e cálculo do total no servidor. Começar com um cupom por pedido, financiado pela loja, sem acúmulo com outros cupons.
- [ ] Implementar retirada gratuita com prazo, aviso de disponibilidade e código de retirada. Oferecer entrega pela loja com área atendida, taxa e prazo exibidos antes do pagamento.
- [ ] Comparar Mercado Pago, Asaas e Pagar.me e homologar um provedor. Confirmar cadastro do recebedor, Pix e cartão, comissão por loja, custo por meio, prazo do repasse, estorno, contestação e conciliação.
- [x] Implementar o piloto de Pix e cartão no Checkout Pro do Mercado Pago para uma loja aprovada, com retirada, reserva de estoque e acompanhamento em Minha conta. Em 07/12/2026, passaram TypeScript, o build de produção, 75 testes de interface e integração simulada e 26 de banco. Os testes conferiram cálculo de preço no servidor, reuso da reserva, validação do recebedor, valor e moeda, assinatura do webhook e baixa única de estoque. A prévia retornou HTTP 401 para compra e histórico sem sessão e para webhook sem assinatura.
- [x] Abrir a página da loja no produto clicado na vitrine e mostrar Comprar agora no produto com estoque. Em 08/12/2026, passaram o TypeScript e os 84 testes de interface e integração simulada. Os testes conferiram o foco no produto, a abertura do pagamento na loja habilitada e o aviso nas demais. A loja Rj021 respondeu HTTP 200, com a Pizza Napolitana publicada e em estoque. O checkout real dessa loja permanece pendente de configuração.
- [x] Pedir nome completo e endereço após o Google na área do comprador, guardar o cadastro por conta e exigi-lo no servidor antes da compra. Em 08/12/2026, passaram TypeScript, 86 testes de interface e integração simulada e 29 testes de banco, incluindo validação de CEP, cadastro de uma conta e rejeição de leituras e alterações feitas por outra.
- [x] Simular compra com Pix ou cartão no modo demonstrativo, usando o cadastro fictício salvo e registrando o pedido na sessão da aba. Em 08/12/2026, os testes verificaram o retorno ao produto após cadastro, o endereço reaproveitado, o preço promocional e o histórico. A prévia 5197 serviu a conta e o botão de simulação com o checkout real desativado.
- [x] Aplicar a [migração do cadastro do comprador](../supabase/migrations/202612080003_storepromo_buyer_profiles.sql) no Supabase do StorePromo. Em 09/12/2026, a API retornou HTTP 401 com código `42501` para a leitura sem login, confirmando a existência da tabela e a proteção dos dados.

- [x] Preencher rua, bairro, cidade e UF pelo CEP no cadastro do comprador e sugerir municípios ao digitar a cidade. Em 09/12/2026, passaram TypeScript e 106 testes de interface. No Chrome em 390 px, o CEP 25620-000 retornou Rua do Imperador, Centro, Petrópolis/RJ pelo ViaCEP. Digitar “petr” e selecionar Petrópolis preencheu a cidade e a UF. Só Complemento é opcional. As sugestões usam a [lista oficial de municípios do IBGE](https://www.gov.br/conecta/catalogo/apis/registro-referencia-municipios/).
- [x] Exibir somente o resumo quando o comprador já tem endereço e abrir o formulário ao adicionar ou editar o endereço ou quando a compra exigir o cadastro. Em 09/12/2026, passaram TypeScript e 107 testes de interface. No Chrome em 390 px, a demonstração confirmou a abertura pelo link da compra, o salvamento, o resumo após recarregar e a edição preenchida.
- [ ] Homologar o salvamento do nome e endereço com uma conta Google real.
- [x] Aplicar a migração `202612070003_storepromo_checkout.sql` e selecionar a loja piloto. Em 07/12/2026, o SQL Editor confirmou localização, ofertas, variantes e checkout com `true`. A API reconheceu a tabela de pedidos e retornou HTTP 401 com código `42501` para visitantes. A única loja aprovada com retirada e produto publicado em estoque foi configurada no arquivo de ambiente local.
- [ ] Configurar a conta de teste do Mercado Pago, o domínio HTTPS e o webhook. Homologar Pix, cartão, estorno e retirada. Em 08/12/2026, a Rj021 estava aprovada, com retirada e Pizza Napolitana publicada em estoque. O checkout respondeu sem loja ativa. A configuração local aponta para outra loja piloto e ainda depende das credenciais do Mercado Pago, da chave do Supabase no servidor e do domínio HTTPS.
- [ ] Implementar checkout hospedado e split no provedor. Calcular a comissão em centavos sobre o subtotal dos produtos após cupom da loja, sem frete. Usar a comissão configurada para a loja e guardar a regra e os valores no pedido. Confirmar pagamento via webhook autenticado com processamento idempotente.
- [ ] Criar extratos da loja e da plataforma com venda bruta, desconto, frete, taxa do provedor, comissão, valor líquido e ajustes. Conferir os totais com o provedor e testar Pix expirado, confirmação atrasada ou duplicada, cartão recusado, estorno integral e parcial e contestação.
- [ ] Criar painel administrativo para aprovar lojas, moderar produtos e publicar anúncios e promoções programados. Identificar destaques patrocinados e medir pedidos atribuídos às campanhas.
- [ ] Homologar suporte, cancelamento, devolução e privacidade antes da abertura ao público. Testar estoque concorrente e ao menos um pedido completo de retirada e outro de entrega, do checkout à conciliação.
- [ ] Rodar piloto em uma região com lojas que já mantenham estoque atualizado. Acompanhar pedidos concluídos por loja, conversão, cancelamentos por estoque, cumprimento do prazo, recompra em 30 dias e margem por pedido.

### Publicação nas lojas de aplicativos

- [x] Conferir os requisitos da Google Play, App Store e Microsoft Store em 10/12/2026. O repositório tem a versão web em Vite/Nitro. A busca não encontrou projetos Android/iOS, manifesto PWA ou pacotes AAB, IPA e MSIX. O estado das contas de publicação depende da conferência nos portais.
- [x] Gerar os projetos Android e iOS com a interface do StorePromo empacotada e preparar os comandos de assinatura e envio. Em 10/12/2026, o Capacitor sincronizou as duas plataformas. O Chrome serviu a vitrine e a lista de lojas a partir dos arquivos estáticos. TypeScript e 117 testes passaram. O servidor reconheceu as origens nativas do checkout sem expor o webhook por CORS. [Guia de publicação móvel](PUBLICACAO-MOBILE.md)

- [x] Gerar e verificar os artefatos Android de demonstração. Em 10/12/2026, Gradle compilou com alvo API 36. O AAB contém a interface e o manifesto, sem assinatura de upload, e a assinatura de depuração do APK foi verificada. Os arquivos estão em `dist/mobile/`. O resumo para retomada está no [guia de publicação móvel](PUBLICACAO-MOBILE.md#onde-paramos-em-10122026). A ordem de execução está em [Próximos passos](PUBLICACAO-MOBILE.md#próximos-passos).

- [ ] Confirmar o identificador de app nas contas das lojas, habilitar os retornos móveis do Google no Supabase, testar em aparelhos reais e gerar os binários assinados para envio.

- [x] Instalar e testar o APK de demonstração no emulador Android 36. Em 10/12/2026, o APK instalou, abriu a vitrine em 390 px sem rolagem horizontal e preservou a loja favoritada ao recarregar. O cadastro fictício retornou ao Café da Esquina e dois pedidos apareceram no histórico, por Pix e cartão simulados. O monitor da WebView registrou zero requisições de pagamento.

- [ ] Instalar o APK de demonstração em um Android físico e testar vitrine, navegação e compra simulada. Em 10/12/2026, o ADB iniciou com a lista de dispositivos vazia. O APK está disponível em `dist/mobile/`.

- [x] Criar as páginas públicas de privacidade e de solicitação de exclusão. Em 10/12/2026, o build web retornou HTTP 200 nas duas rotas e confirmou os links em Minha conta, na área do lojista e na administração. TypeScript, 119 testes de interface e 36 testes de banco passaram. O banco descartável confirmou sessão obrigatória, isolamento entre contas e reenvio sem duplicar a solicitação.

- [ ] Aplicar a [migração de solicitações de exclusão](../supabase/migrations/202612100001_storepromo_account_deletion_requests.sql) no Supabase do StorePromo e homologar registro, tratamento e conclusão. Confirmar o contato, a retenção e o prazo de atendimento antes de publicar a política definitiva. [Fluxo de privacidade](PUBLICACAO-MOBILE.md#privacidade-e-solicitações-de-exclusão)

- [ ] Definir a entidade publicadora. Conferir razão social, endereço, e-mail corporativo, representante autorizado e D‑U‑N‑S. Confirmar o estado das contas nos portais. Guardar as chaves e senhas fora do repositório.
- [ ] Google Play. Verificar a conta de organização e seu perfil vinculado. Definir o identificador do app e preparar AAB assinado com chave de upload e Play App Signing. Publicar a política de privacidade, preencher Segurança dos dados, oferecer exclusão da conta pelo app e pela web e preparar acesso de revisão. [Conta](https://support.google.com/googleplay/android-developer/answer/13628312) · [Assinatura](https://developer.android.com/studio/publish/app-signing) · [Exclusão](https://support.google.com/googleplay/android-developer/answer/13327111)
- [ ] App Store. Verificar Apple Developer Program e App Store Connect, configurar Bundle ID e assinatura de distribuição. Oferecer login equivalente ao Google conforme a regra 4.8, exclusão de conta no app e acesso de revisão. Garantir experiência compatível com a regra de funcionalidade mínima. [Cadastro](https://developer.apple.com/help/account/membership/program-enrollment/) · [Revisão](https://developer.apple.com/app-store/review/guidelines/)
- [ ] Microsoft Store. Validar a conta Company do Partner Center com D‑U‑N‑S ou documentos oficiais, reservar o nome e obter os dados de identidade do pacote. Preparar um pacote Windows. O caminho PWA depende do site público e do manifesto web. [Cadastro](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account?tabs=company) · [PWA](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/microsoft-store)
- [ ] Publicar o backend em HTTPS e testar login, retorno do Google, exclusão de conta e checkout de produtos físicos em cada plataforma. Configurar o provedor de pagamentos separadamente das credenciais de publicação. [Google Play](https://support.google.com/googleplay/android-developer/answer/9858738) · [App Store](https://developer.apple.com/app-store/review/guidelines/#other-purchase-methods) · [Microsoft Store](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies-and-code-of-conduct)

### Referências de pagamento

- [Mercado Pago: split 1:1](https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace)
- [Asaas: checkout com split](https://docs.asaas.com/docs/checkout-com-split-de-pagamento)
- [Pagar.me: recebedores](https://docs.pagar.me/reference/recebedores-1) e [regras de split](https://docs.pagar.me/reference/split-1)

# Histórico do Giro+

Atualize este arquivo na mesma alteração que concluir uma tarefa. Marque `[x]` depois de verificar o resultado e registre a data e a evidência nas verificações. Para tarefas pendentes, registre o bloqueio junto do item quando houver. Use o ambiente associado à tarefa ao registrar o resultado.

## Ordem para seguir

1. Fazer um login real de leitor e outro de administrador. Homologar a central de notificações, uma ocorrência e um anúncio com as funções já disponíveis no Supabase usado pelo Giro+.
2. Preparar conteúdo real, o commit de lançamento e a hospedagem.
3. Repetir os testes no domínio HTTPS antes de abrir ao público.

## 1. Ambiente local

- [x] Documentar instalação, inicialização e comandos de validação para PowerShell no [README](../README.md).
- [x] Atualizar dependências e lockfile e registrar as exceções de compatibilidade.
- [x] Reproduzir a instalação com o lockfile e rodar testes, TypeScript e build.
- [ ] Regularizar o lint. A execução apontou formatação preexistente, principalmente CRLF, e quatro ocorrências nas novas regras de React Hooks.
- [x] Abrir a página inicial e validar o redirecionamento de visitante em execução local.

## 2. Preparar o ambiente independente

- [x] Substituir a configuração de build e o cliente de autenticação vinculados ao Lovable.
- [x] Preparar o comando para aplicar o esquema e conteúdo demonstrativo a um Supabase novo.
- [x] Registrar a URL do novo projeto Supabase em `.env.local`.
- [x] Configurar e verificar a chave pública do novo projeto.
- [x] Aplicar o esquema inicial no Supabase independente e verificar as consultas públicas.
- [ ] Inventariar canais, notícias, usuários e uploads antigos. Recuperar os dados se houver um backup aprovado para importação.
- [ ] Configurar Google OAuth no Supabase e no Google Cloud. Confirmar o retorno local para `/entrar`.
- [ ] Preparar contas de teste com papéis de leitor, editor e administrador.

## 3. Homologar os fluxos

- [x] Exibir uma central de notificações no sino com alertas no app mediante escolha da conta, preferências em Configurações e marcação de leitura. Verificado em TypeScript, interface e PGlite.
- [x] Adicionar Anúncios em Funções com vídeo vertical de até 90 segundos, tempo máximo na tela de 30, 60 ou 90 segundos, agendamento em formato brasileiro, pausa e limite diário por navegador.
- [x] Direcionar administradores à Caixa de atendimento para responder às conversas abertas pelo leitor. Verificado em testes de interface e PGlite.
- [x] Exibir Início e Funções na barra do administrador, com atalhos para as ferramentas e uma página exclusiva de Nova postagem. Validado em testes de navegação, permissões e TypeScript.
- [x] Priorizar indicadores de audiência e saúde editorial no painel com gráficos, filtros e exportação CSV. Validado com TypeScript, testes de interface, PGlite e build.
- [x] Exportar as métricas agregadas para CSV no painel administrativo, com os filtros de período e canal. Validado com TypeScript, testes e o módulo servido pelo Vite.
- [x] Exibir Adicionar foto ou Trocar foto no Perfil e oferecer prévia, recorte e salvamento. Verificado nos testes de interface e na cópia local.
- [x] Exibir quem enviou a ocorrência na fila de revisão e oferecer uma nota privada ao autor, disponível em Meus envios. TypeScript, interface e PGlite passaram.
- [x] Oferecer acesso a Métricas para administradores e implementar o aviso visual de ocorrências não lidas. Testes locais, TypeScript e PGlite passaram.
- [x] Adicionar o botão Urgência, envio autenticado com foto ou vídeo, fila por canal, edição editorial e decisão de publicação. Verificado em testes de interface, PGlite, TypeScript e build.
- [x] Aplicar o efeito Liquid Glass aos cartões e à navegação. Conferido no Chrome em tema escuro, com TypeScript, testes de interface e build aprovados.
- [ ] Completar a revisão visual do Liquid Glass no tema claro e em viewport móvel.
- [x] Adicionar tags de interesse no perfil, ordenar o Para você por relevância e exigir tags na publicação administrativa. Verificado em testes de interface, banco local, TypeScript e build.
- [ ] Confirmar até cinco prévias globais para visitantes e a exigência de login nas rotas protegidas.
- [ ] Validar entrada pelo Google, redirecionamento para Início → Últimas, ação de seguir pendente e saída da conta.
- [ ] Testar canais, busca, abas Últimas e Para você, rolagem, curtidas, notícias salvas, compartilhamento e notificações.
- [ ] Validar edição de perfil, recorte e persistência de avatar, remoção de foto e privacidade do perfil público.
- [ ] Validar comentários, respostas, edição e exclusão pelo autor, denúncia e moderação.
- [ ] Validar atendimento entre leitor e equipe, status de leitura e isolamento de conversas.
- [ ] Validar permissões de editor e administrador, acesso às métricas e coerência dos dados nas telas.
- [ ] Revisar os fluxos principais em desktop e celular e conferir estados de carregamento, vazio e erro.

## 4. Preparar o lançamento em produção

### 4.1 Banco e armazenamento

O SQL Editor confirmou a atualização de leituras, notas, atendimento e notificações. Na checagem da API em 02/12/2026, o histórico, a revisão de ocorrências e a central de notificações passaram a responder `42501` para visitante, confirmando que os endpoints estão presentes e exigem autenticação. A homologação com contas reais segue pendente.

- [ ] Confirmar qual projeto Supabase receberá o tráfego público e se haverá ambiente separado de homologação. Preparar backup e registrar como recuperar o banco e os arquivos do Storage antes de aplicar migrações.
- [ ] Conferir o histórico e aplicar as migrações pendentes na ordem do [script de migração](../scripts/migrate.mjs). Se for usado um projeto Supabase novo, seguir o bootstrap descrito no [README](../README.md).
- [x] Aplicar a [migração de leituras de ocorrências](../supabase/migrations/202612020001_giro_occurrence_reads.sql). O SQL Editor retornou `leituras = true`.
- [x] Aplicar a [migração de notas privadas](../supabase/migrations/202612020002_giro_occurrence_notes.sql). O SQL Editor retornou `notas = true` e a API reconheceu o histórico e a lista de revisão.
- [ ] Conferir o histórico de aplicação das [tags](../supabase/migrations/202612010001_giro_topic_feed.sql), das [ocorrências](../supabase/migrations/202612010002_giro_occurrences.sql) e da [visão de métricas](../supabase/migrations/202612020003_giro_metrics_overview.sql) no projeto que será publicado.
- [ ] Confirmar que `giro-occurrences` e `giro-ads` são privados e que `avatars` permite alterar apenas a foto da própria conta. Fazer uploads reais e conferir que uma conta de fora do canal não acessa a mídia privada.

### 4.2 Login e permissões

- [ ] Confirmar que existe uma conta administradora da operação e preparar contas de teste de leitor, editor e responsável por canal. Usar uma conta de fora do canal no teste de isolamento.
- [ ] Conferir Início e Funções na barra com uma conta real de administrador e confirmar que Nova postagem abre o formulário. Verificar o menu e o bloqueio das páginas com um editor.
- [ ] Definir os responsáveis pelos canais que entrarão no ar e confirmar o acesso de cada um à fila correspondente. Registrar quem pode conceder ou retirar acesso administrativo.
- [ ] Configurar o endereço público como **Site URL** no Supabase Auth e incluir a URL HTTPS completa com `/entrar` em **Redirect URLs**.
- [ ] Conferir o callback do Supabase no Google Cloud e validar o login com um usuário do público da estreia, inclusive fora da lista de testes se a estreia for aberta. Confirmar se o erro 500 do Google se repete no fluxo completo.
- [ ] Confirmar login, saída da conta e redirecionamento para Início → Últimas no domínio público. Verificar que leitor não consegue abrir Métricas ou publicar.

### 4.3 Homologar os fluxos que dependem do Supabase real

- [x] Aplicar [a migração de notificações](../supabase/migrations/202612020006_giro_notifications.sql). O SQL Editor retornou `notificacoes = true` e a API reconheceu a central.
- [ ] Testar o aceite e a recusa no primeiro login, a preferência em Configurações, o aviso no sino e a privacidade com duas contas reais.
- [ ] Conferir o histórico da [migração de anúncios](../supabase/migrations/202612020005_giro_sponsored_ads.sql) no projeto de destino. Confirmar com arquivos MP4 ou WebM, incluindo um vídeo abaixo de 30 segundos, que duas campanhas alternam, respeitam horário e limite diário, fecham imediatamente e reaparecem após dez minutos sem rolar. Conferir a exibição ampliada sem moldura e a rotação ao abrir ou voltar do segundo plano em desktop e celular.
- [x] Aplicar [a migração do atendimento](../supabase/migrations/202612020004_giro_admin_support_replies.sql). O SQL Editor retornou `atendimento = true`.
- [ ] Testar o envio inicial com leitor e a resposta com administrador no Supabase real.
- [x] Sincronizar a interface de ocorrências com a cópia local do Giro+ e conferir o botão Urgência na página servida.
- [ ] Enviar uma ocorrência como leitor com foto e repetir o teste com vídeo. Conferir o canal de destino e o acesso ao anexo na revisão.
- [ ] Confirmar que o botão Urgência sinaliza uma ocorrência nova para o administrador e que abrir o relato encerra o aviso somente para aquela conta. Conferir que o relato continua pendente na fila.
- [ ] Corrigir a matéria, ajustar título e resumo, selecionar tags e publicar num canal autorizado. Depois, repetir com outro relato e testar a recusa.
- [ ] Enviar uma nota privada antes ou depois da avaliação e confirmar que o autor a recebe em **Meus envios**. Testar com uma terceira conta que não deve ter acesso ao relato nem à nota.
- [ ] Publicar uma notícia diretamente pela administração e confirmar que o banco exige tags. Conferir se escolher tags no Perfil muda a ordem da aba **Para você**.
- [ ] Trocar e remover uma foto de perfil e confirmar a persistência após atualizar a página.
- [ ] Abrir **Métricas** como administrador, comparar um período com dados conhecidos e conferir gráficos, filtro de canal e CSV com o mesmo período. Confirmar que o CSV contém os agregados e exclui a lista individual de leitores.
- [ ] Concluir os demais testes de homologação da seção 3, incluindo as prévias de visitante, moderação, atendimento e navegação em celular. Corrigir falhas e repetir os cenários afetados.
- [ ] Testar em rede lenta e durante falhas temporárias: upload interrompido, vídeo indisponível, sessão vencida e tentativa repetida de publicar. Confirmar que a interface informa o problema e evita duplicar postagens.
- [ ] Conferir teclado, foco e contraste nos fluxos de login, anúncio, envio de ocorrência e publicação. Confirmar que o vídeo pode ser fechado em telas pequenas e que o aviso visual respeita a preferência de movimento reduzido.
- [ ] Conferir como são tratados envios repetidos de ocorrências, comentários, denúncias e mensagens. Verificar os limites e o fluxo de moderação antes de abrir o cadastro ao público.

### 4.4 Preparar o conteúdo e a operação editorial

- [ ] Definir quais canais vão estrear e revisar seus nomes, descrições e responsáveis.
- [ ] Preparar notícias reais com título, resumo, matéria, tags e créditos quando aplicáveis. Conferir a página inicial e revisar a presença de exemplos na versão pública.
- [ ] Decidir se dados antigos precisam ser recuperados para a estreia. Se forem necessários, validar a importação e conferir os registros importados antes da abertura.
- [ ] Publicar os textos de privacidade e uso do app, incluindo o tratamento das fotos, dos vídeos, das notas privadas e dos dados coletados nas métricas. Definir o canal de suporte e quem atende ocorrências e denúncias.
- [ ] Separar as contas e os dados usados na homologação do conteúdo editorial de lançamento. Na verificação de 02/12/2026, as cinco prévias públicas ainda eram demonstrativas.
- [ ] Definir como o leitor solicita correção ou exclusão da conta e o que acontece com fotos, vídeos, comentários e notas privadas nesses casos.
- [ ] Conferir autorização de uso dos vídeos de patrocinadores, identificação da publicidade, encerramento das campanhas e destino de pedidos de pausa. Definir como prestar contas das exibições se isso fizer parte da contratação.

### 4.5 Preparar e publicar a versão do app

- [x] Revisar os arquivos de código, testes, documentação e migrações que entram no commit local do Giro+.
- [ ] Confirmar que a versão chegou ao repositório remoto.
- [ ] Escolher uma hospedagem para o servidor Nitro em Node.js 22. Configurar o domínio HTTPS e as variáveis públicas do Supabase no build. Guardar credenciais administrativas nos painéis dos provedores ou em configuração local ignorada pelo Git.
- [ ] Reproduzir a instalação com o lockfile e rodar os testes, TypeScript, lint e build a partir do commit candidato. Corrigir erros que possam afetar a execução. Usar os comandos do [README](../README.md).
- [ ] Iniciar o build de produção com `node .output/server/index.mjs` em um ambiente de teste e validar página inicial, login e rotas protegidas.
- [ ] Registrar o commit anterior, a forma de restaurar o app e o procedimento de recuperação do banco antes de publicar. Verificar se a equipe consegue recuperar o backup em um ambiente separado.
- [ ] Configurar checagem da URL, logs de falhas e alertas para a equipe responsável. Conferir uso de armazenamento e tráfego de vídeo para acompanhar o custo depois da estreia.
- [ ] Publicar o commit homologado e registrar o domínio, o commit e o horário da publicação.
- [ ] Na URL publicada, confirmar que visitantes recebem até cinco prévias, que o login retorna ao Giro+ e que uma conta administradora consegue revisar ocorrências e exportar métricas. Fazer a checagem em desktop e celular.

### 4.6 Acompanhar as primeiras horas de produção

- [ ] Conferir os logs do servidor e do Supabase após a publicação, com atenção a falhas de login, upload, feed e exportação.
- [ ] Confirmar que a equipe recebe ocorrências novas e que a atividade passa a aparecer nas métricas.
- [ ] Registrar falhas observadas, decisões e correções. Se um fluxo essencial deixar de funcionar, usar o procedimento de reversão e repetir os testes após estabilizar.

## Verificações

- 02/12/2026 — Revisada a lista de arquivos para o commit local. O conjunto inclui o código do Giro+, as migrações, os testes e o checklist. A confirmação no repositório remoto permanece pendente.
- 02/12/2026 — O SQL Editor retornou `true` para leituras, notas, atendimento e notificações. A API confirmou a presença dos endpoints do histórico, da revisão e da central com o código `42501` para visitante. As rotas locais de ocorrências e notificações responderam HTTP 200.
- 02/12/2026 — Após o SQL Editor informar `Success. No rows returned`, a API do projeto Giro+ ainda retornou `PGRST202` para histórico, revisão de ocorrências e notificações. A aplicação integral do SQL segue sem confirmação.
- 02/12/2026 — A API reconheceu a visão de métricas e anunciou uma campanha ativa. Histórico de ocorrências e notificações retornaram `PGRST202`. As cinco prévias ainda eram demonstrativas. O SQL conjunto para leituras, notas, atendimento e notificações passou duas vezes em PGlite e confirmou as quatro funções. A versão atual passou nos 34 testes de interface, TypeScript, suíte de banco em memória e build Nitro. A aplicação no Supabase real continua pendente.
- 02/12/2026 — Após um erro 500 exibido pelo Google, a verificação sem autenticação confirmou o `/entrar` local em HTTP 200, o redirecionamento do Supabase para o Google com o callback esperado e o redirecionamento do Google à etapa de identificação. O login completo com conta real segue pendente.
- 02/12/2026 — A central substituiu o atalho de contato no sino. PGlite confirmou aceite e recusa, leitura e isolamento de respostas e ocorrências. TypeScript e 34 testes passaram. O servidor local entregou a central e o pedido de consentimento.
- 02/12/2026 — Atualizada a orientação do formulário de ocorrências. O Vite serviu a nova frase na cópia local.
- 02/12/2026 — Após confirmar o login, o Giro+ passou a abrir Início → Últimas. TypeScript e 32 testes passaram, incluindo o caso em que Configurações era a última tela e a falha ao seguir um canal. O Vite serviu o retorno atualizado. O teste com login Google real segue pendente.
- 02/12/2026 — O Giro+ passou a tentar exibir um anúncio também ao voltar do segundo plano. Seis testes de anúncios passaram, incluindo a alternância na volta e o bloqueio após atingir o limite diário. A cópia local entregou o módulo atualizado.
- 02/12/2026 — O anúncio foi ampliado para o maior vídeo 9:16 que cabe no visor, com o botão Fechar sobre a imagem e sem moldura. Os cinco testes de anúncios passaram, e o Vite entregou o CSS atualizado. A revisão visual com vídeo real segue pendente.
- 02/12/2026 — Anúncios passaram a aceitar vídeos de menos de 30 segundos e até 90 segundos. A interface fecha ao fim de um vídeo curto e usa data DD/MM/AAAA e horário de 24 horas. TypeScript e 30 testes passaram. O servidor local entregou o formulário atualizado.
- 02/12/2026 — Anúncios: o PGlite confirmou gestão exclusiva de administradores, vídeo privado antes da ativação e disponibilidade somente no período. Os testes de interface confirmaram rotação, limite diário, fechamento, reinício do intervalo ao rolar e encerramento por duração. TypeScript, 27 testes e o build Nitro passaram. As rotas e o módulo de exibição responderam no app local.
- 02/12/2026 — Os testes confirmaram o atalho Caixa de atendimento, o redirecionamento de administradores e a abertura da conversa como leitor. O PGlite confirmou que a mensagem administrativa exige uma conversa existente. TypeScript e 25 testes de interface passaram. As rotas atualizadas responderam HTTP 200 localmente.
- 02/12/2026 — O menu administrativo passou a ter Início e Funções. Os testes confirmaram os atalhos, o formulário em Nova postagem e o bloqueio para editores. TypeScript e 24 testes passaram. As rotas novas responderam HTTP 200 no servidor local.
- 02/12/2026 — O checklist de produção foi detalhado com as migrações conferidas no repositório, os testes com contas reais, o conteúdo de estreia, a publicação e a reversão. As pendências de homologação e produção foram preservadas.
- 02/12/2026 — Revisão de prontidão: no Supabase configurado, as RPCs de tags, ocorrências e visão de métricas foram reconhecidas e negaram acesso anônimo. As RPCs de leitura e histórico de ocorrências responderam `PGRST202`. O OAuth encaminhou ao Google. A API exibiu cinco prévias demonstrativas e proibiu consultar o corpo das notícias como visitante. A versão atual do app contém mudanças locais pendentes de commit.
- 02/12/2026 — Durante o diagnóstico do painel, a API do projeto configurado reconheceu `giro_metrics`, mas respondeu `PGRST202` para `giro_metrics_overview`. O app local respondeu HTTP 200. A ativação remota do painel segue pendente.
- 02/12/2026 — O painel ganhou tendências de atividade e saldo de seguidores, recorrência, comparação com período anterior e saúde editorial. O PGlite confirmou permissões de administrador, filtros, contagens únicas, histórico ausente, exclusão de publicações demonstrativas e duração até avaliação. TypeScript, 21 testes de interface e build Nitro passaram. O servidor local entregou os módulos dos gráficos.
- 02/12/2026 — O CSV de métricas preservou filtros, acentos, campos com separadores e valores numéricos. O teste também confirmou que textos não viram fórmulas. TypeScript e 21 testes passaram. O Vite serviu o botão e o exportador na cópia local. O download com uma conta real segue pendente.
- 02/12/2026 — O teste do editor confirmou o botão Trocar foto, a abertura do seletor, a prévia e o envio do recorte ao fluxo de salvamento. TypeScript e 20 testes de interface passaram. O Vite serviu o editor atualizado. A persistência com uma conta real segue pendente.
- 02/12/2026 — O PGlite confirmou o acesso ao nome do autor por responsáveis autorizados, o bloqueio de notas de outro canal, o envio após a decisão e a entrega no histórico da conta autora. Os 19 testes de interface e o TypeScript passaram. A cópia local serviu a rota e o formulário atualizados.
- 02/12/2026 — O PGlite confirmou que marcar uma ocorrência como lida afeta apenas o responsável que a abriu, mantém o relato pendente e recusa leituras fora do canal autorizado. Os 19 testes de interface e o TypeScript passaram. A cópia local serviu o estilo do aviso e manteve Métricas fora da navegação de visitantes.
- 02/12/2026 — A API do Supabase respondeu `42501` às chamadas de visitante para `giro_topic_tags` e `giro_occurrence_summary`, confirmando que os endpoints são reconhecidos e exigem autenticação. A cópia local recebeu os arquivos de tags e administração, manteve o botão Urgência e passou no TypeScript.
- 02/12/2026 — Verificado em PGlite o SQL de ativação conjunta de tags e ocorrências. As duas execuções criaram as funções e o bucket privado e registraram exatamente duas migrações. A aplicação no Supabase remoto continua pendente.
- 02/12/2026 — A cópia local passou a servir o botão Urgência com a cor de destaque e a rota `/ocorrencias`. A tela de ocorrências informa quando o recurso ainda depende da configuração do Supabase.
- 01/12/2026 — Ocorrências: 19 testes de interface, 14 cenários em PGlite, TypeScript e build Nitro aprovados. O banco descartável confirmou o isolamento por canal, a privacidade do arquivo até aprovação, a recusa e a publicação no canal escolhido com tags e destaque configuráveis.
- 01/12/2026 — Liquid Glass: Vite entregou os estilos novos na cópia local, e o Chrome exibiu os cartões de notícias, o cabeçalho e a navegação flutuante em tema escuro. TypeScript, 17 testes de interface e build Nitro passaram.
- 01/12/2026 — Tags e publicação: 17 testes de interface, 13 cenários em PGlite, TypeScript e build Nitro aprovados. No banco descartável, a nova migração foi reaplicada, publicações sem tags foram recusadas e o feed ordenou e paginou por interesses privados sem perder notícias dos canais seguidos.
- 01/12/2026 — README centralizou os comandos para Windows e passou a apontar para este checklist.

- 01/12/2026 — Atualizadas dependências usadas em execução e desenvolvimento, com lockfile gerado pelo Bun 1.4.5. A atualização incluiu Vite 8.4, Vitest 5, React 19.3, Recharts 3 e DayPicker 10. O TypeScript ficou em 6.0.3 porque o typescript-eslint ainda não aceita o 7. Os tipos do Node permaneceram na série 22, a mesma do runtime testado. O filtro de 24 horas do Bun adiou versões recém-publicadas de lucide-react e tailwind-merge.
- 01/12/2026 — Instalação congelada em cópia local com Node.js 22.23.2. Passaram 16 testes de interface, 12 cenários no PostgreSQL local, TypeScript e build de produção.
- 01/12/2026 — Chrome com telas de 1440 e 390 px. A página inicial exibiu cinco prévias e `/canais` encaminhou o visitante a `/entrar` nos dois tamanhos. O backend atual respondeu ao feed público. O início do OAuth retornou HTTP 400 por falta do segredo do Google.
- 01/12/2026 — O Bun deixou 19 pacotes sem instalar em `E:` com erros `ENOENT`. A instalação congelada completou 462 pacotes em `%LOCALAPPDATA%\Giro+-Dev`. O servidor nessa pasta respondeu em `127.0.0.1:5173`, com cinco prévias e redirecionamento de canais para login no Chrome em desktop e celular. O README passou a indicar a cópia local como procedimento do projeto.
- 01/12/2026 — Confirmado que o aviso de processo duplicado ocorreu enquanto o Giro+ já respondia na porta 5173. O README agora orienta a abrir o endereço antes de iniciar outro processo.
- 01/12/2026 — Configuração independente preparada com Vite, Nitro e Supabase com PKCE. Validados 16 testes de interface, 12 cenários de banco e TypeScript. Em PostgreSQL descartável, o bootstrap aplicou as três migrações, criou 12 canais e aceitou reexecução sem duplicar dados.
- 01/12/2026 — Instalação congelada, build Nitro para Node.js e tela de configuração verificados em desenvolvimento e produção.
- 01/12/2026 — URL do novo Supabase registrada na cópia local. O projeto respondeu ao endpoint de autorização e informou que o provedor Google está desabilitado. A chave pública e a inicialização do esquema continuam pendentes.
- 01/12/2026 — Chave pública configurada e aceita pelo Supabase. O cliente recebeu PGRST205 ao consultar public.posts. Preparado e validado um SQL de inicialização para aplicar as três migrações em transação no SQL Editor.
- 01/12/2026 — Supabase independente verificado após o bootstrap. A API retornou 12 canais e cinco prévias de notícias, e bloqueou o corpo completo para visitantes. O aviso em nova execução do SQL confirmou que a proteção contra reaplicação entrou em ação. O Google ainda está desabilitado.
