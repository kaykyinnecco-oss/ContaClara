# Ativação do código por e-mail

A produção usa links enquanto CC_EMAIL_OTP estiver ausente ou false. O código usa verifyOtp com signup e recovery. Não ative com os templates padrão.

1. Verifique o domínio remetente no Resend, incluindo os registros DNS solicitados. Crie uma chave de envio restrita ao domínio.
2. No [SMTP do projeto](https://supabase.com/dashboard/project/neqhpywfnlkbhwalynwr/auth/smtp), informe Conta Clara, remetente do domínio verificado, smtp.resend.com, porta 465, usuário resend e a chave apenas no campo Password. Mantenha o intervalo de 60 segundos. Desligue o rastreamento de cliques.
3. No [provedor Email](https://supabase.com/dashboard/project/neqhpywfnlkbhwalynwr/auth/providers), mantenha confirmação obrigatória, ajuste Email OTP Length para 6 e Email OTP Expiration para 600 segundos. Confira as cotas de envio em Rate Limits.
4. Primeiro valide em projeto isolado. No [editor de e-mails](https://supabase.com/dashboard/project/neqhpywfnlkbhwalynwr/auth/templates), use confirmation.html em Confirm signup com assunto “Confirme seu e-mail no Conta Clara” e recovery.html em Reset password com assunto “Recupere sua senha do Conta Clara”. Nunca inclua o código no assunto.
5. Para a transição sem interrupção, inclua temporariamente também um link com href="{{ .ConfirmationURL }}" em ambos os HTMLs, com a orientação de usá-lo apenas se a tela não pedir código e no navegador de origem. Confira o recebimento externo. Depois configure CC_EMAIL_OTP=true no ambiente Production da Vercel e faça novo deploy. Teste ambos os códigos com endereço externo controlado, inclusive reenvio e invalidação, e só então remova os links temporários. Para voltar ao modo anterior, recoloque primeiro os dois links.
6. CC_AUTH_KEY é um segredo independente de servidor. O SHA-256 do valor em UTF-8 deve coincidir com cc_private.auth_config.digest. Nunca publique o valor. Aplicar a migração antes da publicação.

[Supabase](https://supabase.com/docs/guides/auth/auth-email-templates) · [Resend](https://resend.com/docs/send-with-supabase-smtp)
