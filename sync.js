"use strict";
// Sincronización entre aparatos (móviles y Windows) a través de un repositorio PRIVADO de GitHub.
// - Los datos se cifran en el aparato (AES-GCM, clave sacada de la «clave familiar» con PBKDF2) antes de salir:
//   GitHub solo guarda un archivo ilegible.
// - Solo viajan historial, lista y fijos de Mercadona. Nombres y modos de salud se quedan en cada aparato.
// - La llave de GitHub (token limitado a ese repositorio) y la clave derivada se guardan en este aparato.
const Sync = (() => {
  const K = "micompra.sync", ARCHIVO = "mi-compra.cifrado.json", ITER = 310000;
  let ocupado = null, espera = null, estado = "", aviso = null;

  const lee = () => { try { return JSON.parse(localStorage.getItem(K)) || null; } catch (e) { return null; } };
  const pon = v => (v ? localStorage.setItem(K, JSON.stringify(v)) : localStorage.removeItem(K));
  const b64 = buf => { const a = new Uint8Array(buf); let s = ""; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const deb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const utf8 = s => new TextEncoder().encode(s);

  async function comprime(txt) { return new Uint8Array(await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()); }
  async function descomprime(b) { return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text(); }
  async function deriva(frase, sal) {
    const base = await crypto.subtle.importKey("raw", utf8(frase), "PBKDF2", false, ["deriveBits"]);
    return b64(await crypto.subtle.deriveBits({name: "PBKDF2", hash: "SHA-256", salt: deb64(sal), iterations: ITER}, base, 256));
  }
  const llave = raw => crypto.subtle.importKey("raw", deb64(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
  async function cifra(obj, cfg) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const datos = await crypto.subtle.encrypt({name: "AES-GCM", iv}, await llave(cfg.clave), await comprime(JSON.stringify(obj)));
    return {tipo: "mi-compra-cifrado", v: 1, sal: cfg.sal, iter: ITER, iv: b64(iv), datos: b64(datos)};
  }
  async function descifra(sobre, clave) {
    let claro;
    try { claro = await crypto.subtle.decrypt({name: "AES-GCM", iv: deb64(sobre.iv)}, await llave(clave), deb64(sobre.datos)); }
    catch (e) { throw new Error("La clave familiar no coincide con la de los otros aparatos"); }
    return JSON.parse(await descomprime(new Uint8Array(claro)));
  }

  // ---------------------------------------------------------------- GitHub (API de contenidos)
  function cabeceras(cfg, json) {
    const h = {Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"};
    if (json) h["Content-Type"] = "application/json";
    return h;
  }
  async function error(r) {
    if (r.status === 401) return new Error("La llave de GitHub no vale o ha caducado");
    if (r.status === 403) return new Error("La llave no deja escribir en ese repositorio (permiso «Contents: Read and write»)");
    if (r.status === 404) return new Error("No encuentro el repositorio o la llave no tiene acceso a él");
    return new Error("GitHub respondió " + r.status);
  }
  async function compruebaRepo(cfg) {
    const r = await fetch("https://api.github.com/repos/" + cfg.repo, {cache: "no-store", headers: cabeceras(cfg)});
    if (!r.ok) throw await error(r);
    const j = await r.json();
    if (!j.private) throw new Error("Ese repositorio es público: crea uno privado para los datos");
  }
  const url = cfg => `https://api.github.com/repos/${cfg.repo}/contents/${ARCHIVO}`;
  async function bajar(cfg) {
    const r = await fetch(url(cfg), {cache: "no-store", headers: cabeceras(cfg)});
    if (r.status === 404) return null;
    if (!r.ok) throw await error(r);
    const j = await r.json();
    return {sha: j.sha, sobre: JSON.parse(new TextDecoder().decode(deb64((j.content || "").replace(/\s/g, ""))))};
  }
  async function subir(cfg, sobre, sha) {
    const cuerpo = {message: "Mi compra: sincronizar", content: b64(utf8(JSON.stringify(sobre)))};
    if (sha) cuerpo.sha = sha;
    return fetch(url(cfg), {method: "PUT", cache: "no-store", headers: cabeceras(cfg, true), body: JSON.stringify(cuerpo)});
  }

  // ---------------------------------------------------------------- uso desde la pantalla
  const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function codigoDe(txt) {   // «mc1.…» = repositorio + llave, para no teclear la llave en el móvil
    const t = (txt || "").trim();
    if (!t.startsWith("mc1.")) return null;
    try { const o = JSON.parse(new TextDecoder().decode(deb64(t.slice(4)))); return o.r && o.k ? {repo: o.r, token: o.k} : null; }
    catch (e) { return null; }
  }
  async function conecta({repo, token, frase}) {
    const c = codigoDe(token);
    if (c) { repo = repo || c.repo; token = c.token; }
    repo = (repo || "").trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, "");
    token = (token || "").trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Repositorio: escribe usuario/nombre");
    if (token.length < 20) throw new Error("Falta la llave de GitHub");
    if ((frase || "").length < 8) throw new Error("La clave familiar necesita al menos 8 caracteres");
    if (!window.crypto || !crypto.subtle || typeof CompressionStream === "undefined") throw new Error("Este navegador no sirve: usa Chrome o Edge actualizados");
    const cfg = {repo, token};
    await compruebaRepo(cfg);
    const rem = await bajar(cfg);
    cfg.sal = rem ? rem.sobre.sal : b64(crypto.getRandomValues(new Uint8Array(16)));
    cfg.clave = await deriva(frase, cfg.sal);
    if (rem) await descifra(rem.sobre, cfg.clave);   // comprueba la clave familiar antes de guardar nada
    pon(cfg);
    return sincroniza();
  }
  async function hazlo() {
    const cfg = lee();
    if (!cfg) return false;
    estado = "Sincronizando…"; avisa();
    let cambiado = false;
    for (let intento = 0; intento < 4; intento++) {
      const rem = await bajar(cfg);
      const local = Motor.datosSync();
      let unido = local;
      if (rem) {
        const R = await descifra(rem.sobre, cfg.clave);
        unido = Motor.unir(local, R);
        if (!iguales(local, unido)) { Motor.aplicaSync(unido); cambiado = true; }
        if (iguales(R, unido)) break;   // GitHub ya tiene lo mismo
      }
      const r = await subir(cfg, await cifra(unido, cfg), rem && rem.sha);
      if (r.ok) break;
      if ((r.status === 409 || r.status === 422) && intento < 3) {   // otro aparato subió a la vez (o GitHub aún da el sha viejo): esperar y juntar otra vez
        await new Promise(ok => setTimeout(ok, 800 * (intento + 1))); continue;
      }
      throw await error(r);
    }
    const c = lee(); if (c) { c.ultimo = Date.now(); pon(c); }
    estado = ""; avisa();
    return cambiado;
  }
  async function sincroniza() {
    if (!lee()) return false;
    if (ocupado) return ocupado;
    ocupado = hazlo().catch(e => {
      estado = navigator.onLine === false || e instanceof TypeError ? "Sin conexión: se enviará al volver" : "Error: " + e.message;
      avisa(); throw e;
    }).finally(() => { ocupado = null; });
    return ocupado;
  }
  function pronto() {   // tras cada cambio, espera un poco por si vienen más
    if (!lee()) return;
    clearTimeout(espera);
    espera = setTimeout(() => sincroniza().then(c => c && aviso && aviso.cambio()).catch(() => {}), 2500);
  }
  function texto() {
    const c = lee();
    if (!c) return "";
    if (estado) return estado;
    if (!c.ultimo) return "Sin sincronizar todavía";
    const d = new Date(c.ultimo), hoy = new Date().toDateString() === d.toDateString();
    return "Sincronizado " + (hoy ? "a las " : "el " + d.toLocaleDateString("es-ES", {day: "numeric", month: "short"}) + " a las ") + d.toLocaleTimeString("es-ES", {hour: "2-digit", minute: "2-digit"});
  }
  function avisa() { if (aviso) aviso.estado(texto()); }
  function codigo() { const c = lee(); return c ? "mc1." + b64(utf8(JSON.stringify({r: c.repo, k: c.token}))) : ""; }
  function desconecta() { clearTimeout(espera); pon(null); estado = ""; avisa(); }
  function arranca(cb) {
    aviso = cb;
    const tira = () => sincroniza().then(c => c && cb.cambio()).catch(() => {});
    if (lee()) tira();
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tira(); });
    window.addEventListener("online", tira);
    setInterval(() => { if (document.visibilityState === "visible") tira(); }, 120000);
  }
  return {conecta, sincroniza, pronto, texto, codigo, desconecta, arranca, activo: () => !!lee(), repo: () => (lee() || {}).repo || ""};
})();
