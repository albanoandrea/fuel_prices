/* Sezione "Buoni": il codice si scrive a mano e l'app disegna il codice a barre.
   Dati e utilizzi stanno in IndexedDB, con una copia facoltativa in buoni.json in una cartella del telefono.
   Niente viene inviato in rete. Usa $, esc, store e MESI di index.html e Codici di codici.js. Importi in centesimi. */
(() => {
const ARCHIVIO = "buoni.json";
const GIORNI_AVVISO = 30;
let dir = null;          // cartella per la copia, facoltativa
let buoni = [];
let daSalvare = false;   // true se buoni.json nella cartella non è aggiornato
let aperto = null;
let inModifica = null;
let archivioAperto = false;
let occupato = false;

/* IndexedDB: un solo archivio chiave/valore (localStorage non può contenere la cartella). */
let dbP = null;
function db() {
  dbP ??= new Promise((ok, ko) => {
    const r = indexedDB.open("buoni", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  return dbP;
}
async function leggi(k) {
  const d = await db();
  return new Promise((ok, ko) => {
    const r = d.transaction("kv").objectStore("kv").get(k);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function scrivi(valori) {
  const d = await db();
  return new Promise((ok, ko) => {
    const t = d.transaction("kv", "readwrite");
    for (const [k, v] of Object.entries(valori)) t.objectStore("kv").put(v, k);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => ko(t.error);
  });
}

/* Importi e date */
const euro = (c) => `${(c / 100).toFixed(2).replace(".", ",")} €`;
function centesimi(s) {
  const m = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(String(s).replace(/[\s€]/g, ""));
  const c = m ? +m[1] * 100 + +(m[2] || "").padEnd(2, "0") : 0;
  if (!c) throw new Error("Scrivi un importo valido, per esempio 25,50.");
  return c;
}
function oggi() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dataBreve(iso) { const [a, m, g] = iso.split("-"); return `${+g} ${MESI[m - 1]} ${a}`; }
const giorniA = (iso) => Math.round((Date.parse(iso) - Date.parse(oggi())) / 86400000);
const usato = (b) => b.usi.reduce((s, u) => s + u.cent, 0);
const resto = (b) => b.valore - usato(b);
const scaduto = (b) => !!b.scadenza && giorniA(b.scadenza) < 0;
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Messaggi */
let msgTimer;
function msg(t) {
  const m = $("#bmsg");
  clearTimeout(msgTimer);
  m.textContent = t; m.hidden = !t;
  if (t) msgTimer = setTimeout(() => { m.hidden = true; }, 7000);
}
/* Un'operazione alla volta: un doppio tocco non deve salvare due volte. */
async function esegui(fn) {
  if (occupato) return;
  occupato = true; msg("");
  try { await fn(); }
  catch (e) { if (e.name !== "AbortError") { console.error(e); msg(e.message || "Qualcosa non ha funzionato."); } }
  finally { occupato = false; }
}

/* Cartella */
async function permesso(d) {
  const o = { mode: "readwrite" };
  return (await d.queryPermission(o)) === "granted" || (await d.requestPermission(o)) === "granted";
}
async function serveCartella() {
  if (!dir) throw new Error("Prima scegli la cartella per la copia.");
  if (!(await permesso(dir))) throw new Error("Senza il permesso per la cartella non posso salvare la copia dei buoni.");
}
async function scriviFile(d, nome, contenuto) {
  const h = await d.getFileHandle(nome, { create: true });
  const w = await h.createWritable();
  try { await w.write(contenuto); await w.close(); }
  catch (e) { await w.abort().catch(() => {}); throw e; }
}
async function leggiFile(d, nome) {
  try { return await (await d.getFileHandle(nome)).getFile(); }
  catch (e) { if (e.name === "NotFoundError") return null; throw e; }
}
async function salvaArchivio() {
  await serveCartella();
  await scriviFile(dir, ARCHIVIO, JSON.stringify({ versione: 1, buoni }, null, 2));
  daSalvare = false;
  await scrivi({ daSalvare });
}
/* Prima sul telefono (IndexedDB), poi nella cartella, se c'è. Se la seconda copia fallisce resta un avviso. */
async function salva(nuovi) {
  await scrivi({ buoni: nuovi, daSalvare: !!dir });
  buoni = nuovi; daSalvare = !!dir;
  navigator.storage?.persist?.().catch(() => {});
  if (dir) try { await salvaArchivio(); } catch (e) { console.error(e); }
  disegna();
}
function valido(b) {
  const cent = (n) => Number.isInteger(n) && n > 0;
  const giorno = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  return b && typeof b.id === "string" && cent(b.valore) &&
    (!b.scadenza || giorno(b.scadenza)) && (!b.codice || typeof b.codice === "string") && Array.isArray(b.usi) &&
    b.usi.every((u) => u && typeof u.id === "string" && cent(u.cent) && giorno(u.data));
}
async function leggiArchivio(d) {
  const f = await leggiFile(d, ARCHIVIO);
  if (!f) return [];
  let a = null;
  try { a = JSON.parse(await f.text()).buoni; } catch (e) {}
  if (!Array.isArray(a) || !a.every(valido)) {
    throw new Error("In questa cartella c'è un buoni.json che non riesco a leggere. Spostalo o scegli un'altra cartella.");
  }
  return a;
}
async function scegliCartella() {
  const nuova = await window.showDirectoryPicker({ id: "buoni", mode: "readwrite", startIn: "documents" });
  if (!(await permesso(nuova))) throw new Error("Senza il permesso non posso usare quella cartella.");
  const trovati = await leggiArchivio(nuova);
  const unione = new Map(trovati.map((b) => [b.id, b]));
  for (const b of buoni) if (!(unione.get(b.id)?.mod > b.mod)) unione.set(b.id, b);
  await scrivi({ dir: nuova });
  dir = nuova;
  await salva([...unione.values()]);
  if (trovati.length) msg(`Buoni trovati nella cartella: ${trovati.length}.`);
}

/* Schermata */
function scadenzaHtml(b) {
  if (!b.scadenza) return "Senza scadenza";
  const g = giorniA(b.scadenza), d = dataBreve(b.scadenza);
  if (g < 0) return `<span class="old">Scaduto il ${d}</span>`;
  if (g > GIORNI_AVVISO) return `Scade il ${d}`;
  return `<span class="old d">Scade ${g === 0 ? "oggi" : g === 1 ? "domani" : `tra ${g} giorni`} (${d})</span>`;
}
function dettaglio(b) {
  const usi = [...b.usi].sort((x, y) => y.data.localeCompare(x.data));
  return `<div class="detail">
    ${b.note ? `<p class="bnote">${esc(b.note)}</p>` : ""}
    <p class="code">${b.codice ? `Codice: ${esc(aGruppi(b.codice))}` : "Manca il codice: scrivilo con Modifica."}</p>
    <div class="actions">
      ${b.codice ? `<button class="btn primary" data-b="mostra">Mostra codice a barre</button>` : ""}
      <button class="btn${b.codice ? "" : " primary"}" data-b="modifica">Modifica</button>
      <button class="btn danger" data-b="elimina">Elimina</button>
    </div>
    ${resto(b) > 0 ? `<form class="buso" data-uso>
      <label class="nick">Importo usato (€)<input name="cent" inputmode="decimal" autocomplete="off" required placeholder="${esc(euro(resto(b)))}"></label>
      <label class="nick">Data<input name="data" type="date" required max="${oggi()}" value="${oggi()}"></label>
      <button class="btn primary">Segna utilizzo</button>
      <button class="btn" type="button" data-b="tutto">Usa tutto il resto</button>
    </form>` : ""}
    ${usi.length ? `<table class="busi">${usi.map((u) => `<tr><td>${dataBreve(u.data)}</td><td class="p">${euro(u.cent)}</td>
      <td class="dt"><button class="btn danger" data-b="togliuso" data-uid="${esc(u.id)}" aria-label="Togli l'utilizzo di ${euro(u.cent)}">Togli</button></td></tr>`).join("")}</table>` : ""}
  </div>`;
}
function riga(b) {
  const r = resto(b);
  return `<li class="row" data-buono="${esc(b.id)}">
    <button class="row-main" data-b="espandi" aria-expanded="${aperto === b.id}">
      <div>
        <div class="name">${esc(b.marca || "Buono benzina")}</div>
        <div class="meta">Usati ${euro(usato(b))} di ${euro(b.valore)}</div>
        <div class="info">${scadenzaHtml(b)}</div>
      </div>
      <div class="totem${r ? "" : " none"}"><span class="big">${(r / 100).toFixed(2).replace(".", ",")}</span><span class="mode">€ rimasti</span></div>
    </button>
    ${aperto === b.id ? dettaglio(b) : ""}
  </li>`;
}
function disegna() {
  const v = $("#buoni");
  const ordina = (a, b) => (a.scadenza || "9999").localeCompare(b.scadenza || "9999");
  const attivi = buoni.filter((b) => resto(b) > 0 && !scaduto(b)).sort(ordina);
  const vecchi = buoni.filter((b) => !attivi.includes(b)).sort(ordina).reverse();
  v.innerHTML = `
    ${daSalvare ? `<div class="warn"><strong>Copia nella cartella non aggiornata</strong>
      <div class="actions"><button class="btn" data-b="risalva">Salva ora</button></div></div>` : ""}
    ${attivi.length
      ? `<p class="btot">Ancora da usare: <strong>${euro(attivi.reduce((s, b) => s + resto(b), 0))}</strong></p><ul class="list">${attivi.map(riga).join("")}</ul>`
      : `<div class="empty"><p>Nessun buono da usare.</p></div>`}
    <button class="btn add" data-b="nuovo">Aggiungi un buono</button>
    ${vecchi.length ? `<details class="barch"${archivioAperto ? " open" : ""}><summary>Finiti o scaduti (${vecchi.length})</summary><ul class="list">${vecchi.map(riga).join("")}</ul></details>` : ""}
    ${!window.showDirectoryPicker ? "" : dir
      ? `<p class="bcart">Copia di sicurezza nella cartella: ${esc(dir.name)} <button class="btn" data-b="cartella">Cambia</button></p>`
      : `<p class="bcart">I buoni sono solo in Chrome: se cancelli i suoi dati, li perdi. Scegli una cartella del telefono per tenerne una copia, o per recuperare quelli già salvati lì.</p>
        <button class="btn" data-b="cartella">Scegli la cartella</button>`}`;
}

/* Codice a schermo intero, da mostrare o da digitare al self */
const aGruppi = (c) => (/^\d+$/.test(c) ? c.replace(/(\d{4})(?=\d)/g, "$1 ") : c);
let sveglio = null;
async function tieniAcceso() {
  try { sveglio = await navigator.wakeLock?.request("screen"); } catch (e) {}
  if ($("#bcodice").hidden) lasciaSpegnere();
}
function lasciaSpegnere() { sveglio?.release().catch(() => {}); sveglio = null; }
function mostra(b) {
  $("#bcnome").textContent = b.marca || "Buono benzina";
  $("#bcnum").textContent = aGruppi(b.codice);
  $("#bcresto").textContent = `Restano ${euro(resto(b))}`;
  $("#bcself").hidden = !/^q8$/i.test(b.marca);
  $("#bcodice").hidden = false;
  Codici.disegna($("#bcbarre"), b.codice, $("#bcodice .inner").clientWidth);
  tieniAcceso();
}
$("#bcchiudi").onclick = () => { $("#bcodice").hidden = true; lasciaSpegnere(); };
/* Android toglie il blocco dello schermo quando si cambia app. */
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !$("#bcodice").hidden) tieniAcceso();
});

/* Anteprima del codice a barre mentre scrivi il numero */
function anteprima() {
  let c = "";
  try { c = Codici.pulisci($("#bform").elements.codice.value); } catch (e) {}
  $("#banteprima").hidden = !c;
  if (!c) return;
  $("#bannum").textContent = `${aGruppi(c)} (${c.length} ${/^\d+$/.test(c) ? "cifre" : "caratteri"})`;
  Codici.disegna($("#banbarre"), c, $("#banteprima").clientWidth);
}
$("#bform").elements.codice.addEventListener("input", anteprima);

/* Modulo per aggiungere o modificare */
function apriModulo(b) {
  inModifica = b ? b.id : null;
  const f = $("#bform");
  f.reset();
  $("#btitolo").textContent = b ? "Modifica buono" : "Nuovo buono";
  if (b) {
    f.elements.marca.value = b.marca; f.elements.note.value = b.note;
    f.elements.scadenza.value = b.scadenza; f.elements.codice.value = b.codice || "";
    f.elements.valore.value = (b.valore / 100).toFixed(2).replace(".", ",");
  }
  $("#bsheet").hidden = false;
  anteprima();
}
async function salvaModulo() {
  const f = $("#bform").elements;
  const prima = buoni.find((b) => b.id === inModifica);
  const valore = centesimi(f.valore.value);
  if (prima && valore < usato(prima)) throw new Error(`Hai già usato ${euro(usato(prima))}: il valore non può essere più basso.`);
  const codice = Codici.pulisci(f.codice.value);
  if (!codice) throw new Error("Scrivi il codice del buono.");
  const doppio = buoni.find((x) => x.id !== inModifica && x.codice === codice);
  if (doppio) throw new Error("Hai già un buono con questo codice.");
  const b = {
    ...(prima || { id: nuovoId(), usi: [] }),
    marca: f.marca.value.trim(), note: f.note.value.trim(), scadenza: f.scadenza.value, codice, valore, mod: Date.now()
  };
  await salva(prima ? buoni.map((x) => (x.id === b.id ? b : x)) : [...buoni, b]);
  $("#bsheet").hidden = true;
}
const cambia = (b, usi) => salva(buoni.map((x) => (x.id === b.id ? { ...b, usi, mod: Date.now() } : x)));

const AZIONI = {
  cartella: scegliCartella,
  risalva: async () => { await salvaArchivio(); disegna(); },
  nuovo: () => apriModulo(null),
  espandi: (b) => { aperto = aperto === b.id ? null : b.id; disegna(); },
  mostra,
  modifica: (b) => apriModulo(b),
  tutto: (b, el) => { el.form.elements.cent.value = (resto(b) / 100).toFixed(2).replace(".", ","); },
  togliuso: async (b, el) => {
    if (confirm("Togliere questo utilizzo? L'importo torna disponibile.")) await cambia(b, b.usi.filter((u) => u.id !== el.dataset.uid));
  },
  elimina: async (b) => {
    if (!confirm("Eliminare il buono e i suoi utilizzi? Non si può annullare.")) return;
    await salva(buoni.filter((x) => x.id !== b.id));
  }
};
const buonoDi = (el) => buoni.find((b) => b.id === el.closest("[data-buono]")?.dataset.buono);
$("#buoni").addEventListener("click", (e) => {
  const el = e.target.closest("[data-b]");
  if (el) esegui(() => AZIONI[el.dataset.b](buonoDi(el), el));
});
$("#buoni").addEventListener("toggle", (e) => { if (e.target.matches(".barch")) archivioAperto = e.target.open; }, true);
$("#buoni").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  esegui(async () => {
    const b = buonoDi(f), cent = centesimi(f.elements.cent.value), data = f.elements.data.value;
    if (cent > resto(b)) throw new Error(`Su questo buono restano solo ${euro(resto(b))}.`);
    await cambia(b, [...b.usi, { id: nuovoId(), data, cent }]);
  });
});
$("#bform").addEventListener("submit", (e) => { e.preventDefault(); esegui(salvaModulo); });
$("#bannulla").onclick = () => { if (!occupato) $("#bsheet").hidden = true; };

/* Schede Benzinai / Buoni */
function scheda(s) {
  store.set("scheda", s);
  $("#vista-benzinai").hidden = s === "buoni";
  $("#buoni").hidden = s !== "buoni";
  $("#schede").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === s));
}
$("#schede").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) scheda(b.dataset.v); });
scheda(store.get("scheda", "benzinai"));

esegui(async () => {
  try {
    buoni = (await leggi("buoni")) || [];
    dir = (await leggi("dir")) || null;
    daSalvare = !!(await leggi("daSalvare"));
  } catch (e) {
    $("#buoni").innerHTML = `<div class="empty"><p>Non riesco a leggere i buoni salvati. Chiudi e riapri l'app.</p></div>`;
    throw e;
  }
  disegna();
});
})();
