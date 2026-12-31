import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { writeFile, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

let muted = false;
const output = new Writable({ write(chunk, encoding, callback) {
  if (!muted) process.stdout.write(chunk, encoding);
  callback();
} });
const rl = createInterface({ input: process.stdin, output, terminal: true });

async function callTelegram(token, method) {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { signal: AbortSignal.timeout(10000) });
  } catch { throw new Error('Telegram non è raggiungibile. Controlla la connessione e riprova.'); }
  const data = await response.json();
  if (!response.ok || !data.ok) {
    const code = data.error_code || response.status;
    if (code === 401 || code === 404) {
      throw new Error(`Telegram non riconosce il token (HTTP ${code}). Copia il token completo da BotFather e riprova.`);
    }
    throw new Error(code === 409
      ? 'Questo bot ha già un webhook o un altro collegamento attivo. Usa un bot dedicato a questo sito.'
      : `Telegram ha rifiutato la richiesta (HTTP ${code}). Riprova tra poco.`);
  }
  return data.result;
}

try {
  console.log('\nCollega Telegram (nessun database necessario).');
  console.log('1. Apri https://t.me/BotFather e invia /newbot.');
  console.log('2. Scegli nome e username, poi copia il token fornito da BotFather.\n');
  process.stdout.write('Incolla il token (rimane nascosto): ');
  muted = true;
  const token = (await rl.question('')).trim();
  muted = false;
  process.stdout.write('\n');
  if (!/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error('Il formato del token non è valido.');
  const bot = await callTelegram(token, 'getMe');
  const code = randomBytes(8).toString('hex');
  console.log(`\n3. Apri https://t.me/${bot.username}?start=${code} e premi AVVIA.`);
  await rl.question('Quando hai premuto AVVIA, premi Invio qui. ');
  const updates = await callTelegram(token, 'getUpdates');
  const matches = updates.filter(({ message }) => message?.chat?.type === 'private' && message.text === `/start ${code}`);
  const chats = [...new Set(matches.map(({ message }) => String(message.chat.id)))];
  if (chats.length !== 1) throw new Error('Chat non identificata. Rilancia la procedura e apri il nuovo link prima di premere Invio.');
  const file = new URL('../.env.local', import.meta.url);
  let exists = false;
  try { await access(file); exists = true; } catch {}
  if (exists && (await rl.question('.env.local esiste già. Sostituirlo? [s/N] ')).trim().toLowerCase() !== 's') {
    throw new Error('File esistente lasciato invariato.');
  }
  await writeFile(file, `TELEGRAM_BOT_TOKEN=${token}\nTELEGRAM_CHAT_ID=${chats[0]}\n`, { mode: 0o600 });
  console.log('\nCollegamento completato. Credenziali salvate in .env.local (escluso da Git).');
  console.log('In Vercel → New Project → Environment Variables, importa .env.local prima di fare Deploy.');
  console.log('Per provare in locale: npm run dev');
} catch (error) {
  muted = false;
  console.error(`\n${error.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
}
