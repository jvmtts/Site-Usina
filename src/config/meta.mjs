// Pixel da Meta "Site Usina do Jet" (portfólio Usina do Jet). O ID não é segredo: vai no navegador.
// O token da API de Conversões fica só na Vercel, em META_CAPI_TOKEN.
export const META_PIXEL_ID = '712993237693942'

// Eventos que o navegador pode repassar ao servidor. Purchase fica de fora: só o servidor manda,
// quando o Mercado Pago confirma o pagamento.
export const BROWSER_EVENTS = ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout']

// Escolha do aviso de cookies (LGPD). Fica num cookie para o servidor também respeitar.
export const CONSENT_COOKIE = 'usina_cookies'
