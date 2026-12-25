# Conta Clara • auditoria de produção

Data local de referência 24/12/2026. Origem do trabalho em main, commit 7223dcf44688887fa55f58c491fea59d0965c7a1. A publicação de produção d023f47 foi a primeira desta etapa. O histórico do Git associa este relatório à revisão das correções.

## Escopo e controle de mudanças

A origem pública é https://conta-clara-nu.vercel.app. O projeto usa Next.js com Node, Supabase Auth e PostgreSQL. A página de entrada e a home são públicas. Login, cadastro, pagamento, operação de faturas e dados do titular têm controles distintos. As prévias permanecem sob a proteção do host. A main requer implantação explícita. O domínio estável deve constar em CC_SITE_URL e no Site URL do Supabase. Os únicos retornos autorizados são /entrar, /auth/callback e /auth/callback?recuperar=1.

Antes, a autorização dependia do ambiente de prévia e do segredo CC_PREVIEW_PROOF. As migrações owner_access e consolidate_history desativam a autorização legada, mantêm os registros existentes e vinculam a permissão a uma única conta confirmada com sessão ativa. A configuração do titular fica fora do Git. SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY são usadas no servidor. LOCAL_REVIEW fica ausente da hospedagem.

## Matriz por fluxo

| Fluxo | Gravidade e achado | Tratamento | Evidência |
| --- | --- | --- | --- |
| Entrada externa | Crítica. Retorno preso à prévia e login adicional do host | Domínio de produção e três URLs exatas | Acesso anônimo à home e ao login com HTTP 200. /app retorna 307 para /entrar e /api/data retorna 401 |
| Identidade | Crítica. A permissão anterior não funcionava em produção | Autorização verificada pela página, API e RLS. Revogação em cc_private.owner_access | scripts/rls-test.mjs aplica as migrações em PostgreSQL isolado. Bloqueia outro titular, outra sessão, alteração financeira e acesso revogado. tests/preview.sql confirmou negativa no servidor remoto |
| Cadastro | Alta. Uma conta nova podia ser solicitada | Novos cadastros bloqueados no Auth, endpoint e tela | Configuração pública do Auth com disable_signup ativo e retorno 403 no endpoint |
| Senha e sessão | Alta. Recuperação exigia a prévia e não havia confirmação da nova senha | Dois campos mascarados, processamento do retorno direto e do PKCE, encerramento das outras sessões ao mudar a senha | scripts/auth-test.mjs usa um serviço Auth isolado para exercitar login, persistência, perda de sessão, recuperação, logout e Voltar. Credenciais inválidas rejeitadas em produção. O login pessoal precisa ser feito pelo titular |
| Origem e abuso | Alta. O POST de dados comparava apenas o host | Confere origem, formato e autorização. Limitador de tentativas por instância no app, além dos limites do Auth | Testes de origem diferente, intervalos de bloqueio, cookies HttpOnly e API sem sessão. Contadores locais não substituem um limitador distribuído |
| Home e plano | Média. Preço provisório, gráficos fictícios e ações sem compra | Removidos da navegação e da experiência publicada. Apenas a captura vazia é gerada em public | scripts/public.mjs confere texto, CTA e login. As capturas de resultados sintéticos ficam fora do site |
| Seleção e PWA | Alta. O arquivo pendente precisava de vínculo com a sessão | Arquivo em memória até 60 segundos, uma entrega, conferência da identidade na retirada e limpeza na saída. Sem cache de PDF | Teste de transferência pelo service worker, segunda leitura negada, navegação offline, remoção e novo registro do worker em Chrome. O compartilhamento nativo precisa de aparelho físico |
| Leitura | Média. Arquivos ilegíveis e leitura demorada | Limites de tamanho, páginas, conteúdo e tempo. Opção de preenchimento manual | scripts/flow.mjs exercita arquivo inválido, digitalização sem texto e tamanho excessivo. A execução desta auditoria incluiu também PDF protegido sintético em tmp/protected.pdf |
| Revisão | Alta. A geração anterior podia permanecer com outras datas | Descarta a geração ao trocar unidade, período, perfil ou distribuidora. Dados fiscais opcionais com orientação | Revisão de campos, troca de distribuidora, fluxo manual da Light e teste de preenchimento sem todos os lançamentos |
| Cálculo | Alta. Risco de confundir compensação e economia | Memória por vigência, bandeira por dia, separação de Fio B, iluminação e lançamentos avulsos | Regressão sintética de dezembro com R$ 163,00, R$ 570,00 sem solar, R$ 407,00 de diferença, 71,4% e 80 kWh sem compensação. tests/national.test.ts cobre 103 CNPJs, exceções, mínimo, perfil e tributos |
| Histórico e privacidade | Alta. Exposição ao voltar à sessão anterior | Início na seleção de fatura, limpeza da tela ao sair, aviso entre abas, conferência da sessão e políticas consolidadas | Inclusão, atualização no mesmo mês, edição sem consentimento de gravação, reabertura, cancelamento e exclusão em servidor isolado |
| Saída de dados | Média. Texto de teste no relatório e compartilhamento | Relatório limpo com valores e premissas disponíveis. Resumo sem códigos de instalação | PDF gerado por impressão do Chromium e conferência da área de transferência com dados sintéticos |
| Acessibilidade | Média. Risco de corte em telas curtas e texto ampliado | Quebra de linhas, campos de datas em coluna, alvos de toque, foco no erro e movimentos reduzidos | Chrome e WebKit nas telas públicas em 320, 360, 390, 430, 768, 1024 e 1440 px, texto 100% e 200%. Teclado, orientação horizontal e viewport reduzida. Área interna em Chrome com valores longos |
| Atualização nacional | Alta. Uma recarga desnecessária poderia alterar o histórico | Mantidos workflow e versão vigente | A execução [51657103657](https://github.com/kaykyinnecco-oss/ContaClara/actions/runs/51657103657) terminou com unchanged. Conferência remota de 103 empresas e 336.173 registros no manifesto ativo |
| Segurança operacional | Alta. Permissões sobrepostas e risco de cache | Política única de histórico com restrição adicional, cabeçalhos e worker sem cache | Verificação de dependências de produção sem vulnerabilidades conhecidas. As quatro ocorrências de políticas permissivas múltiplas saíram do relatório do Supabase |

## Limites da comprovação

O usuário escolhe sua senha diretamente no site. A confirmação de entrega do e-mail, instalação na tela inicial, teclado físico ou virtual real, vozes do aparelho e o fluxo autenticado pessoal não são inferidos de testes automatizados. Os testes de faturas usam apenas amostras sintéticas. A [cobertura](cobertura-aneel.csv) e as [limitações tarifárias](tarifas.md) permanecem aplicáveis. Antes de uso comercial, validar faturas autorizadas, incidências locais, suporte, provedor de e-mail, hospedagem e gateway.

Os avisos de RLS sem políticas em tabelas exclusivamente administrativas representam bloqueio intencional. O índice de plano continua para a relação de assinaturas. A [proteção do Supabase contra senhas vazadas](https://supabase.com/docs/guides/auth/password-security) exige plano superior e permanece pendente. Nenhum plano foi contratado.

## Reversão

1. Em incidente de autorização, revogar o acesso com `update cc_private.owner_access set enabled=false where singleton`. Manter RLS, cadastros fechados e cobrança desligada.
2. Para regressão de interface, reatribuir o domínio à implantação de produção validada anterior na Vercel. A revisão d023f47 usa o mesmo contrato de autorização. Uma versão anterior à migração só deve ser usada em prévia protegida.
3. Revalidar home, login, retorno de recuperação e bloqueios com sessão anônima. Restaurar o sinalizador de acesso apenas após verificar o vínculo e a correção. Não apagar contas, histórico, versões de tarifas ou sessões para reverter a interface.
