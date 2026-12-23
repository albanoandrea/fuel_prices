/* Disegno del codice a barre Code 128 dal numero scritto sul buono. */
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

return { pulisci, larghezze, disegna };
})();
