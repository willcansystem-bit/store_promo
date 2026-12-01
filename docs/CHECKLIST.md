# Checklist do Giro+

Atualize este arquivo na mesma alteração que concluir uma tarefa. Marque `[x]` depois de verificar o resultado e registre a data e a evidência nas verificações. Para tarefas pendentes, registre o bloqueio junto do item quando houver. Use o ambiente associado à tarefa ao registrar o resultado.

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

- [ ] Confirmar até cinco prévias globais para visitantes e a exigência de login nas rotas protegidas.
- [ ] Validar entrada pelo Google, retorno à rota solicitada, ação de seguir pendente e saída da conta.
- [ ] Testar canais, busca, abas Últimas e Para você, rolagem, curtidas, notícias salvas, compartilhamento e notificações.
- [ ] Validar edição de perfil, recorte e persistência de avatar, remoção de foto e privacidade do perfil público.
- [ ] Validar comentários, respostas, edição e exclusão pelo autor, denúncia e moderação.
- [ ] Validar atendimento entre leitor e equipe, status de leitura e isolamento de conversas.
- [ ] Validar permissões de editor e administrador, acesso às métricas e coerência dos dados nas telas.
- [ ] Revisar os fluxos principais em desktop e celular e conferir estados de carregamento, vazio e erro.

## 4. Publicar e acompanhar

- [ ] Corrigir os problemas de homologação e repetir as verificações afetadas.
- [ ] Escolher a hospedagem para o servidor Node.js, publicar o build homologado e verificar a URL.
- [ ] Conferir migrações e redirecionamentos no Supabase de produção e repetir os fluxos principais na URL publicada.
- [ ] Verificar erros após a publicação e registrar a versão em produção e o procedimento de reversão.

## Verificações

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
