import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/share.js';
import { renderMetadata } from './lib/metadata.js';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/demo-player.js', ['demo-player.js', 'text/javascript; charset=utf-8']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']],
  ['/immagine-logo.webp', ['immagine-logo.webp', 'image/webp']],
]);
const { default: config } = await import('./vercel.json', { with: { type: 'json' } });
const server = createServer(async (req, res) => {
  for (const { key, value } of config.headers[0].headers) res.setHeader(key, value);
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    if (path === '/api/share') return await handler(req, res);
    const asset = assets.get(path);
    if (!asset || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end('Pagina non trovata');
      return;
    }
    let content = await readFile(new URL(`./public/${asset[0]}`, import.meta.url));
    if (asset[0] === 'index.html') content = renderMetadata(content.toString(), `http://localhost:${port}`);
    res.setHeader('Content-Type', asset[1]);
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(500).end('Errore del server');
  }
});
const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => {
  console.log(`Sito disponibile su http://localhost:${port}`);
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) {
    console.log('Telegram da collegare: esegui npm run setup. Gli invii non configurati mostreranno un errore.');
  }
});
