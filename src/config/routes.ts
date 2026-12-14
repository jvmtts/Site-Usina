export const expeditionPath = (slug: string) => `/expedicoes/${slug}`
export const signupPath = (slug: string) => `${expeditionPath(slug)}/inscricao`
export const EXPEDITION_PATH = expeditionPath('angra-paraty')
export const NEXT_EDITION_ID = 'proxima-edicao'
export const REGISTRATION_SECTION_ID = 'formulario'
export const REGISTRATION_TARGET = signupPath('angra-paraty')

// Endereços antigos que já foram divulgados continuam abrindo a página certa.
export const LEGACY_REDIRECTS: Record<string, string> = {
  '/inscricao': REGISTRATION_TARGET,
  '/expedicoes/monte-verde-2026': expeditionPath('monte-verde'),
  '/expedicoes/monte-verde-2026/inscricao': REGISTRATION_TARGET,
  '/expedicoes/campos-do-jordao-2026': expeditionPath('campos-do-jordao'),
  '/expedicoes/campos-do-jordao-2026/inscricao': `${expeditionPath('campos-do-jordao')}#${NEXT_EDITION_ID}`,
}
