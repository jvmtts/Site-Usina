# Contas da loja

1. No Supabase, aplique a migração `supabase/migrations/20261126203000_loja_contas.sql` e deixe o esquema `public` disponível na Data API. A migração já limita o acesso às linhas do próprio cliente e deixa os pedidos em leitura para a conta.
2. Em **Authentication → Sign In / Providers → Email**, habilite cadastro por e-mail e confirmação de e-mail. Configure um SMTP de envio, com remetente autorizado. Em **URL Configuration**, configure o domínio em **Site URL** e autorize a URL exata `https://www.usinadojet.com.br/conta/confirmar` em **Redirect URLs**. Para testar em outra origem, autorize também a URL exata daquele ambiente, como `http://localhost:5173/conta/confirmar`. Use um projeto Supabase separado para testes.
3. Nos modelos de e-mail abaixo, mantenha o fragmento `#token_hash=...`. Desative o rastreamento de cliques do SMTP para esses e-mails.

**Confirm signup**

```html
<p>Confirme seu cadastro na loja da Usina do Jet.</p>
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email">Confirmar e-mail</a></p>
```

**Reset password**

```html
<p>Use o link abaixo para criar uma nova senha para sua conta.</p>
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=recovery">Redefinir senha</a></p>
```

4. Configure as duas variáveis em `.env.local` para desenvolvimento, ou no ambiente do projeto na Vercel.

```dotenv
LOJA_SUPABASE_URL=https://SEU-PROJETO.supabase.co
LOJA_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Com a configuração preenchida, abra o site pelo domínio HTTPS ou pela URL local de loopback. Confirme uma conta de teste pelo link real, entre de novo em outro navegador e confira a sincronização do carrinho e dos favoritos. Salve dois endereços para testar a troca e a remoção do padrão. Solicite também um e-mail de recuperação e teste o acesso com a nova senha.

Execute `npm run test:shop` para testar o contrato da API sem o Supabase. O histórico depende de registros em `shop_orders`; a integração que cria pedidos ainda precisa ser conectada.

[Modelos de e-mail do Supabase](https://supabase.com/docs/guides/auth/auth-email-templates) · [SMTP personalizado](https://supabase.com/docs/guides/auth/auth-smtp)


## Entrar com Google

1. No Google Auth Platform, crie um cliente OAuth do tipo **Aplicativo da Web**. Na lista de URIs de redirecionamento do Google, adicione a URL de callback exibida pelo provedor Google no Supabase, no formato `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
2. Em **Authentication → Sign In / Providers → Google**, habilite o provedor e salve o Client ID e o Client Secret no Supabase.
3. Em **Authentication → URL Configuration**, inclua o endereço exato do ambiente seguido de `/api/loja` em **Redirect URLs**. Use, por exemplo, `http://localhost:5173/api/loja` ou `https://site-usina-khaki.vercel.app/api/loja`.
4. Defina `LOJA_GOOGLE_LOGIN=true` no ambiente correspondente. Reinicie o Vite ou gere um novo deploy na Vercel para ativar o botão.

Se o aplicativo Google estiver em modo de teste, adicione as contas de teste antes de entrar pela vitrine.

[Configuração do Google no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Testar o pedido sem cobrança

A revisão mostra **Simular pagamento** para uma conta de teste com e-mail confirmado. Selecione um endereço e o frete. O pedido aparece em **Meus pedidos** e em **Pedidos da loja** no Portal com uma referência `TESTE-…`. A simulação mantém o carrinho para repetir o teste e não altera estoque nem envia pagamentos.

1. Aplique as migrações da loja em ordem, incluindo a do Portal, `20261201162000_loja_pagamento_teste.sql` e `20261201190000_loja_pedido_cliente.sql` (nome, e-mail, endereço e itens do cliente no pedido). Publique o Site e o Portal logo depois desta última: ela troca a assinatura de `shop_save_test_order`.
2. Gere um token exclusivo de 32 bytes em formato base64url. No SQL Editor do Supabase, grave apenas o SHA-256 hexadecimal do token.

```sql
insert into shop_private.checkout_test_credentials (token_hash)
values (decode('<SHA256_HEXADECIMAL_DO_TOKEN>', 'hex'))
on conflict (singleton) do update set token_hash = excluded.token_hash;
```

3. No ambiente do Site-Usina, configure `LOJA_PEDIDO_TESTE_EMAIL` com o e-mail da conta autorizada e `LOJA_PEDIDO_TESTE_TOKEN` com o token original. Use variáveis de servidor. Para desativar o botão, remova uma dessas variáveis e publique o Site novamente.
4. Para testar no Portal, configure a conexão da área **Pedidos da loja** com o mesmo Supabase antes de simular a postagem. Use os pedidos com prefixo `TESTE-` para fazer a conferência.

## Itens esgotados no carrinho

Aplique `20261202200000_loja_memoria_carrinho.sql` antes de publicar a versão do carrinho. A migração acrescenta a descrição visual do item às linhas da conta. O estoque e o preço continuam vindo do catálogo. Uma linha salva que esgotar fica no carrinho e sai da revisão, do frete e do total até voltar a estar disponível.
