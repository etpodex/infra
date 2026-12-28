// Pilote Chrome sans fenêtre par son protocole (CDP), sans aucune dépendance npm. Lancé par capture.sh.
// Usage : node capture.mjs <ip-chrome:9222> <url> <dossier-sortie> [attente-ms]
import { writeFileSync } from "node:fs";

const [hote, url, sortie, attente = "6000"] = process.argv.slice(2);
const TAILLES = [["pc", 1366, 900], ["tel", 360, 800], ["etroit", 320, 800]];

// Chrome met quelques secondes à ouvrir son port de pilotage : on réessaie pendant 15 s.
let version;
for (let essai = 0; !version; essai++) {
  try { version = await (await fetch(`http://${hote}/json/version`)).json(); }
  catch (e) { if (essai >= 30) throw e; await new Promise((r) => setTimeout(r, 500)); }
}
const ws = new WebSocket(version.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//${hote}`));
await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });

let id = 0;
const attentes = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (attentes.has(m.id)) {
    const { ok, ko } = attentes.get(m.id);
    attentes.delete(m.id);
    m.error ? ko(new Error(m.error.message)) : ok(m.result);
  }
};
const cdp = (method, params = {}, sessionId) => new Promise((ok, ko) => {
  attentes.set(++id, { ok, ko });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [nom, largeur, hauteur] of TAILLES) {
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => cdp(m, p, sessionId);
  await s("Emulation.setDeviceMetricsOverride",
    { width: largeur, height: hauteur, deviceScaleFactor: 1, mobile: largeur < 600 });
  await s("Emulation.setLocaleOverride", { locale: "fr-FR" });
  const nav = await s("Page.navigate", { url });
  if (nav.errorText) throw new Error(`${url} injoignable : ${nav.errorText}`);
  await pause(Number(attente));
  const { result } = await s("Runtime.evaluate", { returnByValue: true,
    expression: "[document.documentElement.scrollWidth, document.documentElement.scrollHeight]" });
  const [w, h] = result.value;
  const { data } = await s("Page.captureScreenshot", { format: "png", captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: largeur, height: Math.max(1, Math.min(h, 10000)), scale: 1 } });
  writeFileSync(`${sortie}/${nom}.png`, Buffer.from(data, "base64"));
  console.log(`${nom} : ${largeur}px, largeur de la page ${w}px${w > largeur ? " (déborde !)" : ""}, hauteur ${h}px`);
  await cdp("Target.closeTarget", { targetId });
}
ws.close();
