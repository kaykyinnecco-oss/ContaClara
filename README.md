# Conta Clara

Aplicativo PWA para interpretar faturas solares residenciais. Next.js App Router e TypeScript em servidor Node.js, com Supabase Auth e PostgreSQL. Página pública em `/`, autenticação em `/entrar` e área única em `/app`. O conteúdo público é ilustrativo. A primeira análise exige assinatura ativa.

## Execução

1. Use Node 24 e pnpm 10.28.2. Execute `pnpm install --frozen-lockfile`. O postinstall copia o worker do PDF.js para a pasta pública.
2. Copie `.env.example` para `.env.local`. Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY usando os dados do projeto. Nenhuma chave administrativa é necessária.
3. Em um banco novo, aplique os arquivos de supabase/migrations em ordem. Depois das migrações, importe os dados conforme [Tarifas e cobertura](docs/tarifas.md). O preço mensal é definido apenas em plans.monthly_cents para o plano solar.
4. Execute `pnpm dev`. Para produção use `pnpm build` e `pnpm start` em um servidor Node com HTTPS, proxy que preserve o Host e limites para requisições. Encaminhe o diretório do projeto, public, .next e dependências. Não use exportação estática. Não armazene em cache respostas com sessão. A configuração vercel.json desativa a publicação automática da main durante a avaliação e pode ser removida em outro host.

## Prévia protegida

A prévia exige a autenticação do host e a sessão confirmada no Supabase. Abra /entrar?recuperar=1 no navegador autenticado no host. Peça a recuperação e abra o link mais recente no mesmo navegador. Convites e recuperações diretas do titular também são processados automaticamente na prévia, com validação no servidor. O token tem uso único e deve ficar fora de logs e mensagens. Uma conta comum permanece bloqueada até ter assinatura ativa.

O acesso excepcional é desligado por padrão. Exige VERCEL_ENV igual a preview, CC_PREVIEW_PROOF aleatório de 64 caracteres apenas no servidor da prévia e o registro privado com os resumos SHA-256 do segredo e do e-mail em minúsculas, UUID da conta convidada e enabled ativo. A confirmação é obrigatória. Sem UUID prévio, o gatilho permite uma única vinculação na confirmação. Para revogar, execute `update cc_private.preview set enabled=false where singleton` como operador e remova o segredo do host. A RPC e as políticas do histórico conferem a condição a cada chamada. A simulação é separada do histórico. Não configure LOCAL_REVIEW no host.

## Revisão privada

Com Chrome instalado, execute `pnpm review` na raiz. A janela aberta tem uma credencial aleatória temporária HttpOnly, restrita a 127.0.0.1 na porta 3107. Encerrar a janela encerra o ensaio. Para Edge use CHANNEL=msedge. O modo é exclusivo de desenvolvimento local e fica bloqueado no build de produção. Não exponha o servidor de desenvolvimento na internet. Para repetir depois de Sair, encerre a janela e execute novamente.

- A tela abre no resumo de dezembro. Teste áudio, detalhes, relatório para impressão, compartilhamento, reabertura e exclusão. Em Meu acesso, abra Detalhes da assinatura.
- Escolher outra fatura permite testar os arquivos gerados em `.local/2026-10.pdf`, `.local/2026-11.pdf` e `.local/2026-12.pdf`. Confirme o perfil e marque a opção de salvar. Informe respectivamente 580, 420 e 420 kWh no detalhe de economia. A regra fictícia só funciona no teste isolado da unidade sintética. O histórico de teste fica em memória e é descartado ao fechar o servidor.
- Use apenas PDFs autorizados na revisão. Para um documento diferente, o leitor e a conferência são os mesmos, sem a tarifa fictícia. A revisão não cria assinaturas, eventos ou usuários no banco.
- Para revisar o fluxo normal sem assinatura, acesse /entrar pelo navegador comum com uma conta confirmada.

## Validação

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm audit --prod`.
- `pnpm test:flow` abre o Chrome sem janela, atualiza as três capturas da página com dados sintéticos, testa leitura e histórico em memória. `pnpm capture` atualiza apenas as imagens.
- Após o build, `node scripts/auth-test.mjs` testa o contrato HTTP do SDK com um servidor isolado de testes. Não envia e-mail. `pnpm start -p 3190` e em outro terminal `pnpm test:public` validam a experiência pública e os bloqueios. Não envie PDFs reais para os testes automatizados.
- Use tests/preview.sql para validar o bloqueio sem criar usuários. O ensaio legado tests/rls.sql requer um banco descartável isolado com identidades sintéticas. A transação reverte os registros temporários e falha se houver acesso indevido, edição de assinatura, evento duplicado efetivo ou evento atrasado efetivo.
- Validar em celulares físicos a instalação, recepção de PDFs pelo compartilhamento, vozes e pausa da síntese nativa. Confirmar envio real de e-mail, links e expiração no domínio definitivo.

## Autenticação e proteção

Configure Site URL no painel Auth do Supabase e autorize exatamente `https://SEU-HOST/auth/callback` e `https://SEU-HOST/auth/callback?recuperar=1`. Para desenvolvimento permita os mesmos caminhos em http://localhost:3000. Para a prévia privada, fixe CC_SITE_URL no servidor com a origem HTTPS estável e use o mesmo valor no Site URL do Supabase. Inclua os dois caminhos nessa origem e também /entrar na lista de retornos. Não use o endereço temporário de cada deploy. Mantenha a confirmação de e-mail obrigatória. Configure SMTP próprio para clientes externos e valide remetente, limites e entrega. Abra os links no mesmo navegador usado para o pedido, pois o retorno usa PKCE.

A leitura do PDF é local. O servidor obtém a identidade pelo Supabase e consulta a assinatura sujeita a RLS antes de validar os campos. A sessão não autoriza por metadados. O histórico só é salvo a pedido e usa como chave titular, código derivado da instalação e mês. A aplicação não usa o cache offline para guardar dados. Tabelas financeiras não permitem alteração pelo cliente. O aviso informativo do advisor sobre payment_events sem política é intencional, pois não há acesso de clientes.

## Assinatura e gateway

O gateway está desligado. O checkout não coleta cartão ou Pix. Não existe liberação por URL de retorno. Depois de aprovação, implemente Provider em lib/payments.ts no servidor e configure credenciais somente no gerenciador de segredos do host. Crie uma assinatura pendente com provider_ref exclusivo vinculado ao usuário autenticado antes do checkout externo. Use o plano do banco, nunca o preço do navegador. Adicione um endpoint para receber o corpo bruto e validar a assinatura, idade e identificador com o SDK oficial. Confira plano, valor, moeda, titular e período junto ao provedor.

Implemente Ledger.applyOnce com a RPC apply_verified_event usando apenas um cliente administrativo de servidor. A função transacional bloqueia a linha, exige referência já vinculada, deduplica por provedor e evento e rejeita atualizações antigas. Trate datas coincidentes com reconciliação do estado atual. Teste cancelamento, renovação, atraso e estorno antes de habilitar salesEnabled e conectar botões e gestão. Nenhuma chave de cobrança está no repositório.

## Critérios antes do lançamento

Concluir a validação descrita em [Leitor](docs/leitor.md) e [Tarifas e cobertura](docs/tarifas.md), confirmar SMTP e URLs, cadastrar suporte e dados reais do responsável nos textos legais, definir o host comercial e homologar o provedor. A aplicação não depende de APIs específicas de hospedagem. [Criação da imagem de fundo](docs/arte.md).
