# Condividi posizione

Sito pronto per Vercel, senza database e senza dipendenze npm. Il visitatore può selezionare **Condividi anche la mia posizione**, premere **Avvia demo** e autorizzare il browser: ricevi in Telegram latitudine, longitudine, precisione stimata e un collegamento alla mappa. La casella è facoltativa e non preselezionata; la demo funziona anche senza posizione.

La posizione viene richiesta soltanto al clic. Nessun tracciamento continuo. Il sito conferma l'invio solo quando Telegram risponde con successo. In caso di timeout, un invio può essere già arrivato: riprovare può generare un duplicato.

La home contiene un unico player **Demo** dal titolo “Chiamata 112 - Hajer Ben Ahmed”, con una durata simulata di 7:00, avvio/pausa e barra di avanzamento. È una dimostrazione visiva senza audio, dichiarata come tale in pagina. L'invio della posizione richiede la selezione esplicita della casella e un clic per avviare o riprendere la demo. La pausa non invia nulla. Dopo un invio riuscito, non vengono trasmesse altre posizioni durante la stessa apertura della pagina.

Il link `/?demo=play` avvia soltanto l'anteprima visiva: non richiede né invia coordinate. Se la casella viene deselezionata prima che il browser restituisca la posizione, l'invio viene annullato. Dopo un errore, per riprovare occorre selezionarla nuovamente e avviare o riprendere la demo.

## Collega Telegram una volta

È necessario un tuo bot per recapitare i messaggi nella tua chat. Non serve un database né un servizio email. Non condividere il token in chat e non inserirlo nei file pubblici.

Con Node.js 22 o successivo, dalla cartella del progetto:

```sh
npm run setup
```

La procedura ti guida nella creazione del bot tramite [BotFather](https://t.me/BotFather), chiede il token senza visualizzarlo e identifica la tua chat con un link personale. Salva le due variabili in `.env.local`, escluso da Git e dagli upload Vercel. Il bot deve essere dedicato a questo sito e non avere un webhook configurato. La procedura non invia messaggi di prova.

## Deploy su Vercel

1. Importa il repository/cartella del progetto in Vercel. Seleziona **Other** come framework, se richiesto. `vercel.json` configura già `npm run build` e `dist` come directory di output.
2. Nella sezione **Environment Variables**, importa il file `.env.local` creato dalla procedura. In alternativa aggiungi manualmente `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`.
3. Premi **Deploy**. Condividi il link HTTPS del sito.

Se il progetto è già online, aggiungi le variabili in **Settings → Environment Variables** e fai un nuovo deploy. Non usare prefissi `PUBLIC_`, `NEXT_PUBLIC_` o `VITE_` per queste credenziali. Il bot token deve rimanere sul server. L'invio non può funzionare prima che le due variabili siano impostate.

## Anteprima del link

Il titolo social è **Anteprima querela e chiamata con il 112**. L'immagine è `public/immagine-logo.webp` (1200 × 714); la descrizione chiarisce che si tratta di una demo. I metadati Open Graph e Twitter vengono scritti nell'HTML, senza richiedere JavaScript ai servizi che leggono il link.

La build genera URL assoluti usando `SITE_URL`, se impostata, oppure `VERCEL_PROJECT_PRODUCTION_URL`, con ripiego su `VERCEL_URL`. Sono [variabili di sistema Vercel](https://vercel.com/docs/environment-variables/system-environment-variables). Normalmente non devi impostare un dominio manualmente; se le variabili di sistema sono disattivate, abilita la loro esposizione oppure imposta `SITE_URL=https://tuo-dominio`.

Dopo il deploy, verifica che il sito e `/immagine-logo.webp` siano accessibili senza login, poi incolla il link pubblico in WhatsApp. L'anteprima effettiva va verificata sul sito pubblico; localhost non è raggiungibile dai servizi esterni.

## Prova locale

```sh
npm run dev
```

Apri <http://localhost:3000>. La geolocalizzazione richiede HTTPS, con l'eccezione di localhost. L'accesso da telefono a un semplice IP HTTP locale non funziona: usa l'URL HTTPS Vercel. Per ricevere messaggi anche in locale, completa prima `npm run setup`.

## Verifica

```sh
npm test
```

I test usano un Telegram simulato: verificano invio, coordinate, errori, credenziali mancanti, richieste da altri siti e limite dei tentativi senza inviare posizioni reali. Dopo il deploy verifica una condivisione reale da telefono e la ricezione nella tua chat Telegram.

## Comportamento e limiti

- Il messaggio contiene coordinate numeriche copiabili e il pulsante **Apri sulla mappa**. Non raccoglie nome, email o numero di telefono del visitatore.
- Le coordinate non vengono salvate dall'app in file o database; il messaggio rimane nella tua chat Telegram finché non lo elimini. Vercel e Telegram gestiscono i propri dati operativi secondo le rispettive impostazioni e condizioni.
- Le coordinate reali compaiono nella pagina solo dopo un invio riuscito.
- La posizione è quella fornita dal dispositivo e può essere approssimativa o simulata. Non certifica la presenza fisica di una persona.
- Il destinatario è configurato soltanto sul server. I visitatori non possono scegliere altre chat.
- L'API controlla formato, dimensione e intervallo delle coordinate e rifiuta richieste browser da altri siti. Il limite di 5 richieste al minuto per IP è in memoria per istanza, quindi non è un limite globale tra tutte le istanze Vercel. Se condividi pubblicamente il link su larga scala, configura anche il rate limiting nel firewall di Vercel.

Documentazione: [Vercel Functions Node.js](https://vercel.com/docs/functions/runtimes/node-js), [configurazione Vercel](https://vercel.com/docs/project-configuration/vercel-json), [Telegram Bot API](https://core.telegram.org/bots/api#sendmessage).
