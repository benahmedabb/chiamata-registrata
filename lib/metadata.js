export function getSiteOrigin(env = process.env) {
  const configured = env.SITE_URL?.trim() || env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || env.VERCEL_URL?.trim();
  if (!configured && env.VERCEL) {
    throw new Error('URL pubblico mancante: abilita le variabili di sistema Vercel oppure imposta SITE_URL.');
  }
  const value = configured || `http://localhost:${env.PORT || 3000}`;
  const url = new URL(value.includes('://') ? value : `https://${value}`);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('SITE_URL deve essere un indirizzo HTTP o HTTPS senza credenziali.');
  }
  if (env.VERCEL && (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error('Il deploy richiede un SITE_URL pubblico HTTPS.');
  }
  return url.origin;
}

export function renderMetadata(html, origin) {
  const escaped = origin.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return html.replaceAll('__SITE_ORIGIN__', escaped);
}
