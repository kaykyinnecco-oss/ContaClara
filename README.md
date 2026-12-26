# Conta Clara

Aplicativo PWA para interpretar faturas solares residenciais. Next.js App Router e TypeScript em servidor Node.js, com Supabase Auth e PostgreSQL. Página pública em `/`, autenticação em `/entrar` e área única em `/app`. Home e login públicos, área interna exclusiva do titular. A cobrança e o cadastro estão desativados.

Consulte a [auditoria de produção e o plano de reversão](docs/auditoria-producao.md).

## Execução

1. Use Node 24. A versão de referência do pnpm está em package.json. Execute `pnpm install --frozen-lockfile`. O postinstall copia o worker do PDF.js para a pasta pública.
2. Copie `.env.example` para `.env.local`. Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY usando os dados do projeto. Nenhuma chave administrativa é necessária.
3. Em um banco novo, aplique os arquivos de supabase/migrations em ordem. Depois das migrações, importe os dados conforme [Tarifas e cobertura](docs/tarifas.md). Os dois preços vêm do [catálogo de planos](#catálogo-de-planos).
4. Execute `pnpm dev`. Para produção use `pnpm build` e `pnpm start` em um servidor Node com HTTPS, proxy que preserve o Host e limites para requisições. Encaminhe o diretório do projeto, public, .next e dependências. Não use exportação estática. Não armazene em cache respostas com sessão. A configuração vercel.json desativa a publicação automática da main no projeto e pode ser removida em outro host.

## Acesso do titular

O domínio canônico é https://conta-clara-nu.vercel.app. A publicação é explícita no projeto vinculado. A proteção de prévias permanece ativa. O servidor deve receber CC_SITE_URL, SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY. Não configure LOCAL_REVIEW no host.

A sessão precisa de confirmação, UUID, digest do e-mail e sessão ativa no banco. O registro único em cc_private.owner_access é provisionado separadamente pelo operador. Uma instalação vazia nega acesso. Revogue com `update cc_private.owner_access set enabled=false where singleton`. A autorização anterior da prévia está inativa e não é usada. As políticas restritivas exclusive_access também impedem que uma assinatura conceda acesso nesta fase. Reabrir exige uma migração deliberada dessas políticas, testes da assinatura e reativação do cadastro no Supabase e no código.

## Revisão privada

Com Chrome instalado, execute `pnpm review` na raiz. A janela aberta tem uma credencial aleatória temporária HttpOnly, restrita a 127.0.0.1 na porta 3107. Encerrar a janela encerra o ensaio. Para Edge use CHANNEL=msedge. O modo é exclusivo de desenvolvimento local e fica bloqueado no build de produção. Não exponha o servidor de desenvolvimento na internet. Para repetir depois de Sair, encerre a janela e execute novamente.

- A tela abre no resumo de dezembro. Teste áudio, detalhes, relatório para impressão, compartilhamento, reabertura e exclusão. Em Meu acesso, use Sair para encerrar.
- Escolher outra fatura permite testar os arquivos gerados em `.local/2026-10.pdf`, `.local/2026-11.pdf` e `.local/2026-12.pdf`. Confira o resumo automático. Em Estimar economia total, informe respectivamente 580, 420 e 420 kWh. Escolha Salvar no histórico e confirme a substituição. A regra fictícia só funciona no teste isolado da unidade sintética. O histórico de teste fica em memória e é descartado ao fechar o servidor.
- Use apenas PDFs autorizados na revisão. Para um documento diferente, o leitor e a conferência são os mesmos, sem a tarifa fictícia. A revisão não cria assinaturas, eventos ou usuários no banco.
- Para testar o bloqueio, use os testes isolados de autenticação e banco.

## Validação

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` e `pnpm audit --prod`.
- `pnpm test:flow` testa PDFs, preenchimento manual, atualização do histórico, compartilhamento, exportação e exclusão. O teste mantém as imagens públicas intactas e salva capturas sintéticas em tmp/leitura. Requer Chrome e o WebKit do Playwright.
- Após o build, `node scripts/auth-test.mjs` testa o contrato HTTP do SDK com um servidor isolado de testes. Não envia e-mail. `pnpm start -p 3190` e em outro terminal `pnpm test:public` validam a experiência pública e os bloqueios. Não envie PDFs reais para os testes automatizados.
- `node scripts/rls-test.mjs` aplica todas as migrações em PostgreSQL embarcado e descartável com duas identidades sintéticas. tests/preview.sql valida a negativa de acesso em uma transação sem criação de contas.
- Validar em celulares físicos a instalação, recepção de PDFs pelo compartilhamento, vozes e pausa da síntese nativa. Confirmar envio real de e-mail, links e expiração no domínio definitivo.

## Autenticação e proteção

Configure Site URL e CC_SITE_URL com a mesma origem HTTPS. Autorize apenas /entrar, /auth/callback e /auth/callback?recuperar=1 nessa origem. Use Esqueci minha senha e abra o link mais recente no mesmo navegador para completar o PKCE. Não registre os links ou tokens. Mantenha a confirmação de e-mail e o bloqueio de novos cadastros.

A leitura do PDF é local. O servidor obtém a identidade pelo Supabase e verifica a autorização do titular com RLS antes de validar os campos. A sessão não autoriza por metadados. O histórico só é salvo a pedido e usa como chave titular, código derivado da instalação e mês. A aplicação não usa o cache offline para guardar dados. Tabelas financeiras não permitem alteração pelo cliente. O aviso informativo do advisor sobre payment_events sem política é intencional, pois não há acesso de clientes.

## Catálogo de planos

O servidor lê `monthly_cents` e `annual_cents` juntos em `public.plans`, na linha `solar`. Os identificadores de ciclo são `solar-monthly` e `solar-annual`. Apenas `cycleCents` representa o valor integral do respectivo ciclo. A equivalência mensal e a economia anual são informativas. A oferta exige dois valores positivos, desconto real e divisão exata do total anual em 12 valores inteiros de centavos. Sem dados válidos, a página mantém os benefícios e a entrada sem mostrar valores.

Valide em PostgreSQL isolado com `node scripts/rls-test.mjs`. Após `pnpm build`, execute `node scripts/auth-test.mjs` e `node scripts/auth-test.mjs --typography`. O segundo teste usa uma fatura sintética. Para conferir a página publicada, defina `TEST_URL` com a origem HTTPS e execute `pnpm test:public`.

### Reversão da oferta

Se precisar voltar ao catálogo anterior, confira primeiro se nenhum outro sistema passou a usar a coluna anual. Restaure a aplicação do commit `41134d4` e registre o SQL abaixo em uma nova migração. A guarda aborta se os valores já mudaram ou outro plano tiver preços anuais. A operação não altera assinaturas ou permissões.

```sql
do $rollback$
begin
  lock table public.plans in access exclusive mode;
  alter table public.plans drop constraint plans_annual_cycle;
  update public.plans set monthly_cents = 990
   where id = 'solar' and monthly_cents = 1490 and annual_cents = 11880;
  if not found or exists (select 1 from public.plans where id <> 'solar' and annual_cents is not null) then
    raise exception 'Revise o catálogo antes de reverter';
  end if;
  alter table public.plans drop column annual_cents;
end
$rollback$;
```

## Assinatura e gateway

O gateway está desligado. O checkout não coleta cartão ou Pix. Não existe liberação por URL de retorno. Depois de aprovação, implemente Provider em lib/payments.ts no servidor e configure credenciais somente no gerenciador de segredos do host. Crie uma assinatura pendente com provider_ref exclusivo vinculado ao usuário autenticado antes do checkout externo. Use o plano do banco, nunca o preço do navegador. Adicione um endpoint para receber o corpo bruto e validar a assinatura, idade e identificador com o SDK oficial. Confira plano, valor, moeda, titular e período junto ao provedor.

Implemente Ledger.applyOnce com a RPC apply_verified_event usando apenas um cliente administrativo de servidor. A função transacional bloqueia a linha, exige referência já vinculada, deduplica por provedor e evento e rejeita atualizações antigas. Trate datas coincidentes com reconciliação do estado atual. Teste cancelamento, renovação, atraso e estorno antes de habilitar salesEnabled e conectar botões e gestão. Nenhuma chave de cobrança está no repositório.

## Critérios antes do lançamento comercial

Concluir a validação descrita em [Leitor](docs/leitor.md) e [Tarifas e cobertura](docs/tarifas.md), confirmar SMTP e URLs, cadastrar suporte e dados reais do responsável nos textos legais, definir o host comercial e homologar o provedor. A aplicação não depende de APIs específicas de hospedagem. [Criação da imagem de fundo](docs/arte.md).
