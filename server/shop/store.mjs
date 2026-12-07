// Calls a store function in Supabase with the server's checkout token (never exposed to the browser).
export function store(name, args, env) {
  return fetch(new URL('/rest/v1/rpc/' + name, env.LOJA_SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: env.LOJA_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: env.LOJA_CHECKOUT_TOKEN, ...args }),
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  })
}
