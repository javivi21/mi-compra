"use strict";
// Pantalla de «Mi compra» para el móvil. Todo se calcula y se guarda en este móvil (localStorage):
// no hay servidor ni se envía nada a ningún sitio. Mercadona solo se abre en enlaces para que pulséis vosotros.
const PREFIJO = "micompra.";
Motor.usa({
  get: k => { const v = localStorage.getItem(PREFIJO + k); return v == null ? null : JSON.parse(v); },
  set: (k, v) => {
    try { if (v == null) localStorage.removeItem(PREFIJO + k); else localStorage.setItem(PREFIJO + k, JSON.stringify(v)); }
    catch (e) { toast("El móvil no deja guardar más: borra fotos o haz una copia y empieza de nuevo"); throw e; }
  },
});

let E = null;            // estado calculado por el motor
const ACC = [];          // acciones de los botones (por número, para no meter textos en el HTML)
let ESPERA = null;       // id del producto que espera su foto
let FOTO_PARA = null;    // id del producto al que va la foto elegida de la galería
let PREVIA = null;       // pedido pegado, leído y pendiente de guardar
let VER_NUEVOS = false;
const REC = window.SpeechRecognition || window.webkitSpeechRecognition || null;   // dictado por voz, si el navegador lo tiene

const eur = n => (n == null ? "—" : n.toFixed(2).replace(".", ",") + " €");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const corta = s => esc(String(s).replace(/ Hacendado/g, ""));
const $ = id => document.getElementById(id);
function act(f) { ACC.push(f); return ACC.length - 1; }
function run(i, ev) { if (ev) ev.stopPropagation(); ACC[i](); }
const perfil = () => Motor.ajustes().perfil;

function carga() {
  Motor.perfil(perfil());
  ACC.length = 0;
  E = Motor.estado();
  pinta();
}
function op(o, aviso) {
  try { Motor.aplicar(o); carga(); if (aviso) toast(aviso); Sync.pronto(); }
  catch (e) { toast("No se pudo: " + e.message); }
}

// ------------------------------------------------------------------ lista
const T1 = {fijo: '<span class="tag t-fijo">Fijo</span>', vez: '<span class="tag t-vez">A veces</span>',
  inv: '<span class="tag t-inv">Invierno</span>', ver: '<span class="tag t-ver">Verano</span>', nuevo: '<span class="tag t-new">Nuevo</span>'};
const CLASE = {r: "t-emb", a: "t-a", cal: "t-cal", fib: "t-fib", sac: "t-sac"};
function etiquetas(p) {
  let t = T1[p.tipo] || "";
  if (p.origen === "sugerido") t = '<span class="tag t-new">Sugerido</span>';
  const av = p.avisos.filter(a => a[2] === "r").concat(p.avisos.filter(a => a[2] !== "r"));
  t += av.slice(0, 2).map(a => `<span class="tag ${CLASE[a[2]] || "t-vez"}">${esc(a[1])}</span>`).join("");
  if (p.kc) t += `<span class="tag t-kc">${esc(p.kc)}</span>`;
  return t;
}
function foto(p) {
  if (p.foto) return `<img src="${esc(p.foto)}" alt="">`;
  const i = act(() => buscaFoto(p));
  if (ESPERA === p.id) return `<span class="hueco espera" onclick="run(${i},event)">Toca para pegar</span>`;
  return `<span class="hueco" onclick="run(${i},event)">Toca para foto</span>`;
}
function cantTxt(p) { const c = p.cant; return (c === Math.floor(c) ? c : String(c).replace(".", ",")) + " " + esc(p.unidad_txt); }

function pinta() {
  pintaCabecera();
  if (E.vacio) { pintaBienvenida(); return; }
  $("cuerpo").hidden = false;
  const ORD = Object.keys(E.secciones);
  const items = E.lista.items.slice().sort((a, b) => ORD.indexOf(a.seccion) - ORD.indexOf(b.seccion) || a.nombre.localeCompare(b.nombre, "es"));
  let html = "";
  for (const k of ["fijo", "otros"]) {
    const filas = items.filter(p => (p.tipo === "fijo") === (k === "fijo"));
    const sub = filas.reduce((a, p) => a + ((p.out || p.casa) ? 0 : (p.precio || 0) * p.cant), 0);
    html += `<section class="sec"><h2><span>${k === "fijo" ? "Fijos · cada mes" : "Este mes · a veces y temporada"}</span><span>${eur(sub)}</span></h2>`;
    if (!filas.length) html += `<div class="vacio">Nada por aquí.</div>`;
    for (const p of filas) {
      const f = act(() => ficha(p.id)), m = act(() => op({op: "cant", id: p.id, d: -1})), mas = act(() => op({op: "cant", id: p.id, d: 1}));
      const cs = act(() => op({op: "casa", id: p.id}, p.casa ? "Vuelve al pedido" : "En casa: no se pide este mes")),
        x = act(() => op({op: "quitar", id: p.id}, p.out ? "Recuperado" : "Quitado · toca ↺ para recuperarlo"));
      html += `<div class="row ${p.out ? "fuera" : ""} ${p.casa ? "casa" : ""}">
        <div class="foto">${foto(p)}</div>
        <div class="nom" onclick="run(${f})"><span class="n">${esc(p.nombre)} <span class="ver">ficha ›</span></span><div class="tags">${etiquetas(p)}</div></div>
        <span class="precio">${p.precio == null ? "—" : eur(p.precio * p.cant)}</span>
        <div class="ctl"><div class="qty"><button onclick="run(${m})" aria-label="Menos">−</button><b>${cantTxt(p)}</b><button onclick="run(${mas})" aria-label="Más">+</button></div>
          <button class="btn sm casa-b" onclick="run(${cs})">${p.casa ? "En casa ✓" : "Ya lo tengo"}</button>
          <button class="x" aria-label="${p.out ? "Recuperar" : "Quitar"}" onclick="run(${x})">${p.out ? "↺" : "✕"}</button></div>
      </div>`;
    }
    html += `</section>`;
  }
  $("secciones").innerHTML = html;
  const b = $("banner");
  if (E.lista.desfasada) {
    const i = act(listaNueva);
    b.innerHTML = `<div class="banner"><span><b>Hay un pedido nuevo en el historial.</b> Esta lista es de antes. ¿Empezar una nueva?</span><button class="btn main sm" onclick="run(${i})">Lista nueva</button></div>`;
  } else b.innerHTML = "";
  $("catalogo").innerHTML = E.catalogo.map(c => `<option value="${esc(c[0])}">${c[1] ? eur(c[1]) : ""}</option>`).join("");
  pintaPanel();
}
function pintaCabecera() {
  if (E.vacio) { $("total").textContent = "—"; $("nprod").textContent = "sin historial"; $("subtitulo").textContent = "Empieza importando tus pedidos"; return; }
  const activos = E.lista.items.filter(p => !p.out && !p.casa);
  $("total").textContent = eur(E.total);
  $("nprod").textContent = activos.length + " productos" + (E.sin_precio ? ` · ${E.sin_precio} sin precio` : "");
  $("subtitulo").textContent = (E.temporada === "inv" ? "Invierno" : "Verano") + " · lista del " + fechaCorta(E.lista.creada);
}
function pintaBienvenida() {
  $("banner").innerHTML = `<div class="bienvenida"><h2>Aún no hay pedidos</h2>
    <div class="nota">Para proponer la lista, la app necesita vuestros pedidos anteriores. Se guardan solo en este móvil.</div>
    <button class="btn main ancho" onclick="$('f-importar').click()">Importar historial o copia (archivo .json)</button>
    <button class="btn ancho" onclick="abreHistorial()">Pegar un pedido de Mercadona</button></div>`;
  $("cuerpo").hidden = true;
}
function fechaMes(iso) { const d = new Date(iso + "T12:00"); return isNaN(d) ? iso : d.toLocaleDateString("es-ES", {month: "short", year: "numeric"}); }
function fechaCorta(iso) { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("es-ES", {day: "numeric", month: "short"}); }

function anade() {
  const i = $("nuevo"), v = i.value.trim();
  if (!v) return;
  i.value = ""; i.blur();
  op({op: "añadir", nombre: v}, "Añadido: " + v);
}
function listaNueva() {
  if (!confirm("¿Empezar una lista nueva con lo habitual del historial? Se pierden los cambios de esta lista.")) return;
  op({op: "nueva"}, "Lista nueva hecha");
}

// ------------------------------------------------------------------ avisos y sugerencias (debajo de la lista)
function boton(s) {
  if (!s.boton) return "";
  const o = s.accion === "cambiar" ? {op: "cambiar", id: s.id, por: s.por, uno: !!s.uno}
    : s.accion === "añadir" ? {op: "añadir", nombre: s.nombre, cant: s.cant}
    : s.accion === "fija_cant" ? {op: "fija_cant", id: s.id, cant: s.cant} : null;
  const o2 = (s.accion === "cambiar" && !s.por) ? {op: "quitar", id: s.id} : o;
  const i = act(() => op(o2, s.boton === "Añadir" ? "Añadido" : "Hecho"));
  return `<button class="btn sm ${s.accion === "añadir" || s.accion === "fija_cant" ? "main" : ""}" onclick="run(${i})">${esc(s.boton)}</button>`;
}
function tarjeta(color, titulo, why, filas, vacio, abierta) {
  const n = filas.filter(s => s.boton).length;
  return `<details class="card" ${abierta ? "open" : ""}><summary><span class="dot" style="background:var(--${color})"></span>${esc(titulo)}<span class="cuenta">${n ? n + (n === 1 ? " cambio" : " cambios") : filas.length ? "info" : "ok"}</span></summary>${why ? `<div class="why">${why}</div>` : ""}` +
    (filas.length ? filas.map(s => `<div class="av"><div>${corta(s.t)}<small>${esc(s.s)}</small></div>${boton(s)}</div>`).join("") : `<div class="nota">${vacio}</div>`) + `</details>`;
}
function pintaPanel() {
  const P = E.panel, pf = perfil();
  let h = "";
  if (pf.embarazo) h += tarjeta("red", "Embarazo de " + Motor.nomA(), "Folleto AESAN 2026 «Evita la listeriosis». Cero alcohol.", P.embarazo, "Nada que vigilar en esta lista.", P.embarazo.some(s => s.accion === "cambiar"));
  if (pf.estrenimiento) h += tarjeta("violet", "Fibra para " + Motor.nomA(), "", P.fibra, "La lista ya lleva fibra.", false);
  if (pf.peso) h += tarjeta("amber", "Picoteo de " + Motor.nomB(), "", P.picoteo, "Sin cambios que proponer.", false);
  h += `<details class="card"><summary><span class="dot" style="background:var(--green)"></span>Platos con esta lista<span class="cuenta">${P.platos.length}</span></summary>` +
    (P.platos.length ? P.platos.map(p => `<div class="plato"><b>${esc(p.n)}</b><small>${esc(p.nota)}</small>` +
      p.faltan.map(f => { const i = act(() => op({op: "añadir", nombre: f}, "Añadido: " + f)); return `<div class="falta">Falta ${corta(f)} <button class="btn sm" onclick="run(${i})">Añadir</button></div>`; }).join("") + `</div>`).join("")
      : `<div class="nota">Añade algo de verdura o legumbre y saldrán ideas.</div>`) + `</details>`;
  if (P.seacaba.length) h += tarjeta("green", "Puede que se acabe", "Lo compráis cada cierto tiempo y ya toca, pero no está en la lista.",
    P.seacaba.map(x => ({t: x.nombre, s: `Cada ~${x.cada} días · la última vez hace ${x.hace}${x.precio ? " · " + eur(x.precio) : ""}`, accion: "añadir", nombre: x.nombre, boton: "Añadir"})), "", false);
  const PR = P.precios;
  if (PR.sube.length || PR.baja.length) {
    const fp = (x, signo) => ({t: x.nombre, s: `${signo}${x.pct} % desde ${fechaMes(x.desde)}: ${eur(x.antes)} → ${eur(x.ahora)} la unidad`});
    h += tarjeta("blue", "Precios que han cambiado", "Comparando vuestros pedidos del último año.", PR.sube.slice(0, 8).map(x => fp(x, "+")).concat(PR.baja.slice(0, 4).map(x => fp(x, ""))), "", false);
  }
  if (P.nuevos.length) {
    const lista = VER_NUEVOS ? P.nuevos : P.nuevos.slice(0, 5);
    const t = act(() => { VER_NUEVOS = !VER_NUEVOS; carga(); });
    h += `<details class="card"><summary><span class="dot" style="background:var(--blue)"></span>Probasteis en el último pedido<span class="cuenta">${P.nuevos.length}</span></summary><div class="why">Primera vez que los pedíais. ¿Repetir?</div>` +
      lista.map(n => { const i = act(() => op({op: "añadir", nombre: n.nombre}, "Añadido")); return `<div class="av"><div>${corta(n.t)}<small>${eur(n.precio)}</small></div><button class="btn sm" onclick="run(${i})">Añadir</button></div>`; }).join("") +
      (P.nuevos.length > 5 ? `<button class="mas" onclick="run(${t})">${VER_NUEVOS ? "Ver menos" : "Ver los " + P.nuevos.length}</button>` : "") + `</details>`;
  }
  if (pf.embarazo || pf.estrenimiento) h += `<div class="nota pie-lista">Si hay dudas o molestias: médico o matrona. Los datos de salud no salen de este móvil.</div>`;
  $("panel").innerHTML = h;
}

// ------------------------------------------------------------------ fotos (copiar en Mercadona y pegar, o elegir de la galería)
async function buscaFoto(p) {
  if (ESPERA === p.id && await pegaPortapapeles(p.id)) return;
  ESPERA = p.id; carga();
  window.open(p.buscar, "_blank", "noopener");
  toast("En Mercadona: mantén pulsada la foto → «Copiar imagen». Vuelve y toca el recuadro verde.");
}
async function pegaPortapapeles(id) {
  try {
    for (const it of await navigator.clipboard.read()) {
      const t = it.types.find(x => x.startsWith("image/"));
      if (t) { reduce(await it.getType(t), id); return true; }
    }
    toast("No hay ninguna imagen copiada. También puedes elegirla de la galería desde la ficha.");
  } catch (e) { toast("Chrome no deja leer lo copiado: pulsa «Permitir» o elige la foto de la galería desde la ficha"); }
  return false;
}
function eligeFoto(id) { FOTO_PARA = id; $("f-foto").value = ""; $("f-foto").click(); }
function fotoDeArchivo(inp) { const f = inp.files && inp.files[0]; if (f && FOTO_PARA) reduce(f, FOTO_PARA); }
function reduce(blob, id) {   // la foto se guarda pequeña (160 px) en este móvil
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"), k = Math.min(1, 160 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    ESPERA = null; URL.revokeObjectURL(img.src);
    try { Motor.guardaFoto(id, c.toDataURL("image/jpeg", .85)); carga(); toast("Foto guardada"); if ($("m-ficha").classList.contains("on")) ficha(id); }
    catch (e) { toast("No se pudo guardar la foto: " + e.message); carga(); }
  };
  img.onerror = () => toast("Eso no es una imagen");
  img.src = URL.createObjectURL(blob);
}

// ------------------------------------------------------------------ ficha de producto
function ficha(id) {
  const f = Motor.ficha(id);
  if (!f) return toast("No encuentro ese producto");
  const p = E.lista.items.find(x => x.id === id), enLista = p && !p.out, pf = perfil();
  const cf = act(() => buscaFoto({id: f.id, foto: f.foto, buscar: f.buscar})), gal = act(() => eligeFoto(f.id));
  const nombreTipo = (p && p.origen === "sugerido") ? "Sugerido" : {fijo: "Fijo", vez: "A veces", inv: "Invierno", ver: "Verano", nuevo: "Nuevo", otro: "Otras veces", fuera: "De la otra temporada"}[f.tipo] || "";
  let h = `<div class="fcab"><div class="foto">${f.foto ? `<img src="${esc(f.foto)}" alt="">` : `<span class="hueco ${ESPERA === f.id ? "espera" : ""}" onclick="run(${cf})">${ESPERA === f.id ? "Toca para pegar" : "Toca para foto"}</span>`}</div>
    <div style="flex:1;min-width:0"><h2>${esc(f.nombre)}</h2><div class="pr">${f.precio ? eur(f.precio) + " la unidad" : "Sin precio"} · ${esc(nombreTipo)} · ${esc(f.seccion)}</div>
    <div class="pie"><button class="mas" onclick="run(${gal})">Foto de la galería</button><a class="mas" href="${esc(f.buscar)}" target="_blank" rel="noopener">Ver en Mercadona</a></div></div>
    <button class="btn sm" onclick="cierra()">Cerrar</button></div>`;
  const sem = [];
  if (pf.embarazo || pf.estrenimiento) sem.push([Motor.nomA(), f.semaforo.A]);
  if (pf.peso) sem.push([Motor.nomB(), f.semaforo.B]);
  if (sem.length) h += `<div class="semaf">${sem.map(([q, [c, t]]) => `<div class="sem s-${c}"><span class="luz"></span><div><b>${esc(q)}</b><span>${esc(t)}</span></div></div>`).join("")}</div>`;
  const s1 = f.racion ? `<b>${esc(f.racion[0])}</b><span>${esc(f.racion[1])} · ${esc(f.kcal100)} kcal por 100 g</span>` : `<b>En la etiqueta</b><span>calorías: sin dato comprobado</span>`;
  const s2 = f.extra && f.extra[0] ? `<b>${esc(f.extra[0][0])}</b><span>${esc(f.extra[0][1])}</span>` : `<b>${esc(f.ultima)}</b><span>la última vez</span>`;
  h += `<div class="stats"><div class="stat">${s1}</div><div class="stat">${s2}</div><div class="stat ancha"><b>${esc(f.veces)}</b><span>en vuestro historial</span></div></div>`;
  if (f.nota_kcal) h += `<div class="nota">${esc(f.nota_kcal)}</div>`;
  if (f.precio_hist.length > 1) h += `<div class="nota">Precio por unidad en vuestros pedidos: ${f.precio_hist.map(x => `${eur(x.precio)} (${esc(fechaMes(x.fecha))})`).join(" · ")}${f.cambio_precio ? ` · <b>${f.cambio_precio.pct > 0 ? "+" : ""}${f.cambio_precio.pct} %</b>` : ""}</div>`;
  h += `<div class="fsec">Beneficios para vosotros</div><ul class="ben">${f.beneficios.map(b => `<li>${esc(b)}</li>`).join("")}</ul>`;
  if (f.sustituto) {
    const i = act(() => { cierra(); enLista ? op({op: "cambiar", id: f.id, por: f.sustituto.nombre}, "Cambiado") : op({op: "añadir", nombre: f.sustituto.nombre}, "Añadido"); });
    h += `<div class="fsec">Mejor cambio</div><div class="var"><div>${esc(f.sustituto.nombre)}<small>${esc(f.sustituto.motivo)}</small></div><button class="btn sm main" onclick="run(${i})">${enLista ? "Cambiar" : "Añadir"}</button></div>`;
  }
  h += `<div class="fsec">Recetas súper sencillas</div>` + (f.recetas.length ? f.recetas.map(r => `<div class="rec"><div>${esc(r.n)}<small>${esc(r.nota)}</small></div><div>` +
    (r.faltan.length ? r.faltan.map(x => { const i = act(() => op({op: "añadir", nombre: x}, "Añadido: " + x)); return `<button class="btn sm" onclick="run(${i})">Añadir ${corta(x.split(" ").slice(0, 2).join(" "))}</button>`; }).join(" ") : `<span class="nota">Tenéis todo</span>`) + `</div></div>`).join("")
    : `<div class="nota">Sin receta guardada para este producto.</div>`);
  if (f.variantes.length) {
    h += `<div class="fsec">Variantes que ya habéis comprado</div>` + f.variantes.map(v => {
      const i = act(() => { cierra(); enLista ? op({op: "cambiar", id: f.id, por: v.nombre}, "Cambiado por " + v.nombre) : op({op: "añadir", nombre: v.nombre}, "Añadido"); });
      return `<div class="var"><div>${esc(v.nombre)}<small>${v.nota && v.nota !== "—" ? esc(v.nota) + " · " : ""}${v.veces} ${v.veces === 1 ? "vez" : "veces"} · ${v.precio ? eur(v.precio) : "sin precio"} · ${esc(v.kcal)}</small></div><button class="btn sm" onclick="run(${i})">${enLista ? "Cambiar" : "Añadir"}</button></div>`;
    }).join("");
  }
  h += `<div class="fuente">Fuente: ${esc(f.fuente)}</div>`;
  $("ficha-caja").innerHTML = h;
  abre("ficha");
}

// ------------------------------------------------------------------ pasar a Mercadona (lo hacéis vosotros; la app nunca confirma ni paga)
function abreMercadona() { if (E.vacio) return toast("Primero importa el historial o pega un pedido"); pintaMercadona(); abre("mercadona"); }
function abreUrl(u) { window.open(u, "_blank", "noopener"); }
function pintaMercadona() {
  const M = E.mercadona;
  const listas = act(() => abreUrl("https://tienda.mercadona.es/shopping-lists"));
  const ok = act(() => { op({op: "fijos_ok"}, "Apuntado: la lista «Fijos» ya está en Mercadona"); pintaMercadona(); });
  let h = `<h2>Pasar a Mercadona <button class="btn sm" onclick="cierra()">Cerrar</button></h2>`;
  h += `<div class="paso"><div class="num">1</div><div style="flex:1;min-width:0"><h3>Lo fijo, de un golpe</h3>`;
  if (!M.creada) {
    h += `<b>Solo la primera vez:</b> en Mercadona, entra en «Listas», pulsa «Crear nueva lista» y llámala «Fijos». Luego guarda en ella estos ${M.fijos.length} productos: con «Buscar» sale cada uno; abre su ficha y guárdalo en «Fijos» desde ahí (el botón «Añadir al carro» va al carro, no a la lista). Si no lo ves claro, salta este paso: los fijos también salen en «Mis habituales» (paso 2).
      <details class="fijos"><summary>Ver los ${M.fijos.length} fijos</summary>${M.fijos.map(x => { const i = act(() => abreUrl(x.buscar)); return `<div class="extra"><span>${esc(x.nombre)} · ${esc(x.cant)}</span><button class="btn sm" onclick="run(${i})">Buscar</button></div>`; }).join("")}</details>
      <div class="botones"><button class="btn" onclick="run(${listas})">Abrir mis listas</button><button class="btn main" onclick="run(${ok})">Ya tengo la lista «Fijos»</button></div>`;
  } else {
    h += `En Mercadona, entra en «Listas», abre «Fijos» y pulsa «Añadir todo al carro».
      <div class="botones"><button class="btn main" onclick="run(${listas})">Abrir mis listas</button></div>`;
    if (M["añadir_a_fijos"].length || M.quitar_de_fijos.length) {
      h += `<div class="prev"><b>Vuestros fijos han cambiado.</b> En la lista «Fijos» de Mercadona:` +
        (M["añadir_a_fijos"].length ? `<div>Añadir: ${M["añadir_a_fijos"].map(corta).join(", ")}</div>` : "") +
        (M.quitar_de_fijos.length ? `<div>Quitar: ${M.quitar_de_fijos.map(corta).join(", ")}</div>` : "") +
        `<button class="btn sm" style="margin-top:8px" onclick="run(${ok})">Ya la he actualizado</button></div>`;
    }
  }
  h += `</div></div>`;
  const hechos = M.extras.filter(x => x.hecho).length;
  const habit = act(() => abreUrl("https://tienda.mercadona.es/shopping-lists/my-regulars"));
  h += `<div class="paso"><div class="num">2</div><div style="flex:1;min-width:0"><h3>Lo que cambia este mes · ${hechos} de ${M.extras.length}</h3>` +
    (M.extras.length ? `<div class="nota">Lo más rápido: casi todo sale en «Mis habituales» de Mercadona, y cada producto trae su botón «Añadir N uds. al carro» con la cantidad de siempre (si este mes es otra, cámbiala en el carro). Lo que no salga, con «Buscar». Marca cada uno al añadirlo.</div><div class="botones" style="margin-bottom:6px"><button class="btn" onclick="run(${habit})">Abrir «Mis habituales»</button></div>` : "") +
    (M.extras.length ? M.extras.map(x => fila(x, true)).join("") : `<div class="nota">Nada: este mes solo lo fijo.</div>`);
  if (M.quitar_del_carro.length) h += `<h3 class="sub">Quitar del carro después de «Añadir todo»</h3>` + M.quitar_del_carro.map(x => fila(x, false)).join("");
  h += `</div></div>`;
  h += `<div class="paso"><div class="num">3</div><div style="flex:1;min-width:0"><h3>Día y pago: en Mercadona</h3>Revisa el carro, elige el día y paga allí. <b>La app nunca confirma ni paga.</b><div class="nota" style="margin-top:6px">Si Mercadona avisa «Tienes cambios sin guardar en tu pedido», antes de añadir nada pulsa allí «Ver cambios» y decide si los guardas o los descartas.</div></div></div>`;
  if (hechos || M.quitar_del_carro.some(x => x.hecho)) { const i = act(() => { op({op: "hechos_fuera"}); pintaMercadona(); }); h += `<button class="mas" onclick="run(${i})">Desmarcar todo</button>`; }
  $("mercadona-caja").innerHTML = h;
}
function fila(x, buscar) {
  const c = act(() => { op({op: "hecho", id: x.id, v: !x.hecho}); pintaMercadona(); }), b = act(() => abreUrl(x.buscar));
  return `<div class="extra ${x.hecho ? "hecho" : ""}"><input type="checkbox" ${x.hecho ? "checked" : ""} onclick="run(${c})"><span>${esc(x.nombre)}${x.cant ? " · " + esc(x.cant) : ""}${x.nota ? ` <small class="nota">(${esc(x.nota)})</small>` : ""}${x.por ? ` <small class="nota">(${esc(x.por)})</small>` : ""}</span>${buscar ? `<button class="btn sm" onclick="run(${b})">Buscar</button>` : ""}</div>`;
}

// ------------------------------------------------------------------ historial y pedidos pegados
function abreHistorial() { PREVIA = null; pintaHistorial(); abre("historial"); }
function pintaHistorial() {
  let h = `<h2>Historial <button class="btn sm" onclick="cierra()">Cerrar</button></h2>`;
  h += E.pedidos.length ? `<table><tr><th>Fecha</th><th>Pedido</th><th class="r">Prod.</th><th class="r">Total</th></tr>` +
    E.pedidos.map(p => `<tr><td>${esc(p.fecha_txt)}</td><td>${esc(p.id)}</td><td class="r">${p.lineas}</td><td class="r">${eur(p.total)}</td></tr>`).join("") + `</table>`
    : `<div class="nota">Todavía no hay pedidos. Importa el historial desde «Ajustes» o pega aquí un pedido.</div>`;
  h += `<h3 class="sub">Añadir un pedido nuevo</h3><div class="nota" style="margin-bottom:8px">En Chrome, abre tienda.mercadona.es → Mis pedidos → el pedido, con la lista de productos a la vista. Mantén pulsado un texto → «Seleccionar todo» → «Copiar». Vuelve aquí y pulsa «Pegar».</div>
    <textarea id="pegado" placeholder="Aquí va el pedido copiado…"></textarea>
    <div class="botones"><button class="btn" onclick="pegaTexto()">Pegar</button><button class="btn main" onclick="leePedido()">Leer el pedido</button></div><div id="previa"></div>`;
  $("historial-caja").innerHTML = h;
}
async function pegaTexto() {
  try { $("pegado").value = await navigator.clipboard.readText(); if ($("pegado").value.trim()) leePedido(); else toast("No hay texto copiado"); }
  catch (e) { toast("Chrome no deja leer lo copiado: mantén pulsado el recuadro y elige «Pegar»"); }
}
function leePedido() {
  const t = $("pegado").value;
  if (!t.trim()) return toast("Primero pega el pedido");
  PREVIA = Motor.leerPedido(t);
  const P = PREVIA, d = $("previa");
  if (!P.lineas.length) { d.innerHTML = `<div class="prev aviso">No he encontrado productos en lo pegado. Abre la página con la lista de productos del pedido y copia otra vez.</div>`; return; }
  d.innerHTML = `<div class="prev"><div><b>${P.lineas.length} productos</b> (${P.conocidos} ya conocidos, ${P.nuevos} nuevos) · suma ${eur(P.suma_lineas)}</div>
    <div class="campos">
      <label>Nº de pedido <input id="p-id" inputmode="numeric" value="${esc(P.id)}" placeholder="p. ej. 12345678"></label>
      <label>Fecha <input id="p-fecha" type="date" value="${esc(P.fecha)}"></label>
      <label>Total € <input id="p-total" inputmode="decimal" value="${String(P.total).replace(".", ",")}"></label></div>
    ${P.id ? "" : `<div class="aviso">No veo el número de pedido: escríbelo (está en la página del pedido).</div>`}
    ${P.fecha_detectada ? "" : `<div class="aviso">No veo la fecha: revísala.</div>`}
    ${P.duplicado ? `<div class="aviso">${esc(P.duplicado_txt)}</div>` : ""}
    <ul>${P.lineas.slice(0, 6).map(l => `<li>${esc(l.nombre)} · ${String(l.cant).replace(".", ",")} ${esc(Motor.unidadTxt(l.cant, l.unidad))} · ${eur(l.importe)}</li>`).join("")}${P.lineas.length > 6 ? `<li>… y ${P.lineas.length - 6} más</li>` : ""}</ul>
    <button class="btn main ancho" style="margin-top:10px" onclick="guardaPedido()">Guardar en el historial</button></div>`;
}
function guardaPedido() {
  const datos = Object.assign({}, PREVIA, {id: $("p-id").value.trim(), fecha: $("p-fecha").value,
    total: parseFloat($("p-total").value.replace(/\./g, "").replace(",", ".")) || PREVIA.suma_lineas});
  try { const n = Motor.guardarPedido(datos); carga(); pintaHistorial(); toast("Pedido " + n.id + " guardado en el historial"); Sync.pronto(); }
  catch (e) { toast("No se pudo guardar: " + e.message); }
}

// ------------------------------------------------------------------ ajustes, copia de seguridad y primera vez
function abreAjustes(primera) {
  const pf = perfil();
  let h = `<h2>${primera ? "Bienvenida" : "Ajustes"} ${primera ? "" : `<button class="btn sm" onclick="cierra()">Cerrar</button>`}</h2>`;
  if (primera) h += `<div class="nota">Todo lo que pongas aquí se queda en este móvil: no se envía a ningún sitio.</div>`;
  h += `<div class="ajuste"><label for="a-nomA">Nombre de quien está embarazada o con estreñimiento</label><input type="text" id="a-nomA" value="${esc(pf.nombreA || "")}" placeholder="p. ej. Ana" autocomplete="off"></div>
    <div class="ajuste"><label for="a-nomB">Nombre de quien quiere picar más ligero</label><input type="text" id="a-nomB" value="${esc(pf.nombreB || "")}" placeholder="p. ej. Luis" autocomplete="off"></div>
    <label class="check"><input type="checkbox" id="a-emb" ${pf.embarazo_guardado ? "checked" : ""}> Avisos de embarazo (AESAN: listeria, alcohol, cafeína)</label>
    <div class="ajuste"><label for="a-hasta">Avisos de embarazo hasta (fecha prevista de parto)</label><input type="date" id="a-hasta" value="${esc(pf.embarazo_hasta || "")}">
      ${pf.embarazo_caducado ? `<div class="nota">Esa fecha ya pasó: los avisos de embarazo están apagados.</div>` : `<div class="nota">Pasada esa fecha, los avisos se apagan solos.</div>`}</div>
    <label class="check"><input type="checkbox" id="a-est" ${pf.estrenimiento ? "checked" : ""}> Sugerir fibra y agua (estreñimiento)</label>
    <label class="check"><input type="checkbox" id="a-pes" ${pf.peso ? "checked" : ""}> Picoteo más ligero</label>
    <button class="btn main ancho" onclick="guardaPerfil(${primera ? "true" : "false"})">${primera ? "Seguir" : "Guardar"}</button>`;
  if (!primera) {
    h += pintaSync();
    h += `<h3 class="sub">Historial y copia de seguridad</h3>
      <div class="nota">Sirve para pasar los datos a otro móvil o no perderlos si cambias de teléfono.</div>
      <div class="botones"><button class="btn" onclick="$('f-importar').click()">Importar archivo</button><button class="btn" onclick="exporta()">Guardar copia</button>${navigator.canShare ? `<button class="btn" onclick="comparte()">Enviar copia</button>` : ""}</div>
      <h3 class="sub">Instalar como app</h3><div class="nota">En el móvil (Chrome): menú ⋮ → «Instalar aplicación» o «Añadir a pantalla de inicio». En Windows (Chrome o Edge): el icono de instalar de la barra de direcciones. Así se abre como una app y funciona sin conexión.</div>
      ${REC ? `<div class="nota" style="margin-top:6px">El micrófono 🎤 usa el dictado de Chrome, que pasa la voz por el servicio de Google.</div>` : ""}
      <h3 class="sub">Borrar</h3><button class="btn peligro" onclick="borraTodo()">Borrar todo lo de este móvil</button>
      <div class="nota pie-lista">Herramienta personal, no oficial y sin relación con Mercadona. Avisos de embarazo según el folleto público AESAN 2026 «Evita la listeriosis»; no sustituyen al médico o la matrona.</div>`;
  }
  $("ajustes-caja").innerHTML = h;
  abre("ajustes");
}
function guardaPerfil(primera) {
  const p = {nombreA: $("a-nomA").value.trim().slice(0, 30), nombreB: $("a-nomB").value.trim().slice(0, 30),
    embarazo: $("a-emb").checked, embarazo_hasta: $("a-hasta").value || "", estrenimiento: $("a-est").checked, peso: $("a-pes").checked, listo: true};
  Motor.guardaAjustes({perfil: p});
  cierra(); carga();
  toast(primera ? "Listo. Ahora importa el historial o pega un pedido." : "Guardado");
}
function importaArchivo(inp) {
  const f = inp.files && inp.files[0];
  inp.value = "";
  if (!f) return;
  if (f.size > 5e6) return toast("Archivo demasiado grande");
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      const hay = Motor.historial().pedidos.length;
      if (hay && !confirm("Esto sustituye el historial de este móvil por el del archivo. ¿Seguir?")) return;
      const tipo = Motor.importar(d);
      cierra(); carga(); Sync.pronto();
      toast(tipo === "copia" ? "Copia importada" : `Historial importado: ${Motor.historial().pedidos.length} pedidos`);
    } catch (e) { toast("No se pudo importar: " + e.message); }
  };
  r.readAsText(f);
}
function archivoCopia() {
  const d = new Date(), n = `mi-compra-copia-${d.toISOString().slice(0, 10)}.json`;
  return new File([JSON.stringify(Motor.exportar())], n, {type: "application/json"});
}
function exporta() {
  const f = archivoCopia(), a = document.createElement("a");
  a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Copia guardada en Descargas");
}
async function comparte() {
  const f = archivoCopia();
  if (!navigator.canShare || !navigator.canShare({files: [f]})) return exporta();
  try { await navigator.share({files: [f], title: "Copia de Mi compra"}); } catch (e) { /* cancelado */ }
}
function borraTodo() {
  if (!confirm("Se borra el historial, la lista, las fotos, los ajustes y la conexión de sincronización de este aparato (lo sincronizado sigue en vuestro repositorio). No se puede deshacer. ¿Seguir?")) return;
  Object.keys(localStorage).filter(k => k.startsWith(PREFIJO)).forEach(k => localStorage.removeItem(k));
  cierra(); arranca();
}

// ------------------------------------------------------------------ en la tienda física: tachar al coger y enviar por WhatsApp
function abreTienda() { if (E.vacio) return toast("Primero importa el historial o pega un pedido"); pintaTienda(); abre("tienda"); }
function enTienda() {
  const ORD = Object.keys(E.secciones);
  return E.lista.items.filter(p => !p.out && !p.casa).sort((a, b) => ORD.indexOf(a.seccion) - ORD.indexOf(b.seccion) || a.nombre.localeCompare(b.nombre, "es"));
}
function pintaTienda() {
  const its = enTienda(), hechos = its.filter(p => p.cogido).length;
  let h = `<h2>En la tienda · ${hechos} de ${its.length} <button class="btn sm" onclick="cierra()">Cerrar</button></h2>
    <div class="nota">Para ir a comprar en persona: tacha cada producto al cogerlo. Con la sincronización, quien esté en casa ve lo que ya está cogido.</div>
    <div class="botones"><button class="btn main" onclick="enviaLista()">Enviar por WhatsApp</button>`;
  if (hechos) { const i = act(() => { op({op: "cogidos_fuera"}); pintaTienda(); }); h += `<button class="btn" onclick="run(${i})">Desmarcar todo</button>`; }
  h += `</div>`;
  let sec = null;
  for (const p of its) {
    if (p.seccion !== sec) { sec = p.seccion; h += `<h3 class="sub">${esc((E.secciones[sec] || ["Otros"])[0])}</h3>`; }
    const c = act(() => { op({op: "cogido", id: p.id, v: !p.cogido}); pintaTienda(); });
    h += `<label class="extra ${p.cogido ? "hecho" : ""}"><input type="checkbox" ${p.cogido ? "checked" : ""} onclick="run(${c},event)"><span>${esc(p.nombre)} · ${cantTxt(p)}</span></label>`;
  }
  if (!its.length) h += `<div class="nota">La lista está vacía.</div>`;
  $("tienda-caja").innerHTML = h;
}
async function enviaLista() {
  const its = enTienda().filter(p => !p.cogido);
  let t = `Lista de la compra (${its.length})`, sec = null;
  for (const p of its) {
    if (p.seccion !== sec) { sec = p.seccion; t += `\n\n${(E.secciones[sec] || ["Otros"])[0].toUpperCase()}`; }
    const c = p.cant === Math.floor(p.cant) ? p.cant : String(p.cant).replace(".", ",");
    t += `\n- ${p.nombre} · ${c} ${p.unidad_txt}`;
  }
  if (navigator.share) { try { await navigator.share({text: t}); return; } catch (e) { if (e.name === "AbortError") return; } }
  window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank", "noopener");
}

// ------------------------------------------------------------------ añadir con la voz (dictado de Chrome)
function mejorDelCatalogo(txt) {
  const pal = Motor.norm(txt).split(" ").filter(w => w.length >= 3).map(w => (w.length > 4 ? w.replace(/(es|s)$/, "") : w));
  if (!pal.length || !E.catalogo) return null;
  let mejor = null, pm = 0;
  for (const [nombre, , veces] of E.catalogo) {
    const n = " " + Motor.norm(nombre) + " ", k = pal.filter(w => n.includes(w)).length;
    if (k === pal.length && 1000 * k + veces > pm) { pm = 1000 * k + veces; mejor = nombre; }
  }
  return mejor;
}
function dicta() {
  const r = new REC();
  r.lang = "es-ES"; r.interimResults = false; r.maxAlternatives = 3;
  r.onresult = e => {
    const dicho = e.results[0][0].transcript.trim();
    const partes = dicho.split(/\s*(?:,|\by\b)\s*/i).map(x => x.trim()).filter(Boolean);
    if (partes.length > 1 && !E.vacio) {
      const n = partes.map(x => mejorDelCatalogo(x) || x);
      for (const x of n) Motor.aplicar({op: "añadir", nombre: x});
      carga(); Sync.pronto(); toast("Añadido: " + n.join(", "));
    } else {
      $("nuevo").value = mejorDelCatalogo(dicho) || dicho; $("nuevo").focus();
      toast(`He entendido «${dicho}». Si está bien, pulsa Añadir.`);
    }
  };
  r.onerror = e => toast(e.error === "not-allowed" ? "Chrome no tiene permiso para el micrófono" : e.error === "no-speech" ? "No he oído nada" : "No te he entendido");
  r.onend = () => $("mic").classList.remove("on");
  try { r.start(); $("mic").classList.add("on"); toast("Te escucho: di un producto (o varios con «y»)"); } catch (e) { toast("El micrófono no está disponible"); }
}

// ------------------------------------------------------------------ sincronizar entre aparatos (repositorio privado de GitHub, cifrado)
function pintaSync() {
  let h = `<h3 class="sub">Sincronizar entre aparatos</h3>`;
  if (Sync.activo()) {
    h += `<div class="nota">Conectado a <b>${esc(Sync.repo())}</b>. Historial y lista viajan cifrados; nombres y avisos de salud se quedan en cada aparato.</div>
      <div class="nota" id="sync-estado" style="margin-top:6px">${esc(Sync.texto())}</div>
      <div class="botones"><button class="btn main" onclick="sincronizaYa()">Sincronizar ahora</button><button class="btn" onclick="copiaCodigo()">Código para otro aparato</button><button class="btn" onclick="desconectaSync()">Desconectar</button></div>`;
  } else {
    h += `<div class="nota">Junta los dos móviles y Windows. Hace falta un repositorio privado de GitHub para los datos y una llave de GitHub limitada a él. Los datos salen cifrados con vuestra clave familiar: GitHub no puede leerlos.</div>
      <div class="ajuste"><label for="s-repo">Repositorio de datos (usuario/nombre)</label><input type="text" id="s-repo" placeholder="usuario/mi-compra-datos" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="ajuste"><label for="s-token">Llave de GitHub o código «mc1.…» de otro aparato</label><input type="password" id="s-token" autocomplete="off" spellcheck="false"></div>
      <div class="ajuste"><label for="s-frase">Clave familiar (la misma en todos los aparatos, mínimo 8 caracteres)</label><input type="password" id="s-frase" autocomplete="new-password"></div>
      <button class="btn main ancho" onclick="conectaSync()">Conectar y sincronizar</button>
      <div class="nota" style="margin-top:6px">Si olvidáis la clave familiar, lo sincronizado no se puede leer (cada aparato conserva su copia).</div>`;
  }
  return h;
}
async function conectaSync() {
  const v = id => $(id).value;
  toast("Conectando…");
  try {
    await Sync.conecta({repo: v("s-repo"), token: v("s-token"), frase: v("s-frase")});
    carga(); abreAjustes(); toast("Conectado y sincronizado");
  } catch (e) { toast("No se pudo: " + e.message); }
}
async function sincronizaYa() {
  try { const c = await Sync.sincroniza(); if (c) carga(); abreAjustes(); toast(c ? "Sincronizado: hay cambios de otro aparato" : "Sincronizado"); }
  catch (e) { toast("No se pudo: " + e.message); }
}
async function copiaCodigo() {
  const c = Sync.codigo();
  try { await navigator.clipboard.writeText(c); toast("Código copiado. Lleva la llave: pásalo solo a vuestros aparatos y borra el mensaje después. La clave familiar se teclea aparte."); }
  catch (e) { prompt("Copia este código (lleva la llave de GitHub):", c); }
}
function desconectaSync() {
  if (!confirm("Este aparato deja de sincronizar. Sus datos se quedan aquí y lo sincronizado sigue en el repositorio. ¿Seguir?")) return;
  Sync.desconecta(); abreAjustes(); toast("Desconectado");
}

// ------------------------------------------------------------------ ventanas y avisos
function abre(m) { $("m-" + m).classList.add("on"); document.body.style.overflow = "hidden"; }
function cierra() { document.querySelectorAll(".modal").forEach(m => m.classList.remove("on")); document.body.style.overflow = ""; }
document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m && m.id !== "m-ajustes") cierra(); }));
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove("on"), Math.max(2600, t.length * 60)); }
document.addEventListener("keydown", e => { if (e.key === "Escape") cierra(); });
window.addEventListener("storage", e => { if (e.key && e.key.startsWith(PREFIJO)) carga(); });

function arranca() {
  try { carga(); }
  catch (e) { $("secciones").innerHTML = `<div class="vacio">No se pudo cargar: ${esc(e.message)}</div>`; }
  if (!perfil().listo) abreAjustes(true);
}
arranca();
if (REC) $("mic").hidden = false;
Sync.arranca({cambio: () => { carga(); if ($("m-tienda").classList.contains("on")) pintaTienda(); }, estado: t => { $("sinc").textContent = t; const c = $("sync-estado"); if (c) c.textContent = t; }});
$("sinc").textContent = Sync.texto();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
