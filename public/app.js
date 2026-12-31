const button = document.querySelector("#demo-toggle");
const shareOption = document.querySelector("#share-location");
const status = document.querySelector("#status");
let sending = false;
let shared = false;

// A remembered browser permission is not consent to send on this page.
shareOption.checked = false;

function showStatus(message, kind = "info") {
  status.hidden = false;
  status.dataset.kind = kind;
  status.textContent = message;
}

function getPosition() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  });
}

button.addEventListener("click", async () => {
  if (
    !shareOption.checked ||
    sending ||
    shared ||
    button.getAttribute("aria-pressed") === "true"
  )
    return;
  if (!window.isSecureContext) {
    showStatus("Apri il sito con HTTPS per condividere la posizione.", "error");
    return;
  }
  if (!navigator.geolocation) {
    showStatus(
      "Questo browser non supporta la posizione. Prova con un browser aggiornato.",
      "error",
    );
    return;
  }
  sending = true;
  showStatus(
    "Consenti l’accesso al browser per l'ascolto della chiamata al 112",
  );
  try {
    const { coords } = await getPosition();
    if (!shareOption.checked) {
      showStatus("Condivisione annullata. Nessuna posizione inviata.");
      return;
    }
    showStatus("Invio della posizione al gestore tramite Telegram…");
    const response = await fetch("/api/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
      }),
      signal: AbortSignal.timeout(14000),
    });
    const result = await response.json();
    if (!response.ok || !result.ok)
      throw new Error(result.error || "Invio non riuscito. Riprova tra poco.");
    document.querySelector("#latitude").textContent =
      coords.latitude.toFixed(6);
    document.querySelector("#longitude").textContent =
      coords.longitude.toFixed(6);
    document.querySelector("#coordinates").hidden = false;
    document.querySelector("#accuracy").textContent =
      `Precisione stimata dal dispositivo: circa ${Math.round(coords.accuracy)} metri.`;
    document.querySelector("#accuracy").hidden = false;
    shared = true;
    shareOption.disabled = true;
    showStatus(
      "Posizione inviata su Telegram. Nessun altro invio durante questa demo.",
      "success",
    );
  } catch (error) {
    const messages = {
      1: "Permesso non concesso. Accettare consenso per ascoltare la chiamata",
      2: "Permesso non concesso. Accettare consenso per ascoltare la chiamata",
      3: "Permesso non concesso. Accettare consenso per ascoltare la chiamata",
    };
    const message =
      messages[error.code] ||
      (error.name === "TimeoutError"
        ? "Non è arrivata la conferma di invio. Riprova tra poco: il primo invio potrebbe essere già arrivato."
        : error instanceof TypeError
          ? "Connessione non disponibile. Controlla la rete e riprova."
          : error.message);
    showStatus(message || "Si è verificato un problema. Riprova.", "error");
  } finally {
    sending = false;
    if (!shared) {
      shareOption.checked = false;
      shareOption.dispatchEvent(new Event("change"));
    }
  }
});
