"use strict";
// Motor de «Mi compra»: reglas, historial, lista propuesta, fichas y lector de pedidos pegados.
// Es el mismo cálculo que la versión de escritorio (reglas.py + datos_compra.py), pasado a JavaScript.
// No lleva nombres ni datos de nadie: los nombres y los modos (embarazo, fibra, picoteo) se eligen en
// cada móvil y se guardan solo allí. Los avisos de embarazo siguen el folleto público AESAN 2026
// «Evita la listeriosis». Nada de esto sustituye al médico o la matrona.
(function (raiz) {
  const M = {};

  // ================================================================ utilidades de texto
  function norm(s) {
    s = String(s || "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
    s = s.replace(/%/g, " % ");
    s = s.replace(/[^a-z0-9%,]+/g, " ");
    return " " + s.replace(/\s+/g, " ").trim() + " ";
  }
  function slug(s) {
    return norm(s).replace(/%/g, "pc").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }
  const tiene = (n, ...claves) => claves.some(c => n.includes(c));
  function encaja(clave, n) {   // «a|b» = alternativas; «=x» = nombre exacto
    for (const alt of clave.split("|")) {
      if ((alt.startsWith("=") && n.trim() === alt.slice(1)) || (!alt.startsWith("=") && n.includes(alt))) return true;
    }
    return false;
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const rnd = (x, d) => Number(x.toFixed(d));

  // ================================================================ perfil del hogar (lo pone cada móvil)
  // A = quien está embarazada o con estreñimiento; B = quien quiere picar más ligero.
  let PERFIL = {nombreA: "", nombreB: "", embarazo: false, estrenimiento: false, peso: false};
  M.perfil = p => { if (p) PERFIL = Object.assign({}, PERFIL, p); return PERFIL; };
  const nomA = () => (PERFIL.nombreA || "").trim() || "Persona 1";
  const nomB = () => (PERFIL.nombreB || "").trim() || "Persona 2";
  const t = s => String(s).replace(/\{A\}/g, nomA()).replace(/\{B\}/g, nomB());

  // ================================================================ secciones
  const SECCIONES = {
    fv: ["Fruta y verdura", "#4c9a5b"], cp: ["Carne, pescado y charcutería", "#b5533c"], cg: ["Congelados", "#3d7cb8"],
    lh: ["Lácteos y huevos", "#c49a2c"], dp: ["Despensa", "#8a6a4a"], pc: ["Picoteo y dulce", "#c4702c"],
    bb: ["Bebidas", "#3c8f9a"], hg: ["Limpieza y hogar", "#7a6aa8"], hy: ["Higiene", "#a0587a"],
  };
  const _GATOS = [" nuske", " compy"];
  const _CONGELADO = ["ultracongelad", "congelad", "cubos de hielo", "helado"];
  const _HOGAR = ["bosque verde"];
  const _HIGIENE = ["deliplus", "nivea", "rexona", "colgate", "evax", "tresemme", "nelly", "lysee", "facial clean",
    "champu", "dentifrico", "desodorante", "gel de bano", "maquinilla", "tampon", "protegeslip", "compresa", "toallitas", "laca cabello"];
  const _BEBIDA = ["agua mineral", "agua de soda", "cerveza", "vino ", "refresco", "gaseosa", "bebida ", "infusion", " cafe ", "energy drink"];
  const _DESPENSA = ["salsa", "piquillo", "tomate triturado", "tomate tamizado", "exprimido", "maiz dulce", "esparragos",
    "macedonia", "cebollitas", "cebolla caramelizada", "pure de patatas", "en su jugo", " atun ", "anchoa",
    "gazpacho", "salmorejo", " sopa ", "caldo", "crema de pollo", "chili con carne", "fideo", " pasta ",
    "spaghetti", "tallarines", " arroz ", "lenteja", "garbanzo", "guisantes", "harina", "pan rallado",
    "aceite de oliva", "sazonador", "canela", "edulcorante", "panela", "cacao soluble", "cereales",
    "confitura", "soja texturizada", "para ahumar", "allioli", " pan ", "piadina", "tortillas de trigo",
    "gnocchi", "helices", "fusill", "miso"];
  const _PICOTEO = ["nachos", "patatas fritas", "patatas light", "palomitas", "tortitas", "pistacho", "almendra",
    "avellana", "pipas", "altramuces", "banderillas", "pepinillos", "aceitunas", "jalapenos", "chocolate",
    "crema al cacao", "galletas", "barritas", "caramelos", "pajaritas", "picatostes"];
  const _CARNE = ["jamon", "chorizo", "bacon", "taquitos", "pechuga", " pollo", "burger", "hamburguesa", "filetes",
    "chuletas", "longaniza", "panceta", "carne", "salmon", "trucha", "compango", "fiambre", "cachopo",
    "alas de", "muslo", "arreglo para cocido", "boquerones", "surimi", "salpicon", "marisco", "calamar",
    "merluza", "langostino", "mejillon", "poton", " lomo "];
  const _LACTEO = ["queso", "mozzarella", "huevos", " nata ", " leche ", "yogur"];
  const _FRUTA_VERDURA = ["banana", " uva ", "pimiento", "tomate", " ajo", "lechuga", "canonigos", "ensalada", "arandanos",
    "champinon", "patata", "zanahoria", "albaricoque", "kiwi", "pepino", " pera ", "berenjena",
    "cebolla", "repollo", "aguacate", "albahaca", "fresas", "kaki", "melocoton", "paraguayo",
    "sandia", " col ", "manzana", "limon", "brotes"];
  function seccion(nombre) {
    const n = norm(nombre);
    for (const [clave, lista] of [["gato", _GATOS], ["cg", _CONGELADO], ["hg", _HOGAR], ["hy", _HIGIENE],
      ["bb", _BEBIDA], ["pc", _PICOTEO], ["dp", _DESPENSA], ["cp", _CARNE], ["lh", _LACTEO], ["fv", _FRUTA_VERDURA]]) {
      if (tiene(n, ...lista)) return clave;
    }
    return "dp";
  }

  // ================================================================ avisos
  // clave: [texto corto, nivel, explicación para la ficha]
  const AVISOS = {
    evitar: ["Embarazo: evitar", "r", "AESAN: evitarlo en el embarazo por la listeria."],
    alcohol: ["Solo {B}", "r", "Alcohol: {A} nada durante el embarazo."],
    cafeina: ["Cafeína", "a", "Cafeína: {A}, poca (límite general en el embarazo: 200 mg al día)."],
    curado: ["Solo cocinado", "a", "Curado: en el embarazo, solo bien cocinado (más de 70 °C, 2 min), en guiso o al horno."],
    serrano: ["Solo {B} o cocinado", "a", "Jamón curado en crudo: {A} no. Cocinado a más de 70 °C, sí."],
    fiambre: ["Calentar antes", "a", "Fiambre o asado listo para comer: en el embarazo, recalentarlo bien antes."],
    queso_frio: ["Solo fundido", "a", "Queso loncheado o rallado industrial: en el embarazo, solo fundido o gratinado."],
    queso_fresco: ["¿Pasteurizado?", "a", "Queso fresco o blando: vale si la etiqueta dice leche pasteurizada."],
    marisco_cocido: ["Solo caliente", "a", "Marisco cocido: en el embarazo, solo bien caliente, no en frío."],
    fruta_cong: ["Mirar etiqueta", "a", "Fruta congelada: si la etiqueta dice «cocinar antes de consumir», cocinarla (compota, horno)."],
    crudo: ["Bien hecho", "a", "Carne o pescado: bien hecho, sin zonas crudas ni rosadas."],
    huevo: ["Bien cuajado", "a", "Huevo: bien cuajado; nada de huevo crudo (mayonesa casera, mousse)."],
    calorico: ["Calórico", "cal", "Calórico: mejor ración pequeña; es fácil pasarse por ansiedad."],
    punado: ["Un puñado", "cal", "Grasas buenas pero calórico: un puñado (unos 25 g)."],
    saciante: ["Sacia, ligero", "sac", "Sacia con pocas calorías: buen picoteo para {B}."],
    fibra: ["Fibra", "fib", "Fibra: ayuda a {A} con el estreñimiento y sacia."],
    agua: ["Más agua", "fib", "Beber más agua ayuda con el estreñimiento."],
  };
  const AV = k => AVISOS[k].map(t);

  function avisos(nombre) {
    const n = norm(nombre), a = [];
    if (tiene(n, "salpicon", "canonigos", "ensalada de la casa", "brotes tiernos", "boquerones en vinagre", "surimi")) a.push("evitar");
    if (tiene(n, "vino ", "cerveza", "steinburg", "mahou") && !tiene(n, "0,0", "sin alcohol")) a.push("alcohol");
    if ((tiene(n, "energetica", "energy drink", " cafe ") && !tiene(n, "filtros")) || (tiene(n, "coca cola") && !tiene(n, "zero cafeina"))) a.push("cafeina");
    if (tiene(n, "jamon serrano") && !tiene(n, "sabor jamon")) a.push("serrano");
    else if (tiene(n, "taquitos de jamon", "chorizo", "compango", "bacon", "panceta", "arreglo para cocido")) a.push("curado");
    if (tiene(n, "tiras de pechuga", "fiambre", "jamon cocido", "pollo asado", "muslo de pollo")) a.push("fiambre");
    if (tiene(n, "queso rallado", "queso lonchas", "lonchas fundido")) a.push("queso_frio");
    if (tiene(n, " feta ", "mozzarella fresca", "queso fresco burgos", "cottage", "queso untar")) a.push("queso_fresco");
    if (tiene(n, "langostino cocido", "mejillon cocido", "cocido hacendado congelado")) a.push("marisco_cocido");
    if (tiene(n, "ultracongelad", "congelad") && tiene(n, "fresas", "arandanos", "frutas", "aguacate")) a.push("fruta_cong");
    if (tiene(n, "salmon", "trucha", "carne picada", "burger", "hamburguesa", "calamar", "merluza", "langostino crudo", "longaniza")
      && !a.includes("fiambre") && !tiene(n, "pan de burger", " gato")) a.push("crudo");
    if (tiene(n, "huevos")) a.push("huevo");
    if (tiene(n, "nachos", "patatas fritas", "patatas light", "chocolate", "crema al cacao", "galletas", "barritas",
      "lasana", "pizza bites", "crispy", "empanadillas", "cachopo", "allioli", "salsa ranch", "salsa barbacoa", "gnocchi rellena")
      && !tiene(n, "bebida de avena")) a.push("calorico");
    else if (a.includes("alcohol")) a.push("calorico");
    if (tiene(n, "pistacho", "almendra", "avellana natural", "pipas")) a.push("punado");
    if (tiene(n, "altramuces", "pepinillos", "banderillas", "aceitunas", "palomitas", "queso fresco batido",
      "queso fresco burgos", "gazpacho", " sopa ", "caldo", "wakame")) a.push("saciante");
    if ((tiene(n, "kiwi", "ciruela", "garbanzo", "lenteja", "guisantes", "integral", "12 cereales", "pan de fibra", "centeno",
      "espinaca", "brocoli", "pisto", "coliflor", "parrillada", "zanahoria", "repollo", "col lombarda", "alcachofa", "judia", "avena")
      || n.startsWith(" pera ")) && !tiene(n, "bebida de avena", "panela")) a.push("fibra");
    if (tiene(n, "agua mineral")) a.push("agua");
    return a;
  }

  const CUIDADO = ["curado", "fiambre", "queso_frio", "queso_fresco", "marisco_cocido", "fruta_cong", "crudo", "huevo"];
  function semaforo(nombre, listaAvisos) {   // {A: [color, motivo], B: [color, motivo]} con v, a, r
    const a = listaAvisos || avisos(nombre), n = norm(nombre);
    let A, B;
    if (a.includes("evitar")) A = ["r", "Evitar en el embarazo (listeria)"];
    else if (a.includes("alcohol")) A = ["r", "Alcohol: nada en el embarazo"];
    else if (a.includes("cafeina") && tiene(n, "energetica", "energy drink")) A = ["r", "Bebida energética: mejor no en el embarazo"];
    else if (a.includes("cafeina")) A = ["a", "Cafeína: poca"];
    else if (a.includes("serrano")) A = ["a", "Solo cocinado a más de 70 °C"];
    else if (CUIDADO.some(k => a.includes(k))) A = ["a", AV(a.find(k => CUIDADO.includes(k)))[0]];
    else if (a.includes("calorico") && tiene(n, "chocolate", "tortitas", "galletas", "crema al cacao", "barritas")) A = ["a", "Mucho azúcar: poca cantidad y con fruta"];
    else if (a.includes("calorico") && tiene(n, "nachos", "patatas fritas", "patatas light")) A = ["a", "Mucha sal: poca cantidad"];
    else if (a.includes("fibra")) A = ["v", "Fibra: ayuda al tránsito"];
    else if (a.includes("agua")) A = ["v", "Beber más ayuda al tránsito"];
    else A = ["v", "Sin problema"];
    if (a.includes("calorico")) B = ["r", "Calórico: ración pequeña"];
    else if (a.includes("punado")) B = ["a", "Bueno, pero solo un puñado"];
    else if (a.includes("saciante")) B = ["v", "Sacia con pocas calorías"];
    else if (a.includes("fibra")) B = ["v", "Fibra: sacia"];
    else B = ["v", "Sin problema"];
    return {A, B};
  }

  // ================================================================ sustitutos y familias
  const SUSTITUTOS = [
    ["salpicon de marisco", "Langostino crudo y pelado Hacendado ultracongelado", "Marisco listo para comer: evitar. El langostino crudo, bien cocinado, vale."],
    ["canonigos", "Lechugas corazón romana", "Ensalada de bolsa: evitar. Lechuga entera, lavada en casa."],
    ["ensalada mezcla brotes", "Lechugas corazón romana", "Ensalada de bolsa: evitar. Lechuga entera, lavada en casa."],
    ["ensalada de la casa", "Lechugas corazón romana", "Ensalada de bolsa: evitar. Lechuga entera, lavada en casa."],
    ["boquerones en vinagre", "Atún claro al natural Hacendado", "Pescado marinado en crudo: evitar."],
    ["surimi", "Atún claro al natural Hacendado", "Mejor atún en lata durante el embarazo."],
    ["pan de molde blanco sin corteza", "Pan de molde 12 cereales y semillas Hacendado", "Más fibra para el estreñimiento."],
    ["pan tostado classic", "Pan tostado 100% integral", "Más fibra para el estreñimiento."],
    ["nachos", "Palomitas de maíz con sal Hacendado para microondas", "Un bol de palomitas tiene muchas menos calorías."],
    ["patatas fritas onduladas", "Palomitas de maíz con sal Hacendado para microondas", "Un bol de palomitas tiene muchas menos calorías."],
    ["tortitas de arroz con chocolate", "Tortitas de arroz Hacendado", "Mucho menos azúcar."],
    ["chocolate con leche hacendado avellanas", "Chocolate extrafino con leche Hacendado 0% azúcares añadidos", "Sin azúcar añadido."],
    ["coca cola zero azucar ", "Refresco Coca-Cola zero azúcar zero cafeína", "Sin cafeína."],
  ];
  function sustituto(nombre) {
    const n = norm(nombre);
    for (const [clave, por, motivo] of SUSTITUTOS) if (n.includes(clave) && norm(por) !== n) return [por, motivo];
    return null;
  }
  const FAMILIAS = [
    ["tortitas", ["tortitas"]], ["snack salado", ["nachos", "patatas fritas", "patatas light", "palomitas", "pajaritas"]],
    ["picoteo ligero", ["altramuces", "pepinillos", "banderillas", "aceitunas", "jalapenos"]],
    ["frutos secos", ["pistacho", "almendra", "avellana", "pipas"]], ["pan", [" pan de molde", "pan tostado", "pan de fibra"]],
    ["queso rallado", ["queso rallado"]], ["queso fresco", ["queso fresco", "cottage", "queso untar"]], ["agua", ["agua mineral"]],
    ["cerveza", ["cerveza"]], ["vino", ["vino "]], ["refresco", ["refresco", "gaseosa"]], ["bebida energética", ["energetica", "energy drink"]],
    ["legumbre", ["garbanzo", "lenteja", "guisantes"]],
    ["fruta", ["banana", "kiwi", "pera conferencia", "manzana", " uva ", "kaki", "albaricoque", "melocoton", "paraguayo"]],
    ["verdura congelada", ["espinaca", "brocoli", "pisto", "coliflor", "parrillada", "pimiento rojo y verde"]],
    ["ensalada", ["lechuga", "canonigos", "ensalada", "brotes"]], ["chocolate", ["chocolate", "crema al cacao"]],
    ["galletas", ["galletas", "barritas"]], ["sopa", [" sopa ", "caldo", "crema de pollo"]], ["atún", [" atun "]],
    ["jamón", ["jamon serrano", "jamon cocido", "taquitos de jamon"]],
    ["patatas", ["patatas prefritas", "patatas para microondas", " patata ", " patatas "]],
    ["papel higiénico", ["papel higienico"]], ["detergente", ["detergente"]], ["lavavajillas", ["lavavajillas"]],
    ["colgador WC", ["colgador wc"]], ["ambientador", ["ambientador"]], ["dentífrico", ["dentifrico"]], ["champú", ["champu"]],
    ["gel de baño", ["gel de bano", "gel champu"]], ["desodorante", ["desodorante"]], ["fideos orientales", ["fideos orientales"]],
    ["pasta", ["spaghetti", "tallarines", "fusill", "helices", "fideo "]], ["arroz", [" arroz "]],
    ["tomate en conserva", ["tomate triturado", "tomate tamizado", "salsa de tomate"]],
  ];
  function familia(nombre) {
    const n = norm(nombre);
    for (const [f, claves] of FAMILIAS) if (tiene(n, ...claves)) return f;
    return null;
  }

  // ================================================================ calorías comprobadas, fichas y platos
  // Solo cifras comprobadas (USDA FoodData Central). Si no está aquí: «en la etiqueta».
  const KCAL = {
    "Banana": {rac: ["≈ 105 kcal", "1 banana"], kcal100: "89", extra: [["2,6 g", "fibra por 100 g"]]},
    "Kiwi verde": {rac: ["≈ 45 kcal", "1 kiwi"], kcal100: "61", extra: [["3 g", "fibra por 100 g"], ["93 mg", "vitamina C por 100 g"]]},
    "Pera Conferencia": {rac: ["≈ 100 kcal", "1 pera"], kcal100: "57", extra: [["3,1 g", "fibra por 100 g"]]},
    "Garbanzo cocido Pedrosillano Hacendado": {rac: ["≈ 180 kcal", "ración de 130 g"], kcal100: "139", extra: [["6,4 g", "fibra por 100 g"], ["7 g", "proteína por 100 g"]]},
    "Lenteja cocida Hacendado": {rac: ["≈ 150 kcal", "ración de 130 g"], kcal100: "116", extra: [["7,9 g", "fibra por 100 g"], ["9 g", "proteína por 100 g"]]},
    "Nachos Hacendado": {rac: ["≈ 140 kcal", "puñado de 30 g"], kcal100: "473", extra: [["≈ 950 kcal", "la bolsa de 200 g"]]},
    "Palomitas de maíz con sal Hacendado para microondas": {rac: ["≈ 80 kcal", "bol de 20 g (sin aceite)"], kcal100: "387", extra: [["14,5 g", "fibra por 100 g"]], nota: "Cifra de palomitas sin aceite; las de microondas llevan algo de aceite: algo más."},
    "Altramuces Hacendado": {rac: ["≈ 120 kcal", "100 g"], kcal100: "119", extra: [["15,6 g", "proteína por 100 g"]]},
  };
  const FUENTE_KCAL = "USDA FoodData Central, por 100 g. La etiqueta del producto manda.";
  const FICHAS = {
    "Kiwi verde": ["{A}: 2 kiwis al día ayudan al tránsito (fibra y actinidina). Bueno para el estreñimiento.",
      "Un kiwi da unos 70 mg de vitamina C: buena parte de lo del día.", "{B}: dulce y con pocas calorías: buen postre."],
    "Garbanzo cocido Pedrosillano Hacendado": ["{B}: fibra + proteína: sacia mucho con pocas calorías.",
      "{A}: fibra para el estreñimiento. Pueden dar gases: raciones pequeñas al principio y enjuagar el bote.", "Listo para comer: vale en el embarazo."],
    "Tortitas de arroz con chocolate con leche Hacendado": ["Crujientes y dulces: quitan el antojo.",
      "{B}: son de lo más calórico del picoteo, y es fácil comerse el paquete por ansiedad.", "{A}: para el antojo de dulce, mejor 1 tortita con fruta que el paquete."],
    "Nachos Hacendado": ["Maíz con algo de fibra.", "{B}: muy calóricos y salados; la bolsa entera son casi 950 kcal.",
      "Embarazo: sin problema; si llevan queso, que esté gratinado."],
  };
  const BENEFICIO_SECCION = {
    fv: "Fruta o verdura: vitaminas y fibra. Lavarla bien en casa.", cp: "Proteína: sacia.",
    cg: "Congelado: dura mucho y aprovecha el congelador.", lh: "Calcio y proteína.", dp: "De despensa: aguanta mucho.",
    pc: "Picoteo: mejor en ración pequeña.", bb: "Bebida.", hg: "Limpieza y hogar.", hy: "Higiene.",
  };
  const PAT = "=patata|=patatas|patatas para microondas";
  const ARROZ = "arroz vaporizado|arroz para microondas|arroz con verduras|arroz tres delicias";
  const PLATOS = [
    {n: "Lentejas con pisto y espinacas", nota: "Fibra · sacia · 15 min", ing: ["lenteja", "pisto", "espinaca"], t: "inv"},
    {n: "Salmón al horno con patata y brócoli", nota: "Bien hecho, sin rosa · 30 min", ing: ["salmon", PAT, "brocoli"], t: null},
    {n: "Garbanzos salteados con espinacas y ajo", nota: "Fibra · 15 min", ing: ["garbanzo", "espinaca", " ajo"], t: null},
    {n: "Sopa de cocido con garbanzos", nota: "Invierno · taquitos hervidos", ing: ["sopa de cocido", "garbanzo", "taquitos de jamon"], t: "inv"},
    {n: "Pera asada con canela", nota: "Para el antojo de dulce · fibra", ing: ["pera conferencia", "canela"], t: "inv"},
    {n: "Kiwi con queso batido 0 %", nota: "Postre · 2 min", ing: ["kiwi", "queso fresco batido"], t: null},
    {n: "Fajitas de pollo con verduras", nota: "10 min · relleno bien caliente", ing: ["relleno fajitas", "tortillas de trigo"], t: null},
    {n: "Crema de zanahoria y patata", nota: "Ligera y saciante · 25 min", ing: ["zanahoria", PAT, "cebolla"], t: "inv"},
    {n: "Pisto con huevo", nota: "Huevo bien cuajado · 10 min", ing: ["pisto", "huevos"], t: null},
    {n: "Arroz con pollo y pimiento", nota: "25 min", ing: [ARROZ, "filetes pechuga de pollo|tiras de pechuga|salteado de pollo|jamoncitos de pollo|pollo asado", "pimiento"], t: null},
    {n: "Ensalada de romana, tomate, atún y maíz", nota: "Lechuga lavada en casa · 10 min", ing: ["lechuga", "tomate", " atun ", "maiz"], t: "ver"},
    {n: "Chili con carne con arroz", nota: "Invierno · 10 min", ing: ["chili con carne", ARROZ], t: "inv"},
    {n: "Pizza rápida en tortilla", nota: "Queso gratinado: vale · 12 min", ing: ["tortillas de trigo", "tomate triturado", "queso rallado"], t: null},
    {n: "Merluza al horno con patata", nota: "Bien hecha · 25 min", ing: ["merluza", PAT], t: null},
    {n: "Gazpacho con picatostes", nota: "Verano · listo", ing: ["gazpacho"], t: "ver"},
    {n: "Champiñones con ajo y taquitos", nota: "Taquitos bien hechos · 10 min", ing: ["champinon", " ajo", "taquitos de jamon"], t: null},
    {n: "Tortilla de patata bien cuajada", nota: "20 min", ing: ["huevos", PAT, "cebolla"], t: null},
    {n: "Manzana asada con canela", nota: "Antojo de dulce · horno 20 min", ing: ["manzana", "canela"], t: "inv"},
    {n: "Kebab de pollo con ensalada", nota: "Relleno bien caliente · 10 min", ing: ["relleno para kebab", "lechuga", "tomate"], t: null},
    {n: "Salteado de verduras con garbanzos", nota: "Fibra · 15 min", ing: ["pimiento rojo y verde", "garbanzo"], t: null},
  ];
  const SUGERIR_FIBRA = [["Kiwi verde", 8, "2 al día ayudan al tránsito"], ["Pera Conferencia", 4, "Con piel, fibra"]];
  const SUGERIR_PICOTEO = ["Altramuces Hacendado", "Banderillas picantes Hacendado", "Pepinillos agridulces Hacendado",
    "Palomitas de maíz con sal Hacendado para microondas"];
  const AGUA_MIN = 4;

  // ================================================================ fechas y números
  const VENTANA = 13, RECIENTES = 4;
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const INVIERNO = [10, 11, 12, 1, 2, 3];
  const dos = n => String(n).padStart(2, "0");
  const isoDe = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const hoyIso = () => isoDe(new Date());
  const ahoraIso = () => { const d = new Date(); return `${isoDe(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`; };
  function fechaValida(a, m, d) { const x = new Date(a, m - 1, d); return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d ? x : null; }
  const num = s => (s ? parseFloat(s.replace(/\./g, "").replace(/,/g, ".")) : null);
  function leerCant(s) {
    const m = /^\s*(\d+(?:,\d+)?)\s*(uds?\.?|packs?|kg|g)\s*$/i.exec(s || "");
    if (!m) return [null, null];
    let u = m[2].toLowerCase().replace(/\.+$/, "");
    u = {uds: "ud", ud: "ud", packs: "pack", pack: "pack"}[u] || u;
    return [num(m[1]), u];
  }
  const unidadTxt = (cant, u) => (u === "ud" || u === "pack" ? u + (cant !== 1 ? "s" : "") : u || "ud");
  function fechaTxt(iso) { const [a, m, d] = iso.split("-").map(Number); return `${dos(d)}-${MESES[m - 1]}-${a}`; }
  const temporada = hoy => (INVIERNO.includes(parseInt((hoy || hoyIso()).slice(5, 7), 10)) ? "inv" : "ver");
  function quote(s) {   // como urllib.parse.quote de Python (deja «/» y codifica !'()*)
    return encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%2F/g, "/");
  }
  const urlBuscar = nombre => "https://tienda.mercadona.es/search-results?query=" + quote(nombre);
  const porFecha = (a, b) => cmp(b.fecha, a.fecha);   // más reciente primero (estable)

  // ================================================================ guardado (lo pone la pantalla: localStorage en el móvil)
  let ALMACEN = (() => { const m = {}; return {get: k => (k in m ? JSON.parse(m[k]) : null), set: (k, v) => { m[k] = JSON.stringify(v); }}; })();
  M.usa = a => { ALMACEN = a; };
  const leer = (k, def) => { const v = ALMACEN.get(k); return v == null ? def : v; };
  const guardar = (k, v) => ALMACEN.set(k, v);
  const historial = () => leer("hist", {version: 1, pedidos: []});
  function ajustes() {
    const a = leer("ajustes", {});
    const perfil = Object.assign({embarazo: false, estrenimiento: false, peso: false}, a.perfil || {});
    // «embarazo_hasta» (fecha prevista de parto): pasado ese día, los avisos de embarazo se apagan solos
    perfil.embarazo_guardado = !!perfil.embarazo;
    perfil.embarazo_caducado = !!(perfil.embarazo && perfil.embarazo_hasta && hoyIso() > perfil.embarazo_hasta);
    if (perfil.embarazo_caducado) perfil.embarazo = false;
    return {perfil, fijos_mercadona: a.fijos_mercadona === undefined ? null : a.fijos_mercadona};
  }
  function guardaAjustes(a) { const v = leer("ajustes", {}); guardar("ajustes", Object.assign(v, a)); }

  // ================================================================ estadísticas por producto
  function estadisticas(hist, hoy) {
    hoy = hoy || hoyIso();
    const tmp = temporada(hoy);
    const pedidos = hist.pedidos.slice().sort(porFecha);
    const ventana = pedidos.slice(0, VENTANA);
    const prod = new Map();
    pedidos.forEach((p, i) => {
      const mes = parseInt(p.fecha.slice(5, 7), 10);
      for (const l of p.lineas) {
        let s = prod.get(l.nombre);
        if (!s) { s = {nombre: l.nombre, pres: ventana.map(() => false), n_total: 0, cant: null, unidad: null, fecha_ult: null, precio: null, nInv: 0, nVer: 0, fechas: [], precios: []}; prod.set(l.nombre, s); }
        s.n_total += 1;
        if (s.fechas[s.fechas.length - 1] !== p.fecha) s.fechas.push(p.fecha);   // más reciente primero
        if (l.cant && l.importe && (!s.unidad || (l.unidad || "ud") === s.unidad)) s.precios.push([p.fecha, rnd(l.importe / l.cant, 4)]);
        if (s.fecha_ult == null) s.fecha_ult = p.fecha;
        if (i < ventana.length) { s.pres[i] = true; if (INVIERNO.includes(mes)) s.nInv += 1; else s.nVer += 1; }
        if (s.cant == null && l.cant) { s.cant = l.cant; s.unidad = l.unidad || "ud"; }
        if (s.precio == null && l.cant && l.importe) s.precio = rnd(l.importe / l.cant, 4);
      }
    });
    for (const s of prod.values()) {
      s.id = slug(s.nombre); s.seccion = seccion(s.nombre); s.avisos = avisos(s.nombre);
      const n = s.pres.filter(Boolean).length, rec = s.pres.slice(0, RECIENTES).filter(Boolean).length;
      s.n = n; s.de = ventana.length; s.rec = rec;
      s.nuevo_ultimo = s.n_total === 1 && s.pres.length > 0 && s.pres[0];
      const comida = ["fv", "cg", "cp", "dp", "lh"].includes(s.seccion);
      if (s.seccion === "gato") s.tipo = "gato";
      else if (n >= 6 && rec >= 1) s.tipo = "fijo";
      else if (n >= 2 && rec >= 2) s.tipo = "vez";
      else if (comida && rec === 0 && tmp === "inv" && s.nInv >= 2 && s.nVer === 0) s.tipo = "inv";
      else if (comida && rec === 0 && tmp === "ver" && s.nVer >= 2 && s.nInv === 0) s.tipo = "ver";
      else if ((tmp === "inv" && s.nVer >= 2 && s.nInv === 0) || (tmp === "ver" && s.nInv >= 2 && s.nVer === 0)) s.tipo = "fuera";
      else s.tipo = "otro";
    }
    return prod;
  }
  function porNombre(prod, nombre) {
    if (prod.has(nombre)) return prod.get(nombre);
    const n = norm(nombre);
    for (const s of prod.values()) if (norm(s.nombre) === n) return s;
    return null;
  }

  // ================================================================ lista
  function item(s, tipo, origen, cant) {
    return {id: s.id, nombre: s.nombre, cant: cant || s.cant || 1, unidad: s.unidad || "ud", tipo, origen, casa: false, out: false, hecho: false};
  }
  const itemLibre = (nombre, cant) => ({id: slug(nombre), nombre: nombre.trim(), cant: cant || 1, unidad: "ud", tipo: "nuevo", origen: "añadido", casa: false, out: false, hecho: false});
  function nuevaLista(hist, prod) {
    const items = [];
    for (const s of prod.values()) if (["fijo", "vez", "inv", "ver"].includes(s.tipo)) items.push(item(s, s.tipo, "propuesta"));
    const nombres = new Set(items.map(i => i.nombre));
    if (ajustes().perfil.estrenimiento) {
      for (const [nombre, cant] of SUGERIR_FIBRA.slice(0, 1)) {
        const s = porNombre(prod, nombre);
        if (s && !nombres.has(s.nombre)) items.push(item(s, "nuevo", "sugerido", cant));
      }
    }
    const ultimo = hist.pedidos.slice().sort(porFecha)[0];
    return {creada: ahoraIso(), basada_en: ultimo ? ultimo.id : "", items};
  }
  function lista(hist, prod) {
    let l = leer("lista", null);
    if (l == null) {   // hecha sola (no pedida): al sincronizar no pisa una lista que alguien ya ha tocado
      hist = hist || historial(); prod = prod || estadisticas(hist); l = Object.assign(nuevaLista(hist, prod), {auto: true}); guardar("lista", l);
    }
    return l;
  }
  const ya = () => Date.now();   // marca de tiempo de cada cambio: decide qué gana al juntar dos aparatos
  function anadir(l, it, prod, nombre, cant) {
    nombre = (nombre || "").trim();
    if (!nombre) return;
    const s = porNombre(prod, nombre), iid = s ? s.id : slug(nombre);
    if (it.has(iid)) { const x = it.get(iid); x.out = false; x.casa = false; if (cant) x.cant = cant; x.t = ya(); return; }
    const x = s ? item(s, ["fijo", "vez", "inv", "ver"].includes(s.tipo) ? s.tipo : "nuevo", "añadido", cant) : itemLibre(nombre, cant || 1);
    x.t = ya(); l.items.push(x); it.set(iid, x);
  }
  function aplicar(op) {
    const hist = historial(), prod = estadisticas(hist);
    let l = lista(hist, prod);
    delete l.auto;
    const it = new Map(l.items.map(i => [i.id, i]));
    const o = op.op, i = it.get(op.id);
    if (i) i.t = ya();
    if (o === "nueva") l = nuevaLista(hist, prod);
    else if (o === "cant" && i) {
      const paso = i.unidad === "kg" ? 0.5 : 1;
      i.cant = Math.max(paso, rnd(i.cant + paso * ((op.d === undefined ? 1 : op.d) > 0 ? 1 : -1), 2)); i.out = false;
    } else if (o === "fija_cant" && i) { i.cant = Math.max(1, parseFloat(op.cant === undefined ? 1 : op.cant)); i.out = false; }
    else if (o === "casa" && i) i.casa = !i.casa;
    else if (o === "quitar" && i) i.out = !i.out;
    else if (o === "hecho" && i) i.hecho = !!op.v;
    else if (o === "cogido" && i) i.cogido = !!op.v;   // tachado en la tienda física
    else if (o === "añadir") anadir(l, it, prod, op.nombre || "", op.cant);
    else if (o === "cambiar" && i) {
      const s = porNombre(prod, op.por || ""), nombre = s ? s.nombre : (op.por || "").trim();
      if (op.uno && i.cant > 1) {
        i.cant -= 1;
        const otro = it.get(s ? s.id : slug(nombre));
        if (otro && !otro.out) { otro.cant += 1; otro.casa = false; otro.t = ya(); } else anadir(l, it, prod, nombre, 1);
      } else {
        const cant = (s && (s.unidad || "ud") === i.unidad) ? i.cant : null;
        i.out = true; anadir(l, it, prod, nombre, cant);
      }
    } else if (o === "fijos_ok") {
      const fm = {}; for (const x of l.items) if (x.tipo === "fijo") fm[x.nombre] = x.cant;
      guardaAjustes({fijos_mercadona: fm, fijos_t: ya()});
    } else if (o === "hechos_fuera") { for (const x of l.items) if (x.hecho) { x.hecho = false; x.t = ya(); } }
    else if (o === "cogidos_fuera") { for (const x of l.items) if (x.cogido) { x.cogido = false; x.t = ya(); } }
    guardar("lista", l);
  }

  // ================================================================ precios y «se acaba» (con vuestro propio historial)
  const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  function cambioPrecio(s) {   // precio último frente al más antiguo del último año (al menos 4 semanas antes)
    if (!s.precios || s.precios.length < 2) return null;
    const [fN, pN] = s.precios[0];
    let ref = null;
    for (const [f, p] of s.precios) if (dias(f, fN) >= 28 && dias(f, fN) <= 365) ref = [f, p];
    if (!ref) return null;
    const pct = (pN - ref[1]) / ref[1] * 100;
    if (Math.abs(pct) < 5 || Math.abs(pN - ref[1]) < 0.05) return null;
    return {antes: ref[1], ahora: pN, desde: ref[0], pct: Math.round(pct)};
  }
  function precios(prod) {
    const sube = [], baja = [];
    for (const s of prod.values()) {
      if (s.tipo === "gato") continue;
      const c = cambioPrecio(s);
      if (c) (c.pct > 0 ? sube : baja).push(Object.assign({nombre: s.nombre, id: s.id}, c));
    }
    sube.sort((a, b) => b.pct - a.pct || cmp(a.nombre, b.nombre)); baja.sort((a, b) => a.pct - b.pct || cmp(a.nombre, b.nombre));
    return {sube, baja};
  }
  function seAcaba(l, prod, hoy) {   // lo compráis cada cierto tiempo, ya toca y no está en la lista
    const enLista = new Set(l.items.map(x => norm(x.nombre)));   // también lo marcado «Ya lo tengo» o quitado: ya está decidido
    const r = [];
    for (const s of prod.values()) {
      if (s.tipo === "gato" || s.tipo === "fuera" || s.fechas.length < 3 || enLista.has(norm(s.nombre))) continue;
      const f = s.fechas.slice(0, 6), huecos = [];
      for (let k = 0; k + 1 < f.length; k++) huecos.push(dias(f[k + 1], f[k]));
      const cada = huecos.reduce((a, x) => a + x, 0) / huecos.length, hace = Math.max(0, dias(s.fecha_ult, hoy));
      if (cada >= 14 && hace >= 0.9 * cada && hace <= 2 * cada) r.push({nombre: s.nombre, id: s.id, cada: Math.round(cada), hace, precio: s.precio, k: hace / cada});
    }
    return r.sort((a, b) => b.k - a.k || cmp(a.nombre, b.nombre)).slice(0, 6);
  }

  // ================================================================ juntar datos de dos aparatos (sincronización)
  // Solo viajan historial, lista y fijos de Mercadona. Nombres y modos de salud nunca salen del aparato.
  function unirHist(a, b) {
    const m = new Map();
    for (const p of (a && a.pedidos) || []) m.set(p.id, p);
    for (const p of (b && b.pedidos) || []) { const x = m.get(p.id); if (!x || (p.t || 0) > (x.t || 0)) m.set(p.id, p); }
    return {version: 1, pedidos: [...m.values()].sort(porFecha)};
  }
  function unirLista(a, b) {
    if (!a || !Array.isArray(a.items)) return b || null;
    if (!b || !Array.isArray(b.items)) return a;
    if (a.creada !== b.creada) {
      if (a.auto && !b.auto) return b;
      if (b.auto && !a.auto) return a;
      return a.creada > b.creada ? a : b;   // «Lista nueva» manda sobre la anterior
    }
    const items = a.items.slice(), pos = new Map(items.map((x, k) => [x.id, k]));
    for (const x of b.items) {
      if (!pos.has(x.id)) { pos.set(x.id, items.length); items.push(x); }
      else if ((x.t || 0) > (items[pos.get(x.id)].t || 0)) items[pos.get(x.id)] = x;
    }
    const r = Object.assign({}, a, {items});
    if (!(a.auto && b.auto)) delete r.auto;
    return r;
  }
  function datosSync() {
    const a = leer("ajustes", {});
    return {hist: historial(), lista: leer("lista", null), fijos: {v: a.fijos_mercadona === undefined ? null : a.fijos_mercadona, t: a.fijos_t || 0}};
  }
  function unir(L, R) {
    const fL = L.fijos || {v: null, t: 0}, fR = (R && R.fijos) || {v: null, t: 0};
    return {hist: unirHist(L.hist, R && R.hist), lista: unirLista(L.lista, R && R.lista), fijos: (fR.t || 0) > (fL.t || 0) ? fR : fL};
  }
  function aplicaSync(d) {
    guardar("hist", validaHist(d.hist || {pedidos: []}));
    if (d.lista && Array.isArray(d.lista.items)) guardar("lista", d.lista);
    if (d.fijos && d.fijos.t) guardaAjustes({fijos_mercadona: d.fijos.v, fijos_t: d.fijos.t});
  }

  // ================================================================ estado para la pantalla
  const kcFila = nombre => { const k = KCAL[nombre]; return k ? `${k.rac[0]} · ${k.rac[1]}` : null; };
  const fotos = () => leer("fotos", {});
  function estado(hoy) {
    hoy = hoy || hoyIso();
    const hist = historial();
    if (!hist.pedidos.length) return {vacio: true, hoy, temporada: temporada(hoy), secciones: SECCIONES, pedidos: []};
    const prod = estadisticas(hist, hoy), l = lista(hist, prod), aj = ajustes(), F = fotos();
    const pedidos = hist.pedidos.slice().sort(porFecha);
    const items = l.items.map(x => {
      const s = prod.get(x.nombre) || null, av = s ? s.avisos : avisos(x.nombre);
      return Object.assign({}, x, {precio: s ? s.precio : null, seccion: s ? s.seccion : seccion(x.nombre),
        avisos: av.map(k => [k, AV(k)[0], AV(k)[1]]), kc: kcFila(x.nombre), foto: F[x.id] || null, buscar: urlBuscar(x.nombre),
        n: s ? s.n : 0, de: s ? s.de : 0, unidad_txt: unidadTxt(x.cant, x.unidad)});
    });
    const activos = items.filter(i => !i.out && !i.casa);
    return {
      hoy, temporada: temporada(hoy), secciones: SECCIONES,
      lista: {creada: l.creada, basada_en: l.basada_en, items, desfasada: l.basada_en !== pedidos[0].id},
      total: rnd(activos.reduce((a, i) => a + (i.precio || 0) * i.cant, 0), 2),
      sin_precio: activos.filter(i => i.precio == null).length,
      panel: panel(l, prod, aj, hoy),
      pedidos: pedidos.map(p => ({id: p.id, fecha: p.fecha, fecha_txt: fechaTxt(p.fecha), total: p.total, estado: p.estado || "", lineas: p.lineas.length})),
      catalogo: [...prod.values()].filter(s => s.tipo !== "gato").map(s => [s.nombre, s.precio, s.n_total]).sort((a, b) => b[2] - a[2] || cmp(a[0], b[0])),
      mercadona: pasoMercadona(l, prod, aj),
    };
  }
  function corta(nombres, n = 4) {
    const c = nombres.map(x => x.split(" Hacendado")[0]);
    return c.slice(0, n).join(", ") + (c.length > n ? ` y ${c.length - n} más` : "");
  }
  function panel(l, prod, aj, hoy) {
    const activos = l.items.filter(x => !x.out);
    const enLista = new Set(activos.map(x => norm(x.nombre)));
    const perfil = aj.perfil, emb = [], fib = [], pic = [];
    if (perfil.embarazo) {
      const cocinar = [], soloB = [];
      for (const x of activos) {
        const av = avisos(x.nombre);
        if (av.includes("evitar")) {
          const sus = sustituto(x.nombre);
          emb.push({t: x.nombre, s: AV("evitar")[2].replace("AESAN: evitarlo", "Evitar"), accion: "cambiar", id: x.id,
            por: sus ? sus[0] : null, boton: sus ? "Cambiar" : "Quitar"});
        } else if (av.includes("alcohol") || av.includes("cafeina")) soloB.push(x.nombre);
        else if (["curado", "serrano", "fiambre", "queso_frio", "queso_fresco", "marisco_cocido", "fruta_cong"].some(k => av.includes(k))) cocinar.push(x.nombre);
      }
      if (cocinar.length) emb.push({t: `${cocinar.length} productos con cuidado`, s: "Solo cocinados, calentados o mirando la etiqueta: " + corta(cocinar), accion: "info"});
      if (soloB.length) emb.push({t: "Alcohol y cafeína", s: t("Solo {B}: ") + corta(soloB), accion: "info"});
    }
    if (perfil.estrenimiento) {
      for (const [nombre, cant, motivo] of SUGERIR_FIBRA) {
        const s = porNombre(prod, nombre);
        if (s && !enLista.has(norm(s.nombre))) fib.push({t: `${s.nombre} · ${cant}`, s: motivo, accion: "añadir", nombre: s.nombre, cant, boton: "Añadir"});
      }
      for (const x of activos) {
        const sus = sustituto(x.nombre);
        if (sus && avisos(sus[0]).includes("fibra") && !enLista.has(norm(sus[0])))
          fib.push({t: sus[0], s: `En vez de «${x.nombre}»: ${sus[1].toLowerCase()}`, accion: "cambiar", id: x.id, por: sus[0], boton: "Cambiar"});
      }
      const sugeridos = SUGERIR_FIBRA.map(f => f[0]);
      const habituales = [...prod.values()].filter(q => q.avisos.includes("fibra") && q.n >= 4 && q.tipo !== "gato"
        && !enLista.has(norm(q.nombre)) && !sugeridos.includes(q.nombre)).sort((a, b) => b.n - a.n);
      for (const q of habituales.slice(0, 3))
        fib.push({t: q.nombre.replace(/ Hacendado/g, ""), s: `Fibra · lo comprasteis ${q.n} de ${q.de} veces`, accion: "añadir", nombre: q.nombre, boton: "Añadir"});
      const agua = activos.find(x => avisos(x.nombre).includes("agua"));
      if (agua && agua.cant < AGUA_MIN)
        fib.push({t: `Agua · ${AGUA_MIN} packs`, s: `Ahora ${Math.trunc(agua.cant)}: beber más ayuda`, accion: "fija_cant", id: agua.id, cant: AGUA_MIN, boton: "Subir"});
    }
    if (perfil.peso) {
      for (const x of activos) {
        const av = avisos(x.nombre), sus = sustituto(x.nombre);
        if (av.includes("calorico") && !av.includes("alcohol") && sus && !avisos(sus[0]).includes("fibra")) {
          pic.push({t: x.cant > 1 ? `${x.nombre} x${Math.trunc(x.cant)}` : x.nombre, s: `Calórico: probar ${sus[0].split(" Hacendado")[0].toLowerCase()}`,
            accion: "cambiar", id: x.id, por: sus[0], uno: true, boton: x.cant > 1 ? "Cambiar 1" : "Cambiar"});
        }
      }
      const faltan = SUGERIR_PICOTEO.filter(n => porNombre(prod, n) && !enLista.has(norm(n)));
      for (const n of faltan.slice(0, 3)) pic.push({t: n.replace(/ Hacendado/g, ""), s: "Sacia con pocas calorías", accion: "añadir", nombre: n, boton: "Añadir"});
    }
    const nuevos = [...prod.values()].filter(s => s.nuevo_ultimo && s.tipo !== "gato" && !enLista.has(norm(s.nombre)))
      .map(s => ({t: s.nombre, nombre: s.nombre, precio: s.precio})).sort((a, b) => cmp(a.t, b.t));
    return {embarazo: emb, fibra: fib, picoteo: pic, platos: platos(activos, prod, hoy), nuevos, precios: precios(prod), seacaba: seAcaba(l, prod, hoy)};
  }
  function mejorCandidato(clave, prod) {
    const cand = [...prod.values()].filter(s => encaja(clave, norm(s.nombre)) && s.tipo !== "gato").sort((a, b) => b.n_total - a.n_total);
    return cand.length ? cand[0].nombre : null;
  }
  function platos(activos, prod, hoy, maximo = 6) {
    const tmp = temporada(hoy), nombres = activos.map(x => norm(x.nombre)), res = [];
    for (const p of PLATOS) {
      if (p.t && p.t !== tmp) continue;
      const hay = p.ing.filter(k => nombres.some(n => encaja(k, n)));
      const faltan = p.ing.filter(k => !hay.includes(k));
      if (hay.length / p.ing.length < 0.6) continue;
      const sug = faltan.map(k => mejorCandidato(k, prod)).filter(Boolean);
      res.push({n: p.n, nota: p.nota, faltan: sug, puntos: hay.length / p.ing.length});
    }
    res.sort((a, b) => b.puntos - a.puntos || cmp(a.n, b.n));
    return res.slice(0, maximo);
  }
  function unidadTxtC(x) { const c = x.cant; return `${c === Math.trunc(c) ? c : String(c).replace(".", ",")} ${unidadTxt(c, x.unidad)}`; }
  function pasoMercadona(l, prod, aj) {
    const fm = aj.fijos_mercadona, fijos = l.items.filter(x => x.tipo === "fijo");
    const res = {creada: fm != null, fijos: [], "añadir_a_fijos": [], quitar_de_fijos: [], extras: [], quitar_del_carro: []};
    res.fijos = fijos.map(x => ({nombre: x.nombre, cant: unidadTxtC(x), buscar: urlBuscar(x.nombre)}));
    const base = fm || Object.fromEntries(fijos.map(x => [x.nombre, x.cant]));
    if (fm != null) {
      const actuales = [...new Set(fijos.map(x => x.nombre))];
      res["añadir_a_fijos"] = actuales.filter(n => !(n in fm));
      res.quitar_de_fijos = Object.keys(fm).filter(n => !actuales.includes(n));
    }
    for (const x of l.items) {
      const enFijos = Object.prototype.hasOwnProperty.call(base, x.nombre);
      if (enFijos && (x.out || x.casa)) res.quitar_del_carro.push({id: x.id, nombre: x.nombre, hecho: x.hecho, por: x.casa ? "ya lo tenéis" : "quitado de la lista"});
      else if (enFijos && x.cant !== base[x.nombre]) res.extras.push({id: x.id, nombre: x.nombre, cant: unidadTxtC(x), hecho: x.hecho, buscar: urlBuscar(x.nombre), nota: `en el carro: dejar ${unidadTxtC(x)}`});
      else if (!enFijos && !x.out && !x.casa) res.extras.push({id: x.id, nombre: x.nombre, cant: unidadTxtC(x), hecho: x.hecho, buscar: urlBuscar(x.nombre), nota: ""});
    }
    return res;
  }

  // ================================================================ ficha de producto
  const BUENOS = ["fibra", "saciante", "agua"];
  function ficha(iid, hoy) {
    const hist = historial(), prod = estadisticas(hist, hoy), l = lista(hist, prod);
    const s = [...prod.values()].find(p => p.id === iid) || null, x = l.items.find(i => i.id === iid) || null;
    const nombre = s ? s.nombre : (x ? x.nombre : null);
    if (!nombre) return null;
    const av = s ? s.avisos : avisos(nombre), sec = s ? s.seccion : seccion(nombre), k = KCAL[nombre];
    let ben = (FICHAS[nombre] || []).map(t);
    if (!ben.length) { ben = av.map(a => AV(a)[2]); ben.push(BENEFICIO_SECCION[sec] || ""); }
    const enLista = new Set(l.items.filter(i => !i.out).map(i => norm(i.nombre)));
    const recetas = [], nn = norm(nombre);
    for (const p of PLATOS) {
      if (!p.ing.some(i => encaja(i, nn))) continue;
      const faltan = [];
      for (const i of p.ing) {
        if (encaja(i, nn) || [...enLista].some(n => encaja(i, n))) continue;
        const c = mejorCandidato(i, prod); if (c) faltan.push(c);
      }
      recetas.push({n: p.n, nota: p.nota, faltan});
    }
    const fam = familia(nombre), variantes = [];
    if (fam) {
      const buenos = q => BUENOS.filter(b => av.includes(b) && q.avisos.includes(b)).length;
      const otros = [...prod.values()].filter(q => q.nombre !== nombre && familia(q.nombre) === fam && q.tipo !== "gato")
        .sort((a, b) => buenos(b) - buenos(a) || b.n_total - a.n_total || cmp(a.nombre, b.nombre));
      for (const q of otros.slice(0, 4)) {
        const kq = KCAL[q.nombre];
        variantes.push({nombre: q.nombre, precio: q.precio, unidad: q.unidad || "ud", kcal: kq ? `${kq.kcal100} kcal/100 g` : "en la etiqueta",
          nota: q.avisos.map(a => AV(a)[0]).join("; ") || "—", veces: q.n_total});
      }
    }
    const sus = sustituto(nombre), sem = semaforo(nombre, av);
    return {
      id: iid, nombre, seccion: (SECCIONES[sec] || ["", ""])[0], foto: fotos()[iid] || null,
      precio: s ? s.precio : null, unidad: (s ? s.unidad : null) || "ud",
      tipo: x ? x.tipo : (s ? s.tipo : "nuevo"),
      ultima: s && s.cant ? `${unidadTxtC({cant: s.cant, unidad: s.unidad || "ud"})} el ${fechaTxt(s.fecha_ult)}` : (s ? fechaTxt(s.fecha_ult) : "nunca"),
      veces: s ? `${s.n} de los últimos ${s.de} pedidos` : "nunca pedido",
      semaforo: sem, racion: k ? k.rac : null, kcal100: k ? k.kcal100 : null, extra: k ? k.extra : [], nota_kcal: k && k.nota ? k.nota : null,
      beneficios: ben.filter(Boolean), recetas: recetas.slice(0, 4), variantes,
      sustituto: sus ? {nombre: sus[0], motivo: sus[1]} : null,
      fuente: k ? FUENTE_KCAL : "Calorías: en la etiqueta del producto (no se inventan cifras).",
      buscar: urlBuscar(nombre),
      precio_hist: s ? s.precios.slice(0, 6).map(([f, pr]) => ({fecha: f, precio: pr})) : [], cambio_precio: s ? cambioPrecio(s) : null,
    };
  }

  // ================================================================ lector de pedidos pegados
  const RE_CANT = /^(\d+(?:,\d+)?)\s*(uds?\.?|packs?|kg|g)$/i;
  const RE_PRECIO = /^(\d{1,4},\d{2})\s*€$/;
  const RE_PRECIO_UNIDAD = /€\s*\/\s*(kg|ud|l|g|100)/i;   // «0,29 €/ud.», «2,40 €/kg»: no es el importe
  const RE_UNA_LINEA = /^(.+?)\s*[|·\-]?\s+(\d+(?:,\d+)?)\s*(uds?\.?|packs?|kg|g)\s*[|·\-]?\s+(\d{1,4},\d{2})\s*€$/i;
  const esDato = f => RE_CANT.test(f) || RE_PRECIO.test(f) || RE_PRECIO_UNIDAD.test(f);
  function leerLineas(texto) {
    const tx = String(texto || "").replace(/ /g, " ").replace(/\r/g, "");
    const filas = tx.split(/[\n\t|]+/).map(f => f.trim()).filter(Boolean);
    const lineas = [], usadas = new Set();
    filas.forEach((f, i) => {
      if (usadas.has(i) || !RE_CANT.test(f)) return;
      let j = i - 1;
      while (j >= 0 && i - j <= 3 && RE_PRECIO_UNIDAD.test(filas[j])) j -= 1;
      if (j < 0 || usadas.has(j) || esDato(filas[j])) return;
      let k = i + 1;
      while (k < filas.length && k - i <= 3 && RE_PRECIO_UNIDAD.test(filas[k])) k += 1;
      if (k >= filas.length || !RE_PRECIO.test(filas[k])) return;
      const [c, u] = leerCant(f);
      lineas.push({nombre: filas[j], cant: c, unidad: u, importe: num(RE_PRECIO.exec(filas[k])[1])});
      usadas.add(j); usadas.add(i); usadas.add(k);
    });
    if (!lineas.length) {
      for (const f of tx.split("\n").map(x => x.trim())) {
        const m = RE_UNA_LINEA.exec(f.replace(/\t/g, " "));
        if (m) { const [c, u] = leerCant(`${m[2]} ${m[3]}`); lineas.push({nombre: m[1].replace(/^[ |·-]+|[ |·-]+$/g, ""), cant: c, unidad: u, importe: num(m[4])}); }
      }
    }
    return lineas;
  }
  const NO_PAL = "(?<![\\p{L}\\p{N}_])", NO_PAL_D = "(?![\\p{L}\\p{N}_])";
  const RE_ID3 = new RegExp(NO_PAL + "(\\d{8})" + NO_PAL_D, "u");
  const RE_FECHA = new RegExp("(\\d{1,2}) de (" + MESES_LARGOS.join("|") + ")(?: de (\\d{4}))?", "i");
  const RE_FECHA2 = new RegExp(NO_PAL + "(\\d{1,2})/(\\d{1,2})/(\\d{4})" + NO_PAL_D, "u");
  const RE_TOTAL = new RegExp("(?<![Ss]ub)(?<![Ss]ub )" + NO_PAL + "[Tt]otal" + NO_PAL_D + "[^\\d€]{0,40}(\\d{1,4},\\d{2})\\s*€", "u");
  function leerPedido(texto, hoy) {
    hoy = hoy || hoyIso();
    const lineas = leerLineas(texto), tx = String(texto || "").replace(/ /g, " ");
    let m = /orders\/(\d{6,10})/.exec(tx) || /[Pp]edido\D{0,25}(\d{7,10})/.exec(tx) || RE_ID3.exec(tx);
    const pid = m ? m[1] : "";
    let fecha = null;
    m = RE_FECHA.exec(tx);
    if (m) {
      const mes = MESES_LARGOS.indexOf(m[2].toLowerCase()) + 1, dia = parseInt(m[1], 10), anioHoy = parseInt(hoy.slice(0, 4), 10);
      if (m[3]) { const d = fechaValida(parseInt(m[3], 10), mes, dia); if (d) fecha = isoDe(d); }
      else {   // sin año: el más cercano a hoy (8 de enero visto en diciembre = enero que viene)
        const cands = [anioHoy - 1, anioHoy, anioHoy + 1].map(a => fechaValida(a, mes, dia));
        if (cands.every(Boolean)) {
          const h = new Date(anioHoy, parseInt(hoy.slice(5, 7), 10) - 1, parseInt(hoy.slice(8, 10), 10));
          const dias = d => Math.abs(Math.round((d - h) / 86400000));
          fecha = isoDe(cands.reduce((a, b) => (dias(b) < dias(a) ? b : a)));
        }
      }
    }
    if (!fecha) { m = RE_FECHA2.exec(tx); if (m) { const d = fechaValida(+m[3], +m[2], +m[1]); if (d) fecha = isoDe(d); } }
    const suma = rnd(lineas.reduce((a, l) => a + l.importe, 0), 2);
    m = RE_TOTAL.exec(tx);
    const total = m ? num(m[1]) : suma;
    const hist = historial(), prod = estadisticas(hist, hoy);
    const conocidos = lineas.filter(l => porNombre(prod, l.nombre)).length;
    const dup = pid ? hist.pedidos.find(p => p.id === pid) : null;
    return {id: pid, fecha: fecha || hoy, fecha_detectada: !!fecha, total, suma_lineas: suma, lineas, conocidos, nuevos: lineas.length - conocidos,
      duplicado: !!dup, duplicado_txt: dup ? `Ya está el pedido ${pid} del ${fechaTxt(dup.fecha)}: se sustituirá por este.` : ""};
  }
  function guardarPedido(datos) {
    const lineas = datos.lineas || [];
    if (!lineas.length) throw new Error("No hay productos");
    const pid = String(datos.id || "").replace(/\D/g, "");
    if (!pid) throw new Error("Falta el número de pedido");
    const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datos.fecha || "");
    if (!f || !fechaValida(+f[1], +f[2], +f[3])) throw new Error("Fecha no válida");
    const hist = historial(), prod = estadisticas(hist);
    const limpias = lineas.map(l => { const s = porNombre(prod, l.nombre);
      return {nombre: s ? s.nombre : String(l.nombre).trim().slice(0, 200), cant: parseFloat(l.cant), unidad: l.unidad || "ud", importe: parseFloat(l.importe)}; });
    const nuevo = {id: pid, fecha: datos.fecha, total: parseFloat(datos.total || limpias.reduce((a, x) => a + x.importe, 0)),
      estado: "pegado", origen: "pegado " + ahoraIso(), lineas: limpias, t: ya()};
    hist.pedidos = hist.pedidos.filter(p => p.id !== pid).concat([nuevo]);
    hist.pedidos.sort(porFecha);
    guardar("hist", hist);
    return nuevo;
  }

  // ================================================================ importar y exportar (copia de seguridad, pasar a otro móvil)
  function validaHist(h) {
    if (!h || !Array.isArray(h.pedidos)) throw new Error("El archivo no tiene pedidos");
    for (const p of h.pedidos) {
      if (!p || typeof p.id !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.fecha || "") || !Array.isArray(p.lineas)) throw new Error("Pedido con formato raro");
      for (const l of p.lineas) if (!l || typeof l.nombre !== "string") throw new Error("Línea de pedido con formato raro");
    }
    return {version: 1, pedidos: h.pedidos.slice().sort(porFecha)};
  }
  function importar(datos) {   // historial.json del ordenador o copia completa de esta app
    if (datos && datos.tipo === "mi-compra") {
      guardar("hist", validaHist(datos.hist));
      if (datos.lista && Array.isArray(datos.lista.items)) guardar("lista", datos.lista); else guardar("lista", null);
      if (datos.ajustes && typeof datos.ajustes === "object") guardar("ajustes", datos.ajustes);
      if (datos.fotos && typeof datos.fotos === "object") {
        const ok = {}; for (const [k, v] of Object.entries(datos.fotos)) if (typeof v === "string" && v.startsWith("data:image/jpeg;base64,")) ok[k] = v;
        guardar("fotos", ok);
      }
      return "copia";
    }
    guardar("hist", validaHist(datos));
    guardar("lista", null);
    return "historial";
  }
  const exportar = () => ({tipo: "mi-compra", version: 1, fecha: ahoraIso(), hist: historial(), lista: leer("lista", null), ajustes: leer("ajustes", {}), fotos: fotos()});
  function guardaFoto(id, dataUrl) {
    if (!/^data:image\/jpeg;base64,/.test(dataUrl) || dataUrl.length > 200000) throw new Error("Foto no válida");
    const F = fotos(); F[id] = dataUrl; guardar("fotos", F);
  }

  Object.assign(M, {norm, slug, tiene, encaja, seccion, avisos, semaforo, sustituto, familia, AVISOS: AV, SECCIONES,
    leerCant, unidadTxt, fechaTxt, temporada, urlBuscar, estadisticas, porNombre, nuevaLista, lista, aplicar, estado,
    panel, platos, pasoMercadona, ficha, leerLineas, leerPedido, guardarPedido, importar, exportar, guardaFoto,
    ajustes, guardaAjustes, historial, texto: t, nomA, nomB, precios, seAcaba, cambioPrecio, unirHist, unirLista, unir, datosSync, aplicaSync});
  if (typeof module !== "undefined" && module.exports) module.exports = M; else raiz.Motor = M;
})(typeof self !== "undefined" ? self : this);
