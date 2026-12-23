/* Codici dei buoni: lettura da PDF e immagini, disegno del codice a barre Code 128.
   Tutto avviene sul telefono. pdf.js (cartella pdfjs/, versione 6.5.438) si carica solo quando serve. */
const Codici = (() => {
const MODELLI = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 " +
  "113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 " +
  "232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 " +
  "211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 " +
  "121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 " +
  "114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
  "114131 311141 411131 211412 211214 211232 2331112").split(" ");
const START_B = 104, START_C = 105, STOP = 106;

/* Spazi tolti; vuoto se non c'è codice. */
function pulisci(s) {
  const c = String(s || "").replace(/\s+/g, "");
  if (c && !/^[\x21-\x7e]{4,40}$/.test(c)) throw new Error("Il codice deve avere da 4 a 40 caratteri, senza accenti.");
  return c;
}
/* Larghezze alternate barra/spazio. Variante C (cifre a coppie) come nei buoni Q8, altrimenti B. */
function larghezze(testo) {
  const c = /^(\d\d)+$/.test(testo);
  const dati = c ? testo.match(/\d\d/g).map(Number) : [...testo].map((x) => x.charCodeAt(0) - 32);
  const v = [c ? START_C : START_B, ...dati];
  v.push(v.reduce((s, x, i) => s + x * Math.max(i, 1), 0) % 103, STOP);
  return v.map((x) => MODELLI[x]).join("").split("").map(Number);
}
/* Ogni modulo occupa un numero intero di pixel: barre nitide. 10 moduli bianchi per lato. */
function disegna(canvas, testo, largo) {
  const l = larghezze(testo), dpr = window.devicePixelRatio || 1;
  const moduli = l.reduce((s, x) => s + x, 20);
  const px = Math.max(1, Math.floor(largo * dpr / moduli));
  canvas.width = moduli * px;
  canvas.height = Math.round(140 * dpr);
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#000";
  let x = 10 * px;
  l.forEach((n, i) => { if (i % 2 === 0) g.fillRect(x, 0, n * px, canvas.height); x += n * px; });
}

/* Campi riconosciuti nel testo. Provato sui buoni Q8 Ticketfuel. */
function daTesto(t) {
  const r = {};
  const imp = /\bImporto\s*:?\s*€?\s*(\d{1,5}(?:[.,]\d{2})?)(?![\d.,])/i.exec(t);
  if (imp) r.valore = imp[1].replace(".", ",");
  const sc = /\b(?:Fine\s+validit(?:à|a'?|a\u0300)|Scadenza)\s*:?\s*(\d{2})[\/.-](\d{2})[\/.-](\d{4})/i.exec(t);
  if (sc && +sc[1] >= 1 && +sc[1] <= 31 && +sc[2] >= 1 && +sc[2] <= 12) r.scadenza = `${sc[3]}-${sc[2]}-${sc[1]}`;
  const cod = /\bCodice\s*:?\s*(\d{8,20})(?!\d)/i.exec(t);
  if (/\bQ8\b/i.test(t)) r.marca = "Q8";
  /* I codici Q8 hanno 12 cifre: senza la voce "Codice" va bene solo se il numero è uno solo. */
  const dodici = new Set(t.match(/(?<!\d)\d{12}(?!\d)/g));
  if (cod) r.codice = cod[1];
  else if (r.marca && dodici.size === 1) r.codice = [...dodici][0];
  return r;
}
async function daPdf(file) {
  const pdfjs = await import("./pdfjs/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "pdfjs/pdf.worker.min.mjs";
  const lavoro = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await lavoro.promise;
    let t = "";
    for (let i = 1; i <= Math.min(doc.numPages, 5); i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      t += c.items.map((x) => (x.str || "") + (x.hasEOL ? "\n" : "")).join("") + "\n";
    }
    return daTesto(t);
  } finally { lavoro.destroy(); }
}
/* Il lettore di Android può non vedere il codice in un'immagine grande e trovarlo se è più piccola
   o ritagliata: si prova con più dimensioni, poi con fasce orizzontali sovrapposte. */
async function daImmagine(file) {
  if (!window.BarcodeDetector) return {};
  const lettore = new BarcodeDetector();
  const img = await createImageBitmap(file);
  const lato = Math.max(img.width, img.height), fascia = Math.ceil(img.height / 3);
  const prove = [2400, 1200, 1800, 800].filter((m, i) => !i || m < lato)
    .map((m) => ({ y: 0, h: img.height, k: Math.min(1, m / lato) }));
  for (let i = 0; i < 5; i++) prove.push({ y: Math.round(i * fascia / 2), h: fascia, k: Math.min(1, 1600 / img.width) });
  const c = document.createElement("canvas"), g = c.getContext("2d");
  let altro = null;
  try {
    for (const { y, h, k } of prove) {
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(h * k));
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, y, img.width, h, 0, 0, c.width, c.height);
      const trovati = await lettore.detect(c);
      const buono = trovati.find((x) => x.format === "code_128");
      if (buono) return { codice: pulisci(buono.rawValue) };
      altro ??= trovati[0]?.format;
    }
    /* Un altro tipo di codice ridisegnato come Code 128 non sarebbe uguale all'originale. */
    return altro ? { altro } : {};
  } finally { img.close(); }
}
const leggi = (file) => (file.type === "application/pdf" ? daPdf(file) : daImmagine(file));

return { pulisci, larghezze, disegna, daTesto, leggi };
})();
