function reply(res, code, payload) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  if (Number(req.headers['content-length']) > 1024) throw new Error('size');
  if (req.body !== undefined) {
    const raw = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body.toString() : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > 1024) throw new Error('size');
    return JSON.parse(raw);
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 1024) throw new Error('size');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function createShareHandler({ env = process.env, fetchImpl = fetch, now = Date.now } = {}) {
  // Best-effort protection per running instance; no permanent IP storage.
  const requests = new Map();
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return reply(res, 405, { error: 'Metodo non consentito.' });
    }
    try {
      if (req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) {
        return reply(res, 403, { error: 'Richiesta non consentita.' });
      }
    } catch {
      return reply(res, 403, { error: 'Origine non valida.' });
    }
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
      return reply(res, 415, { error: 'Formato della richiesta non valido.' });
    }
    let data;
    try { data = await readBody(req); }
    catch (error) { return reply(res, error.message === 'size' ? 413 : 400, { error: 'Dati della richiesta non validi.' }); }
    const { latitude, longitude, accuracy } = data || {};
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        (accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0))) {
      return reply(res, 400, { error: 'Coordinate non valide.' });
    }
    const token = env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = env.TELEGRAM_CHAT_ID?.trim();
    if (!token || !chatId) {
      return reply(res, 503, { error: 'Il servizio non è ancora configurato. Avvisa chi ti ha inviato il link.' });
    }
    const currentTime = now();
    for (const [key, value] of requests) if (value.reset <= currentTime) requests.delete(key);
    const ip = (env.VERCEL ? req.headers['x-forwarded-for']?.split(',')[0].trim() : req.socket?.remoteAddress) || 'unknown';
    const bucket = requests.get(ip) || { count: 0, reset: currentTime + 60000 };
    if (bucket.count >= 5 || (!requests.has(ip) && requests.size >= 10000)) {
      res.setHeader('Retry-After', '60');
      return reply(res, 429, { error: 'Troppi tentativi. Attendi un minuto e riprova.' });
    }
    bucket.count += 1;
    requests.set(ip, bucket);

    const mapsUrl = `https://www.google.com/maps?q=${latitude},${longitude}`;
    const message = [
      '📍 Nuova posizione condivisa', '',
      `Latitudine: ${latitude}`, `Longitudine: ${longitude}`,
      ...(accuracy === undefined ? [] : [`Precisione stimata: ${Math.round(accuracy)} m`]),
      `Ricevuta: ${new Date(currentTime).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })} (ora italiana)`,
      '', mapsUrl,
    ].join('\n');
    try {
      const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId, text: message,
          link_preview_options: { is_disabled: true },
          reply_markup: { inline_keyboard: [[{ text: '📍 Apri sulla mappa', url: mapsUrl }]] },
        }),
        signal: AbortSignal.timeout(9000),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        // Never log the request URL, bot token, coordinates, or upstream payload.
        console.error('Telegram delivery failed', { status: response.status, code: result.error_code });
        return reply(res, 502, { error: 'Telegram non ha confermato la ricezione. Riprova tra poco.' });
      }
      return reply(res, 200, { ok: true });
    } catch {
      return reply(res, 502, { error: 'Non è arrivata la conferma da Telegram. Riprova tra poco: il primo invio potrebbe essere già arrivato.' });
    }
  };
}
