const FANDOM_API = 'https://bindingofisaacrebirth.fandom.com/api.php';
const JSDELIVR_COLLECTIBLES = 'https://cdn.jsdelivr.net/gh/Rchardon/RebirthItemTracker@master/collectibles/collectibles_';
const wikiUrlCache = new Map();

function makeFallbackSvg(label = '?', bg = '#3c281e', accent = '#eab308') {
  const safe = String(label).slice(0, 6).replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" shape-rendering="crispEdges">
    <rect width="48" height="48" fill="${bg}"/>
    <rect x="2" y="2" width="44" height="44" fill="none" stroke="${accent}" stroke-width="3"/>
    <text x="24" y="29" text-anchor="middle" fill="#f7ebd2" font-family="monospace" font-weight="bold" font-size="13">${safe}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

const REPENTANCE_LOGO_SVG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 210">
    <defs>
      <linearGradient id="parchGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f7ebd2"/>
        <stop offset="100%" stop-color="#d4b987"/>
      </linearGradient>
      <linearGradient id="bloodGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#ef4444"/>
        <stop offset="100%" stop-color="#881313"/>
      </linearGradient>
    </defs>
    <rect x="8" y="10" width="624" height="190" fill="#1b110c" stroke="#000" stroke-width="6"/>
    <rect x="16" y="18" width="608" height="174" fill="none" stroke="#8b6b43" stroke-width="3" stroke-dasharray="10 6"/>
    <text x="320" y="54" text-anchor="middle" fill="#d9c39e" font-family="Georgia, serif" font-weight="bold" font-size="22" letter-spacing="6">THE BINDING OF</text>
    <text x="320" y="122" text-anchor="middle" fill="url(#parchGrad)" stroke="#000" stroke-width="4" paint-order="stroke" font-family="Impact, Georgia, serif" font-weight="900" font-size="72" letter-spacing="8">ISAAC</text>
    <rect x="125" y="138" width="390" height="42" fill="#2b0c0e" stroke="#000" stroke-width="4"/>
    <text x="320" y="167" text-anchor="middle" fill="url(#bloodGrad)" font-family="Georgia, serif" font-weight="bold" font-size="27" letter-spacing="7">REPENTANCE</text>
  </svg>`
);

const PEDESTAL_SVG = 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32" shape-rendering="crispEdges">
    <rect x="6" y="4" width="52" height="8" fill="#8b8378" stroke="#181310" stroke-width="2"/>
    <rect x="12" y="12" width="40" height="14" fill="#6b635a" stroke="#181310" stroke-width="2"/>
    <rect x="4" y="24" width="56" height="6" fill="#4f4842" stroke="#181310" stroke-width="2"/>
    <rect x="10" y="6" width="16" height="3" fill="#b4aba0"/>
  </svg>`
);

function getCollectibleCdnUrl(itemId) {
  if (!itemId) return null;
  const padded = String(itemId).padStart(3, '0');
  return `${JSDELIVR_COLLECTIBLES}${padded}.png`;
}

async function fetchWikiBatch(filenames) {
  const pending = [...new Set(filenames)].filter(f => f && !wikiUrlCache.has(f));
  if (!pending.length) return;

  const chunkSize = 40;
  for (let i = 0; i < pending.length; i += chunkSize) {
    const chunk = pending.slice(i, i + chunkSize);
    chunk.forEach(f => wikiUrlCache.set(f, null));
    const titlesParam = chunk.map(f => `File:${f}`).join('|');
    const url = `${FANDOM_API}?action=query&titles=${encodeURIComponent(titlesParam)}&prop=imageinfo&iiprop=url&format=json&origin=*`;

    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      const pages = data?.query?.pages || {};
      const normalizedMap = new Map();

      (data?.query?.normalized || []).forEach(n => {
        normalizedMap.set(n.to, n.from);
      });

      Object.values(pages).forEach(page => {
        const imgUrl = page?.imageinfo?.[0]?.url;
        if (!imgUrl || !page.title) return;
        const cleanTitle = page.title.replace(/^File:/i, '');
        const underscoreTitle = cleanTitle.replace(/ /g, '_');
        wikiUrlCache.set(cleanTitle, imgUrl);
        wikiUrlCache.set(underscoreTitle, imgUrl);

        const orig = normalizedMap.get(page.title);
        if (orig) {
          const origClean = orig.replace(/^File:/i, '');
          wikiUrlCache.set(origClean, imgUrl);
          wikiUrlCache.set(origClean.replace(/ /g, '_'), imgUrl);
        }
      });
    } catch (err) {
    }
  }
}

function getFallbackForElement(imgEl, filesStr) {
  if (imgEl.id === 'repentanceLogo') return REPENTANCE_LOGO_SVG;
  if (filesStr && filesStr.includes('Pedestal')) return PEDESTAL_SVG;
  return makeFallbackSvg(imgEl.alt || 'ISAAC');
}

async function resolveWikiElements(root = document) {
  const imgNodes = [...root.querySelectorAll('img[data-wiki]')];
  const bgNodes = [...root.querySelectorAll('[data-room-bg]')];
  const allFiles = [];

  imgNodes.forEach(img => {
    (img.dataset.wiki || '').split('|').forEach(f => {
      const t = f.trim();
      if (t) allFiles.push(t);
    });
  });

  bgNodes.forEach(el => {
    (el.dataset.roomBg || '').split('|').forEach(f => {
      const t = f.trim();
      if (t) allFiles.push(t);
    });
  });

  imgNodes.forEach(img => {
    const itemId = img.dataset.itemId;
    if (itemId && !img.dataset.loaded) {
      const cdnUrl = getCollectibleCdnUrl(itemId);
      img.referrerPolicy = 'no-referrer';
      img.onerror = function () {
        this.onerror = null;
        this.src = getFallbackForElement(this, this.dataset.wiki);
      };
      img.src = cdnUrl;
    } else if (!img.src) {
      img.src = getFallbackForElement(img, img.dataset.wiki);
    }
  });

  await fetchWikiBatch(allFiles);

  imgNodes.forEach(img => {
    const files = (img.dataset.wiki || '').split('|').map(s => s.trim()).filter(Boolean);
    const candidates = [];

    if (img.dataset.itemId) {
      const cdnUrl = getCollectibleCdnUrl(img.dataset.itemId);
      if (cdnUrl) candidates.push(cdnUrl);
    }

    for (const f of files) {
      const resolved = wikiUrlCache.get(f) || wikiUrlCache.get(f.replace(/ /g, '_'));
      if (resolved && !candidates.includes(resolved)) {
        candidates.push(resolved);
      }
    }

    if (!candidates.length) {
      img.src = getFallbackForElement(img, img.dataset.wiki);
      return;
    }

    let idx = 0;
    img.referrerPolicy = 'no-referrer';
    img.onerror = function () {
      idx++;
      if (idx < candidates.length) {
        this.src = candidates[idx];
      } else {
        this.onerror = null;
        this.src = getFallbackForElement(this, this.dataset.wiki);
      }
    };
    img.dataset.loaded = '1';
    img.src = candidates[0];
  });

  bgNodes.forEach(layer => {
    const files = (layer.dataset.roomBg || '').split('|').map(s => s.trim()).filter(Boolean);
    for (const f of files) {
      const resolved = wikiUrlCache.get(f) || wikiUrlCache.get(f.replace(/ /g, '_'));
      if (resolved) {
        const probe = new Image();
        probe.referrerPolicy = 'no-referrer';
        probe.onload = () => {
          layer.style.backgroundImage = `url("${resolved}")`;
          layer.classList.add('loaded');
        };
        probe.src = resolved;
        break;
      }
    }
  });
}

const ITEMS = [
  {
    id: 1,
    name: "The Sad Onion",
    esName: "La Cebolla Triste",
    quote: "Tears up",
    sprite: "Collectible_The_Sad_Onion_icon.png",
    type: "Pasivo",
    quality: 3,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+0.7 Lágrimas", kind: "up" }],
    desc: "Uno de los objetos más confiables del juego base. Aumenta de manera notable tu cadencia de disparo sin ningún efecto negativo.",
    synergies: "Excelente con cualquier efecto de probabilidad (como Tough Love o Apple!) porque al disparar más rápido activas efectos con mayor frecuencia.",
    tip: "Aumentar la cadencia al inicio de una partida suele ser tan valioso como subir el daño puro."
  },
  {
    id: 3,
    name: "Spoon Bender",
    esName: "Doblador de Cucharas",
    quote: "Telepathy for dummies",
    sprite: "Collectible_Spoon_Bender_icon.png",
    type: "Pasivo",
    quality: 3,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Lágrimas teledirigidas", kind: "special" }],
    desc: "Tus lágrimas se vuelven moradas y persiguen automáticamente a los enemigos cercanos.",
    synergies: "Brutal con Brimstone (el láser se curva hacia los enemigos), Tech X y Dr. Fetus.",
    tip: "Te permite concentrarte casi al 100% en esquivar mientras disparas en la dirección general del jefe."
  },
  {
    id: 4,
    name: "Cricket's Head",
    esName: "Cabeza de Cricket",
    quote: "DMG up",
    sprite: "Collectible_Cricket's_Head_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro", "Cofre Dorado"],
    stats: [{ text: "+0.5 Daño", kind: "up" }, { text: "x1.5 Multiplicador de Daño", kind: "up" }],
    desc: "Otorga daño plano y un enorme multiplicador de x1.5 a todo tu daño actual y futuro.",
    synergies: "Su multiplicador x1.5 no se acumula con el de Magic Mushroom, pero escala de maravilla con objetos de daño plano.",
    tip: "Si aparece en el Piso 1, prácticamente garantiza que tendrás daño suficiente hasta las Profundidades."
  },
  {
    id: 12,
    name: "Magic Mushroom",
    esName: "Hongo Mágico",
    quote: "All stats up!",
    sprite: "Collectible_Magic_Mushroom_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro", "Jefe"],
    stats: [
      { text: "+1 Contenedor Rojo", kind: "up" },
      { text: "x1.5 Multiplicador de Daño", kind: "up" },
      { text: "+0.3 Velocidad", kind: "up" },
      { text: "Cura toda la vida roja", kind: "special" }
    ],
    desc: "El 'All Stats Up' legendario. Te cura por completo, aumenta tamaño, velocidad, rango y aplica un multiplicador de daño de x1.5.",
    synergies: "Increíble con cualquier build; además cuenta para la transformación Fun Guy.",
    tip: "Puedes conseguirlo destruyendo hongos en Las Cuevas con bombas, así que revisa salas llenas de hongos."
  },
  {
    id: 34,
    name: "The Book of Belial",
    esName: "Libro de Belial",
    quote: "Temporary DMG up",
    sprite: "Collectible_The_Book_of_Belial_icon.png",
    type: "Activo",
    charge: "3 cargas",
    quality: 2,
    pools: ["Pacto del Diablo", "Biblioteca"],
    stats: [{ text: "+2.0 Daño (sala actual)", kind: "up" }, { text: "+12.5% Prob. Pacto Diablo", kind: "special" }],
    desc: "Objeto inicial de Judas. Al usarlo añade +2 de daño durante la sala actual y pasivamente incrementa tu probabilidad de Pacto del Diablo/Ángel.",
    synergies: "Con Blood of the Martyr otorga un multiplicador adicional de x1.5 al daño mientras esté activo.",
    tip: "Guarda sus cargas para la Sala del Jefe o salas con enemigos muy resistentes."
  },
  {
    id: 45,
    name: "Yum Heart",
    esName: "Corazón Delicioso",
    quote: "Reusable regeneration",
    sprite: "Collectible_Yum_Heart_icon.png",
    type: "Activo",
    charge: "4 cargas",
    quality: 1,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Cura 1 Corazón Rojo", kind: "up" }],
    desc: "Objeto inicial de Magdalene. Restaura un corazón rojo completo cada 4 salas.",
    synergies: "Excelente con Salas de Sacrificio (puedes pisar los pinchos y curarte para sacar objetos de Ángel en el Piso 1) y con Habit o Car Battery.",
    tip: "Úsalo para explotar Máquinas de Donación de Sangre y Mendigos Demoníacos."
  },
  {
    id: 46,
    name: "Lucky Foot",
    esName: "Pata de la Suerte",
    quote: "Luck up",
    sprite: "Collectible_Lucky_Foot_icon.png",
    type: "Pasivo",
    quality: 2,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+1 Suerte", kind: "up" }, { text: "Todas las píldoras son buenas o neutrales", kind: "special" }],
    desc: "Objeto inicial de Cain. En Repentance convierte todas las píldoras malas en sus equivalentes positivas y aumenta tus probabilidades en máquinas tragamonedas y cofres.",
    synergies: "Combina de maravilla con PHD y objetos que escalan con suerte como Tough Love o Ghost Pepper.",
    tip: "Con Lucky Foot tómate sin miedo cualquier píldora desconocida que encuentres."
  },
  {
    id: 52,
    name: "Dr. Fetus",
    esName: "Dr. Feto",
    quote: "???",
    sprite: "Collectible_Dr._Fetus_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Disparas bombas infinitas", kind: "special" }, { text: "Cadencia reducida", kind: "down" }],
    desc: "Reemplaza tus lágrimas por bombas que explotan causando 10 veces tu daño de lágrima. Te da acceso gratuito a todas las rocas tintadas y salas secretas.",
    synergies: "Con Pyromaniac o Host Hat te vuelves inmune a tus propias explosiones (y Pyromaniac además te cura).",
    tip: "Mantén distancia con enemigos rápidos que corran hacia ti para no empujarte tus propias bombas."
  },
  {
    id: 81,
    name: "Dead Cat",
    esName: "Gato Muerto (9 Vidas)",
    quote: "9 lives",
    sprite: "Collectible_Dead_Cat_icon.png",
    type: "Pasivo",
    quality: 3,
    pools: ["Pacto del Diablo", "Sala de Maldición", "Cofre Rojo"],
    stats: [{ text: "Fija corazones rojos a 1", kind: "down" }, { text: "+9 Vidas extras", kind: "up" }],
    desc: "Reduce tus contenedores de corazón rojo a 1, pero te concede 9 vidas adicionales y cuenta como 1/3 para la transformación Guppy.",
    synergies: "Es el mejor objeto del juego para The Lost (no pierde vida y gana 9 intentos) y para personajes basados en corazones de alma.",
    tip: "En Pactos del Diablo puedes comprar objetos caros con tu único corazón rojo y revivir justo afuera."
  },
  {
    id: 105,
    name: "The D6",
    esName: "El Dado D6",
    quote: "Reroll your destiny",
    sprite: "Collectible_The_D6_icon.png",
    type: "Activo",
    charge: "6 cargas",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Cambia los objetos en pedestales", kind: "special" }],
    desc: "Objeto desbloqueable inicial de Isaac. Al activarlo, transforma todos los objetos en pedestales de la sala actual por otros aleatorios del mismo pool.",
    synergies: "En Salas de Ángel puedes volar la estatua, derrotar al ángel y rerrollear la pieza de llave por un objeto de Ángel gratis.",
    tip: "Nunca malgastes el D6 en objetos decentes si aún te falta revisar la Sala Secreta o el Pacto del piso."
  },
  {
    id: 108,
    name: "The Wafer",
    esName: "La Hostia",
    quote: "Damage resistance",
    sprite: "Collectible_The_Wafer_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro", "Sala del Ángel"],
    stats: [{ text: "Todo el daño se reduce a medio corazón", kind: "up" }],
    desc: "A partir del Útero (Womb), casi todo hace 1 corazón entero de daño. The Wafer reduce cualquier fuente de daño a solo medio corazón.",
    synergies: "Permite abusar de las Salas de Sacrificio pagando solo medio corazón por cada pisada en los pinchos.",
    tip: "Duplica efectivamente tu barra de vida en el tramo final contra Hush, Delirium, Mother y The Beast."
  },
  {
    id: 114,
    name: "Mom's Knife",
    esName: "Cuchillo de Mamá",
    quote: "Stab stab stab",
    sprite: "Collectible_Mom's_Knife_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro", "Pacto del Diablo"],
    stats: [{ text: "Cuchillo cargable de daño masivo", kind: "up" }],
    desc: "Sustituye las lágrimas por un cuchillo que daña continuamente por contacto y puede lanzarse como un búmeran letal.",
    synergies: "Con Brimstone dispara una ráfaga de cuchillos; con Loki's Horns o Mom's Eye lanzas cuchillos en varias direcciones.",
    tip: "Aprende a medir la distancia exacta donde el cuchillo se detiene en el aire: ahí es donde inflige el máximo daño por segundo."
  },
  {
    id: 118,
    name: "Brimstone",
    esName: "Azufre (Brimstone)",
    quote: "Blood laser barrage",
    sprite: "Collectible_Brimstone_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Pacto del Diablo"],
    stats: [{ text: "Láser de sangre infinito y perforante", kind: "up" }, { text: "Disparo cargable", kind: "special" }],
    desc: "El objeto más icónico de The Binding of Isaac. Sustituye tus lágrimas por un rayo láser de sangre que atraviesa enemigos y obstáculos a través de toda la sala.",
    synergies: "Spoon Bender (láser teledirigido), Tammy's Head (explosión de 10 láseres), Mutant Spider / 20/20 (múltiples rayos) y Tech X.",
    tip: "Cuesta 2 contenedores de corazón rojo en el Pacto del Diablo y casi siempre vale totalmente la pena pagarlo."
  },
  {
    id: 122,
    name: "Whore of Babylon",
    esName: "Babilonia",
    quote: "Curse up",
    sprite: "Collectible_Whore_of_Babylon_icon.png",
    type: "Pasivo",
    quality: 2,
    pools: ["Pacto del Diablo"],
    stats: [{ text: "+1.5 Daño (con poca vida roja)", kind: "up" }, { text: "+0.3 Velocidad", kind: "up" }],
    desc: "Al tener medio corazón rojo o menos (1 corazón en el caso de Eve), te transforma en estado demoníaco ganando daño y velocidad.",
    synergies: "Perfecto cuando juegas solo con corazones de alma, ya que el efecto se mantiene activo de manera permanente.",
    tip: "Regala tus contenedores rojos en Pactos del Diablo para dejarlo siempre encendido."
  },
  {
    id: 145,
    name: "Guppy's Head",
    esName: "Cabeza de Guppy",
    quote: "Reusable fly hive",
    sprite: "Collectible_Guppy's_Head_icon.png",
    type: "Activo",
    charge: "1 carga",
    quality: 2,
    pools: ["Sala de Maldición", "Cofre Rojo", "Pacto del Diablo"],
    stats: [{ text: "Genera 2-4 moscas azules", kind: "up" }, { text: "1/3 Transformación Guppy", kind: "special" }],
    desc: "Cada sala puedes invocar un enjambre de moscas azules aliadas que hacen el doble de tu daño de lágrima.",
    synergies: "BFFS! duplica el daño de tus moscas; Hive Mind las vuelve gigantes y devastadoras.",
    tip: "Aunque no te quedes con este objeto activo, recógelo al menos una vez para que cuente hacia la transformación Guppy."
  },
  {
    id: 149,
    name: "Ipecac",
    esName: "Ipecacuana",
    quote: "Explosive shots",
    sprite: "Collectible_Ipecac_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+40 Daño explosivo", kind: "up" }, { text: "Envenena enemigos", kind: "up" }, { text: "Cadencia muy baja", kind: "down" }],
    desc: "Tus lágrimas se convierten en proyectiles venenosos arqueados que explotan al impactar, destruyendo rocas y puertas secretas gratis.",
    synergies: "Con Dr. Fetus te hace inmune a tus propias explosiones; con Cricket's Body o Haemolacria llena la sala de caos (¡cuidado!).",
    tip: "Evita recoger My Reflection si llevas Ipecac, a menos que tengas inmunidad a explosiones."
  },
  {
    id: 153,
    name: "Mutant Spider",
    esName: "Araña Mutante",
    quote: "Quad shot",
    sprite: "Collectible_Mutant_Spider_icon.png",
    type: "Pasivo",
    quality: 3,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Disparo cuádruple (x4)", kind: "up" }, { text: "Cadencia reducida (x0.42)", kind: "down" }],
    desc: "Disparas cuatro lágrimas simultáneas en abanico a cambio de una recarga más lenta entre disparos.",
    synergies: "Devastador con Brimstone, C Section, Tech X o The Parasite.",
    tip: "Al principio puede sentirse lento; busca rápidamente cualquier mejora de cadencia (Tears Up)."
  },
  {
    id: 157,
    name: "Bloody Lust",
    esName: "Sed de Sangre",
    quote: "RAGE!",
    sprite: "Collectible_Bloody_Lust_icon.png",
    type: "Pasivo",
    quality: 2,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Hasta +6.5 Daño por piso al recibir golpes", kind: "up" }],
    desc: "Objeto inicial de Samson. Cada vez que recibes daño ganas un bono acumulable de daño que dura todo el piso (hasta 6 veces).",
    synergies: "El daño autoinfligido en Máquinas de Sangre, Mendigos Demoníacos y Salas de Sacrificio también lo activa.",
    tip: "Usa un par de corazones sobrantes antes del jefe para entrar al combate con daño disparado."
  },
  {
    id: 169,
    name: "Polyphemus",
    esName: "Polifemo",
    quote: "Mega tears",
    sprite: "Collectible_Polyphemus_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+4 Daño y Multiplicador x2", kind: "up" }, { text: "Cadencia reducida (x0.42)", kind: "down" }],
    desc: "Disparas una lágrima gigantesca con un daño descomunal. Si mata a un enemigo, el daño sobrante atraviesa hacia el siguiente.",
    synergies: "Con Soy Milk, Eve's Mascara o 20/20 genera combinaciones explosivas.",
    tip: "No falles tus tiros contra enemigos pequeños: tómate medio segundo extra para asegurar el impacto."
  },
  {
    id: 182,
    name: "Sacred Heart",
    esName: "Sagrado Corazón",
    quote: "Homing shots + DMG up",
    sprite: "Collectible_Sacred_Heart_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Ángel"],
    stats: [
      { text: "x2.3 Multiplicador de Daño", kind: "up" },
      { text: "Lágrimas teledirigidas", kind: "up" },
      { text: "+1 Contenedor y cura completa", kind: "up" },
      { text: "-0.4 Lágrimas", kind: "down" }
    ],
    desc: "Considerado por muchos el mejor objeto pasivo de todo el juego. Multiplica tu daño por 2.3, vuelve tus tiros teledirigidos y te restaura toda la vida.",
    synergies: "Mejora absolutamente cualquier build, especialmente lágrimas con división o láseres.",
    tip: "Es la razón principal por la que muchos jugadores prefieren buscar Salas del Ángel en lugar del Diablo."
  },
  {
    id: 210,
    name: "Gnawed Leaf",
    esName: "Hoja Mordida",
    quote: "Unbreakable",
    sprite: "Collectible_Gnawed_Leaf_icon.png",
    type: "Pasivo",
    quality: 1,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Invencibilidad total al quedarte quieto", kind: "special" }],
    desc: "Si dejas de moverte y disparar durante 1 segundo, Isaac se convierte en una estatua de piedra completamente invulnerable a cualquier ataque.",
    synergies: "Victoria automática (aunque lenta) si lo combinas con familiares orbitales o atacantes automáticos como Daddy Longlegs, Demon Baby o Sacrificial Dagger.",
    tip: "Útil para vencer a jefes infernales como Delirium o Mega Satan cuando llevas familiares que ataquen solos."
  },
  {
    id: 224,
    name: "Cricket's Body",
    esName: "Cuerpo de Cricket",
    quote: "Splash damage",
    sprite: "Collectible_Cricket's_Body_icon.png",
    type: "Pasivo",
    quality: 3,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+0.5 Lágrimas (rompe tope)", kind: "up" }, { text: "Lágrimas se dividen en 4", kind: "special" }, { text: "-20% Rango", kind: "down" }],
    desc: "Aumenta la cadencia incluso por encima del límite normal de 5.0 y hace que cada lágrima estalle en 4 lágrimas pequeñas al golpear.",
    synergies: "Con The Parasite o Haemolacria multiplica los proyectiles en pantalla de manera absurda.",
    tip: "Incluso si fallas un disparo contra un jefe, disparar al suelo cerca de él lo golpeará con las 4 esquirlas."
  },
  {
    id: 245,
    name: "20/20",
    esName: "Lentes 20/20",
    quote: "Double shot",
    sprite: "Collectible_20-20_icon.png|Collectible_20_20_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Disparo doble sin penalizar cadencia", kind: "up" }, { text: "x0.8 Daño por lágrima (Repentance)", kind: "down" }],
    desc: "Disparas dos lágrimas paralelas al mismo tiempo manteniendo tu velocidad de disparo intacta (un aumento neto de +60% DPS).",
    synergies: "Elimina la penalización de cadencia de Mutant Spider y The Inner Eye al combinarlos.",
    tip: "Al disparar dos proyectiles paralelos, apunta ligeramente de frente para que ambos impacten en enemigos pequeños."
  },
  {
    id: 313,
    name: "Holy Mantle",
    esName: "Manto Sagrado",
    quote: "Holy shield",
    sprite: "Collectible_Holy_Mantle_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro", "Sala del Ángel"],
    stats: [{ text: "Bloquea el primer golpe en cada sala", kind: "up" }],
    desc: "Genera un escudo divino que anula el primer golpe que recibas en cada habitación. Se regenera automáticamente al cruzar cualquier puerta.",
    synergies: "Imprescindible para entrar gratis a Salas de Maldición y proteger tu probabilidad de Pacto del Diablo/Ángel.",
    tip: "Si se rompe tu escudo en una sala complicada, puedes salir a la sala anterior para reevaluar tu ruta (si la puerta está abierta)."
  },
  {
    id: 330,
    name: "Soy Milk",
    esName: "Leche de Soya",
    quote: "DMG down + Tears way up",
    sprite: "Collectible_Soy_Milk_icon.png",
    type: "Pasivo",
    quality: 2,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Cadencia x5.5 (ametralladora)", kind: "up" }, { text: "Daño reducido en -80%", kind: "down" }],
    desc: "Convierte tus lágrimas en un chorro continuo ultrarrápido con daño muy bajo por lágrima.",
    synergies: "Con Rock Bottom mantienes tu daño anterior Y la cadencia de ametralladora. También es genial con Libra o explosivos.",
    tip: "No lo recojas a ciegas si ya tienes una build muy cómoda, salvo que tengas efectos de probabilidad o Rock Bottom."
  },
  {
    id: 331,
    name: "Godhead",
    esName: "Divinidad (Godhead)",
    quote: "God tears",
    sprite: "Collectible_Godhead_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Ángel"],
    stats: [{ text: "Aura dañina + Teledirigido", kind: "up" }, { text: "+0.5 Daño y +Rango", kind: "up" }, { text: "-0.3 Vel. Proyectil", kind: "down" }],
    desc: "Tus lágrimas ganan un aura luminosa que inflige daño constante a todo enemigo cercano mientras las persiguen.",
    synergies: "Al contrario de lo habitual, una Velocidad de Proyectil BAJA mejora Godhead porque el aura permanece más tiempo sobre los jefes.",
    tip: "Se desbloquea completando todas las marcas de finalización en modo Difícil con The Lost."
  },
  {
    id: 349,
    name: "Wooden Nickel",
    esName: "Moneda de Madera",
    quote: "Flip a coin",
    sprite: "Collectible_Wooden_Nickel_icon.png",
    type: "Activo",
    charge: "1 carga",
    quality: 1,
    pools: ["Tienda"],
    stats: [{ text: "50% de soltar una moneda al usarse", kind: "special" }],
    desc: "Objeto inicial desbloqueable de Keeper. Cada sala te permite lanzar una moneda al aire con 50% de probabilidad de generar un centavo (o moneda especial).",
    synergies: "Vital para Keeper porque las monedas le curan salud, y genial con Habit o Car Battery.",
    tip: "Úsalo al inicio de cada sala de combate difícil con Keeper para tener una moneda de curación lista en el suelo."
  },
  {
    id: 357,
    name: "Box of Friends",
    esName: "Caja de Amigos",
    quote: "Double your friends",
    sprite: "Collectible_Box_of_Friends_icon.png",
    type: "Activo",
    charge: "3 cargas",
    quality: 2,
    pools: ["Tienda"],
    stats: [{ text: "Duplica tus familiares en la sala", kind: "up" }],
    desc: "Objeto inicial de Lilith. Al activarlo crea copias temporales de todos tus familiares de ataque durante la sala actual.",
    synergies: "Con 4.5 Volt o baterías en Boss Rush y Greed Mode puedes acumular un ejército entero de Incubus.",
    tip: "Úsalo siempre contra jefes o en combates largos de múltiples oleadas."
  },
  {
    id: 360,
    name: "Incubus",
    esName: "Íncubo",
    quote: "Dark friend",
    sprite: "Collectible_Incubus_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Pacto del Diablo"],
    stats: [{ text: "Familiar que copia tus disparos (75% daño)", kind: "up" }],
    desc: "Invoca un pequeño demonio que sigue tus pasos y dispara exactamente las mismas lágrimas, láseres o efectos que Isaac.",
    synergies: "Cuenta para la transformación Conjoined y copia efectos especiales como Brimstone, C Section o Tech X.",
    tip: "BFFS! eleva el daño de Incubus al 100% de tu daño real."
  },
  {
    id: 395,
    name: "Tech X",
    esName: "Tecnología X",
    quote: "Laser ring tears",
    sprite: "Collectible_Tech_X_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Anillos láser perforantes cargables", kind: "up" }],
    desc: "Disparas anillos de energía que atraviesan obstáculos y golpean múltiples veces a cualquier enemigo que atraviesen.",
    synergies: "Con Spoon Bender los anillos frenan sobre los enemigos; con Brimstone los anillos se vuelven de láser de sangre.",
    tip: "En Repentance conviene cargar el anillo al menos a la mitad para obtener el daño completo."
  },
  {
    id: 415,
    name: "Crown of Light",
    esName: "Corona de Luz",
    quote: "The untainted gain power",
    sprite: "Collectible_Crown_of_Light_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Ángel"],
    stats: [{ text: "x2 Daño (si no recibes daño en la sala)", kind: "up" }, { text: "+2 Corazones de Alma", kind: "up" }],
    desc: "Mientras tengas llenos tus corazones rojos (o no tengas ninguno) y no hayas sufrido daño en la sala actual, duplica por completo tu daño.",
    synergies: "Con Holy Mantle puedes recibir un golpe en la sala sin perder la bonificación de x2 de daño.",
    tip: "Si solo llevas corazones de alma, estará activa al entrar a cada habitación."
  },
  {
    id: 531,
    name: "Haemolacria",
    esName: "Hemolacria",
    quote: "I'm seeing red",
    sprite: "Collectible_Haemolacria_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "+31% Daño y disparo en arco", kind: "up" }, { text: "Estalla en lluvia de lágrimas", kind: "special" }],
    desc: "Lanzas grandes globos de sangre en arco que al explotar cubren la zona con entre 6 y 10 lágrimas secundarias.",
    synergies: "Una de las sinergias más rotas del juego junto con Brimstone o Tech X: cada gota secundaria dispara un láser.",
    tip: "Los disparos en arco pasan por encima de rocas y obstáculos."
  },
  {
    id: 562,
    name: "Rock Bottom",
    esName: "Tocar Fondo",
    quote: "It's only up from there",
    sprite: "Collectible_Rock_Bottom_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala Secreta"],
    stats: [{ text: "Tus estadísticas jamás pueden bajar", kind: "special" }],
    desc: "Fija todas tus estadísticas en el valor más alto que hayan alcanzado en la partida. Incluso los bonos temporales de cartas o salas se quedan para siempre.",
    synergies: "Soy Milk (cadencia máxima sin bajar daño), Red Stew (+21 daño permanente), Mega Mush, The Empress y Devil Card.",
    tip: "Recuerda que el juego sigue calculando tu estadística 'real' oculta detrás; necesitarás superarla para seguir subiendo."
  },
  {
    id: 636,
    name: "R Key",
    esName: "Tecla R",
    quote: "Time to start over",
    sprite: "Collectible_R_Key_icon.png",
    type: "Activo",
    charge: "Un solo uso",
    quality: 4,
    pools: ["Sala Secreta"],
    stats: [{ text: "Reinicia al Piso 1 conservando todos tus objetos", kind: "special" }],
    desc: "Te devuelve al Sótano I manteniendo intactos todos tus objetos, estadísticas y transformaciones (el reloj sigue corriendo).",
    synergies: "Ideal para conseguir dos marcas de finalización difíciles en una misma partida (por ejemplo, derrotar a Mother y luego ir por The Beast).",
    tip: "Cuesta 99 monedas en la Tienda si aparece mediante Chaos; guárdala hasta justo después de derrotar a un jefe final."
  },
  {
    id: 663,
    name: "Psy Fly",
    esName: "Mosca Psíquica",
    quote: "You feel protected",
    sprite: "Collectible_Psy_Fly_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Intercepta y refleja balas enemigas", kind: "up" }],
    desc: "Una mosca morada ultrarrápida que se abalanza contra los proyectiles enemigos cercanos, bloqueándolos y devolviéndolos teledirigidos.",
    synergies: "Te salva literalmente la vida contra jefes de lluvia de balas como Hush, Mega Satan y Mother.",
    tip: "No te confíes en exceso: tiene una brevísima pausa tras bloquear muchos disparos seguidos, así que sigue esquivando."
  },
  {
    id: 678,
    name: "C Section",
    esName: "Cesárea (C Section)",
    quote: "Fetus shots",
    sprite: "Collectible_C_Section_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala del Tesoro"],
    stats: [{ text: "Proyectiles teledirigidos perforantes", kind: "up" }],
    desc: "Disparas fetos lentos, teledirigidos y perforantes que se aferran a los enemigos golpeándolos repetidamente.",
    synergies: "Sinergiza de forma absurda con Mom's Knife, Brimstone, Spirit Sword y Tech X.",
    tip: "Es uno de los objetos más fuertes de Repentance por sí solo: te permite ganar casi cualquier partida."
  },
  {
    id: 689,
    name: "Glitched Crown",
    esName: "Corona Glitcheada",
    quote: "?????",
    sprite: "Collectible_Glitched_Crown_icon.png",
    type: "Pasivo",
    quality: 4,
    pools: ["Sala Secreta"],
    stats: [{ text: "Cada pedestal rota entre 5 objetos distintos", kind: "special" }],
    desc: "Hace que todos los pedestales de objetos roten rápidamente entre 5 opciones diferentes del mismo pool, multiplicando por 5 tus opciones de build.",
    synergies: "Permite armar combos de Calidad 4 en prácticamente cada partida.",
    tip: "Truco clásico: pausa justo antes del objeto que quieres (en el objeto anterior del ciclo) y al despausar camina hacia el pedestal."
  },
  {
    id: 723,
    name: "Spindown Dice",
    esName: "Dado Spindown",
    quote: "-1",
    sprite: "Collectible_Spindown_Dice_icon.png",
    type: "Activo",
    charge: "6 cargas",
    quality: 4,
    pools: ["Sala Secreta"],
    stats: [{ text: "Reduce en 1 el ID interno de los objetos", kind: "special" }],
    desc: "A diferencia del D6 que es aleatorio, este dado resta exactamente 1 al ID de cada objeto en la sala. Si conoces los IDs, puedes fabricar tus objetos soñados.",
    synergies: "Blood Bag (#119) → Brimstone (#118). Tooth Picks (#183) → Sacred Heart (#182). Bot Fly (#679) → C Section (#678).",
    tip: "Usa el buscador de esta página por número de ID para planear tus transformaciones con Spindown Dice."
  }
];

const CHARACTERS = [
  {
    id: "isaac",
    name: "Isaac",
    archetype: "Equilibrado · Control de RNG",
    difficulty: "Fácil",
    sprite: "Character_Isaac_appearance.png|Transition_Isaac.png",
    hearts: ["red", "red", "red"],
    heartsNote: "3 Corazones Rojos",
    summary: "El protagonista original. Sus estadísticas equilibradas lo convierten en el mejor punto de partida para aprender, y al desbloquear The D6 se vuelve uno de los personajes más poderosos del juego.",
    stats: { speed: 1.00, tears: 2.73, damage: 3.50, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [105],
    tips: [
      "Si aún no desbloqueas The D6 (se obtiene venciendo a Isaac en la Catedral con ???), prioriza hacerlo pronto.",
      "Usa el D6 principalmente en Salas de Ángel, Salas Secretas y Pactos del Diablo, donde el pool tiene los mejores premios.",
      "Aprovecha tus 3 contenedores rojos para comprar un Pacto fuerte en el Piso 2 sin quedarte sin margen."
    ]
  },
  {
    id: "magdalene",
    name: "Magdalene",
    archetype: "Tanque · Abuso de Salas de Sacrificio",
    difficulty: "Fácil",
    sprite: "Character_Magdalene_appearance.png|Transition_Magdalene.png",
    hearts: ["red", "red", "red", "red"],
    heartsNote: "4 Corazones Rojos",
    summary: "Empieza lenta, pero con 4 contenedores de vida, Yum Heart y (al completar el reto April's Fool) una píldora Full Health que te permite saquear la Sala de Sacrificio en el primer piso.",
    stats: { speed: 0.85, tears: 2.73, damage: 3.50, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [45],
    tips: [
      "Si aparece una Sala de Sacrificio en el Piso 1, úsala junto con Yum Heart y tu píldora Full Health para conseguir un objeto de Ángel desde el minuto 1.",
      "Tu mayor debilidad inicial es la velocidad (0.85): busca mejoras de Speed para esquivar proyectiles rápidos.",
      "No temas gastar vida en Máquinas de Donación de Sangre si hay corazones sobrantes en el suelo."
    ]
  },
  {
    id: "cain",
    name: "Cain",
    archetype: "Rápido · Suerte y Píldoras Seguras",
    difficulty: "Fácil",
    sprite: "Character_Cain_appearance.png|Transition_Cain.png",
    hearts: ["red", "red"],
    heartsNote: "2 Corazones Rojos",
    summary: "Empieza con más velocidad, mayor daño base y Lucky Foot, que en Repentance convierte todas las píldoras negativas en buenas y mejora sus premios en máquinas y cofres.",
    stats: { speed: 1.30, tears: 2.73, damage: 4.20, range: 4.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [46],
    tips: [
      "Tómate absolutamente todas las píldoras que encuentres: gracias a Lucky Foot nunca te bajarán estadísticas.",
      "Su único punto flojo inicial es el rango corto (4.50); acércate con confianza aprovechando tu alta velocidad.",
      "Juega en las máquinas tragamonedas y con mendigos: tu suerte mejorada te dará más corazones y objetos."
    ]
  },
  {
    id: "judas",
    name: "Judas",
    archetype: "Cañón de Cristal · Alto Daño",
    difficulty: "Media",
    sprite: "Character_Judas_appearance.png|Transition_Judas.png",
    hearts: ["red"],
    heartsNote: "1 Corazón Rojo (¡Cuidado!)",
    summary: "Comienza con un solo corazón rojo, pero cuenta con un multiplicador de daño de x1.35 y The Book of Belial para derretir a los primeros jefes en segundos.",
    stats: { speed: 1.00, tears: 2.73, damage: 4.72, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [34],
    tips: [
      "Tu prioridad absoluta en el Piso 1 es conseguir al menos 1 o 2 Corazones de Alma (rompiendo rocas tintadas o comprándolos en la Tienda).",
      "Activa The Book of Belial antes de iniciar el jefe: el bono de +2 daño escala con tu multiplicador x1.35.",
      "Conservar The Book of Belial aumenta permanentemente tu probabilidad de Pacto del Diablo/Ángel."
    ]
  },
  {
    id: "bluebaby",
    name: "??? (Blue Baby)",
    archetype: "Sin Corazones Rojos · Pactos Seguros",
    difficulty: "Difícil",
    sprite: "Character_Blue_Baby_appearance.png|Transition_%3F%3F%3F.png",
    hearts: ["soul", "soul", "soul"],
    heartsNote: "3 Corazones de Alma (Sin vida roja)",
    summary: "No puede tener contenedores de corazón rojo; toda su salud depende de corazones de alma y negros. Al no perder vida roja, conserva muy bien la probabilidad de Pacto.",
    stats: { speed: 1.10, tears: 2.73, damage: 3.67, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [108],
    tips: [
      "En Repentance, los Pactos del Diablo con ??? son más baratos (1 o 2 corazones de alma en lugar de 3), haciéndolo mucho más viable.",
      "Romper cacas con ??? genera moscas azules adicionales: limpia siempre las salas con cacas.",
      "Los libros generadores de vida (Book of Revelations, Satanic Bible) son oro puro para este personaje."
    ]
  },
  {
    id: "eve",
    name: "Eve",
    archetype: "Furia Demoníaca · Whore of Babylon",
    difficulty: "Media",
    sprite: "Character_Eve_appearance.png|Transition_Eve.png",
    hearts: ["red", "red"],
    heartsNote: "2 Corazones Rojos",
    summary: "Su daño normal es bajo (2.62), pero al quedarse con 1 corazón rojo o menos activa Whore of Babylon, transformándose en una máquina rápida y letal.",
    stats: { speed: 1.23, tears: 2.73, damage: 2.62, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [122],
    tips: [
      "Desbloquea Razor Blade (donando a la máquina de Greed) para bajar tu salud a 1 corazón rojo voluntariamente desde el inicio.",
      "Nunca recojas corazones rojos que te suban a 2 corazones llenos si ya tienes corazones de alma protegiéndote.",
      "Busca Pactos del Diablo para cambiar tus 2 contenedores rojos por objetos y dejar Whore of Babylon encendido para siempre."
    ]
  },
  {
    id: "samson",
    name: "Samson",
    archetype: "Berserker · Daño por Recibir Golpes",
    difficulty: "Fácil",
    sprite: "Character_Samson_appearance.png|Transition_Samson.png",
    hearts: ["red", "red", "red"],
    heartsNote: "3 Corazones Rojos",
    summary: "Empieza con Bloody Lust: cada golpe recibido aumenta su daño durante todo el piso actual. Es excelente para jugadores agresivos o que aún reciben algunos golpes.",
    stats: { speed: 1.10, tears: 2.50, damage: 3.50, range: 5.00, shotSpeed: 1.31, luck: 0 },
    startingItems: [157],
    tips: [
      "Si sobran corazones rojos en el suelo antes del jefe, úsalos en una Máquina de Sangre o sala de Maldición para cargar Bloody Lust al máximo.",
      "Evita recibir daño directo en salas normales para no perder el Pacto; usa fuentes autoinfligidas cuando ya hayas hecho el jefe o tengas corazones de sobra.",
      "Su velocidad de proyectil alta (1.31) hace que sus lágrimas lleguen muy rápido a objetivos móviles."
    ]
  },
  {
    id: "azazel",
    name: "Azazel",
    archetype: "Vuelo + Mini Brimstone · Rey del Inicio",
    difficulty: "Muy Fácil",
    sprite: "Character_Azazel_appearance.png|Transition_Azazel.png",
    hearts: ["black", "black", "black"],
    heartsNote: "3 Corazones Negros",
    summary: "El favorito de los principiantes. Empieza volando, con velocidad alta y un mini láser de Brimstone de corto alcance capaz de borrar los primeros pisos en segundos.",
    stats: { speed: 1.25, tears: 2.73, damage: 5.25, range: 4.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [118],
    tips: [
      "Usa tu vuelo para ocultarte encima de rocas o fosos mientras cargas el láser y te vuelves intocable para enemigos terrestres.",
      "Tu único peligro real en pisos avanzados es el corto alcance: prioriza cualquier objeto que aumente rango o te dé Brimstone completo.",
      "Al empezar solo con corazones negros, asegúrate de no gastar demasiada vida en el primer Pacto del Diablo."
    ]
  },
  {
    id: "lazarus",
    name: "Lazarus",
    archetype: "Resurrección · Mejora Permanente",
    difficulty: "Media",
    sprite: "Character_Lazarus_appearance.png|Transition_Lazarus.png",
    hearts: ["red", "red", "red"],
    heartsNote: "3 Corazones Rojos + 1 Vida Extra",
    summary: "Empieza con estadísticas modestas y una píldora, pero en Repentance revive una vez por piso con estadísticas muy superiores y un bono permanente de daño.",
    stats: { speed: 1.00, tears: 2.73, damage: 3.50, range: 4.50, shotSpeed: 1.00, luck: -1 },
    startingItems: [1],
    tips: [
      "Una gran estrategia es morir intencionalmente en el Piso 1 o 2 (tras un Pacto del Diablo) para aprovechar la forma resucitada con daño x1.4.",
      "En Repentance recuperas tu resurrección al bajar al siguiente piso, permitiendo ganar +0.5 de daño permanente si sabes gestionarlo.",
      "No te preocupes demasiado por su -1 de suerte inicial; se compensa fácilmente en cuanto resucitas."
    ]
  },
  {
    id: "eden",
    name: "Eden",
    archetype: "Caos Total · Todo Aleatorio",
    difficulty: "Variable",
    sprite: "Character_Eden_appearance.png|Transition_Eden.png",
    hearts: ["red", "soul"],
    heartsNote: "Salud y estadísticas aleatorias",
    summary: "Cada partida con Eden consume 1 ficha de Eden y genera un peinado, estadísticas, salud, 1 objeto activo y 1 objeto pasivo completamente al azar.",
    stats: { speed: 1.00, tears: 2.73, damage: 3.50, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [105, 12],
    tips: [
      "Antes de salir de la primera sala, revisa tus estadísticas reales y qué hace tu objeto activo para planear tu estrategia.",
      "Si te toca una partida con daño o cadencia muy bajos, evita salas opcionales peligrosas hasta conseguir una mejora.",
      "Puedes arrancar literalmente con Sacred Heart, Brimstone o R Key en el segundo 1."
    ]
  },
  {
    id: "thelost",
    name: "The Lost",
    archetype: "Alto Riesgo · Vuelo y Pactos Gratis",
    difficulty: "Muy Difícil",
    sprite: "Character_The_Lost_appearance.png|Transition_The_Lost.png",
    hearts: ["soul"],
    heartsNote: "Muere en 1 golpe (2 con Holy Mantle)",
    summary: "Un fantasma con vuelo, lágrimas espectrales y el poder de tomar un objeto de cada Pacto del Diablo completamente gratis. Al desbloquear Holy Mantle (máquina de Greed) se vuelve adictivo.",
    stats: { speed: 1.00, tears: 2.73, damage: 3.50, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [313],
    tips: [
      "¡NO juegues The Lost sin desbloquear primero su Holy Mantle inicial donando 879 monedas en la máquina de Greed Mode!",
      "Usa tus lágrimas espectrales y vuelo para esconderte sobre rocas y disparar a salvo desde cobertura.",
      "Entra siempre a las Salas de Maldición: el escudo de Holy Mantle te deja entrar gratis, pero ten cuidado al salir."
    ]
  },
  {
    id: "lilith",
    name: "Lilith",
    archetype: "Invocadora · Dispara desde Incubus",
    difficulty: "Media",
    sprite: "Character_Lilith_appearance.png|Transition_Lilith.png",
    hearts: ["red", "black", "black"],
    heartsNote: "1 Rojo + 2 Negros",
    summary: "Tiene los ojos vendados y no dispara por sí misma: todos sus ataques salen de su familiar Incubus, al que puede clonar en combate usando Box of Friends.",
    stats: { speed: 1.00, tears: 2.73, damage: 3.50, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [357, 360],
    tips: [
      "Acostúmbrate al ligero retraso de posición de Incubus: muévete un instante antes de disparar para alinear sus tiros.",
      "Es la reina absoluta de Greed Mode y Boss Rush porque puedes activar Box of Friends múltiples veces en la misma sala.",
      "Objetos de baterías (9 Volt, Car Battery, 4.5 Volt) y BFFS! la vuelven imparable."
    ]
  },
  {
    id: "keeper",
    name: "Keeper",
    archetype: "Avaricia · Salud de Monedas y Triple Tiro",
    difficulty: "Difícil",
    sprite: "Character_Keeper_appearance.png|Transition_Keeper.png",
    hearts: ["coin", "coin", "coin"],
    heartsNote: "3 Contenedores de Moneda (curan con centavos)",
    summary: "Usa contenedores de moneda en lugar de corazones y dispara 3 lágrimas a la vez. En Repentance ahora puede alcanzar 3 monedas de vida y comprar Pactos del Diablo con dinero.",
    stats: { speed: 0.90, tears: 1.90, damage: 4.20, range: 6.50, shotSpeed: 1.00, luck: -2 },
    startingItems: [349],
    tips: [
      "Deja siempre algunas monedas sin recoger en el piso como botiquín de emergencia antes de entrar a la sala del jefe.",
      "Activa Wooden Nickel al empezar cada sala peligrosa para tener una curación instantánea a mano.",
      "Swallowed Penny (se saca rompiendo vasijas en el Sótano) te vuelve prácticamente inmortal con Keeper."
    ]
  },
  {
    id: "forgotten",
    name: "The Forgotten",
    archetype: "Doble Forma · Hueso Cuerpo a Cuerpo + Alma",
    difficulty: "Media",
    sprite: "Character_The_Forgotten_appearance.png|Transition_The_Forgotten.png",
    hearts: ["bone", "bone", "soul"],
    heartsNote: "2 Corazones de Hueso + Forma de Alma",
    summary: "Alternas en tiempo real entre un esqueleto que ataca con un garrote de hueso (capaz de golpear a melee o lanzarse) y un alma encadenada que vuela y dispara lágrimas.",
    stats: { speed: 1.00, tears: 1.60, damage: 5.25, range: 6.50, shotSpeed: 1.00, luck: 0 },
    startingItems: [169],
    tips: [
      "El garrote de hueso hace daño descomunal al inicio y puede golpear bombas o atravesar rocas para golpear enemigos.",
      "Cambia a la forma de Alma (Ctrl) para recoger objetos rodeados de fosos o usar el cuerpo del esqueleto como escudo antibalas.",
      "Recuerda que los Corazones de Hueso protegen tu probabilidad de Pacto si no se rompen del todo."
    ]
  }
];

const BESTIARY = [
  {
    name: "Gaper",
    cat: "comun",
    catLabel: "Común",
    floor: "El Sótano / Las Cuevas",
    hp: "12 HP",
    threat: "★☆☆☆☆",
    sprite: "Gaper.png|Frowning_Gaper.png",
    snippet: "Perseguidor básico que corre en línea recta hacia ti llorando.",
    behavior: "Camina constantemente hacia la posición de Isaac intentando dañarte por contacto. Al morir puede separarse en una cabeza flotante (Pacer/Gusher) según la variante.",
    patterns: [
      "Persigue en línea recta sin esquivar obstáculos.",
      "Las variantes en llamas o campeones se mueven más rápido o explotan."
    ],
    strategy: "Usa el empuje (knockback) de tus lágrimas para mantenerlo a raya y aprovecha las rocas para que se quede atascado rodeándolas."
  },
  {
    name: "Attack Fly",
    cat: "comun",
    catLabel: "Común",
    floor: "Todos los pisos",
    hp: "5 HP",
    threat: "★☆☆☆☆",
    sprite: "Attack_Fly.png|Red_Fly.png",
    snippet: "Moscas rojas agresivas que ignoran obstáculos volando hacia ti.",
    behavior: "A diferencia de las moscas negras pasivas, las rojas persiguen directamente a Isaac atravesando rocas y agujeros.",
    patterns: [
      "Vuelo directo en enjambre hacia el jugador.",
      "Pueden rodearte si no priorizas eliminarlas al entrar a la sala."
    ],
    strategy: "Retrocede en círculos alrededor de la sala mientras disparas hacia atrás para alinearlas en una fila fácil de limpiar."
  },
  {
    name: "Pooter",
    cat: "comun",
    catLabel: "Común",
    floor: "El Sótano / Las Cuevas",
    hp: "8 HP",
    threat: "★★☆☆☆",
    sprite: "Pooter.png",
    snippet: "Mosca hinchada que flota erráticamente y escupe balas de sangre.",
    behavior: "Vuela despacio por la habitación deteniéndose brevemente para disparar una lágrima roja hacia tu posición actual.",
    patterns: [
      "Se hincha ligeramente antes de disparar un proyectil directo.",
      "Los Super Pooters disparan dos balas en ángulo."
    ],
    strategy: "Cuando veas que se infla, muévete perpendicularmente a su línea de tiro; sus proyectiles son lentos y muy fáciles de evadir."
  },
  {
    name: "Host",
    cat: "comun",
    catLabel: "Común",
    floor: "Las Cuevas / Las Profundidades",
    hp: "30 HP",
    threat: "★★★☆☆",
    sprite: "Host.png",
    snippet: "Cráneo invulnerable que solo se abre cuando te acercas para disparar.",
    behavior: "Permanece oculto bajo un cráneo completamente inmune al daño. Cuando estás a distancia media y dejas de dispararle por un segundo, se levanta y escupe 3 balas en abanico.",
    patterns: [
      "Inmune a todo daño mientras está cerrado (incluso a Brimstone).",
      "Al abrirse dispara un abanico de 3 proyectiles rojos."
    ],
    strategy: "Deja de disparar durante medio segundo mientras te acercas a media distancia; en cuanto levante el cráneo, esquiva a un lado y descárgale todo tu daño."
  },
  {
    name: "Clotty",
    cat: "comun",
    catLabel: "Común",
    floor: "El Sótano / Las Cuevas / El Útero",
    hp: "25 HP",
    threat: "★★☆☆☆",
    sprite: "Clotty.png",
    snippet: "Masa de sangre que salta y dispara cuatro proyectiles en cruz (+).",
    behavior: "Da pequeños brincos aleatorios y, al aterrizar, dispara cuatro balas en direcciones cardinales (arriba, abajo, izquierda, derecha).",
    patterns: [
      "Salto corto seguido de un disparo en cruz (+).",
      "Su variante I.Blob dispara alternando cruz (+) y equis (X)."
    ],
    strategy: "Colócate siempre en diagonal respecto a él y golpéalo desde un ángulo donde sus tiros en cruz no puedan alcanzarte."
  },
  {
    name: "Trite",
    cat: "comun",
    catLabel: "Común",
    floor: "El Sótano / Las Cuevas",
    hp: "10 HP",
    threat: "★★★☆☆",
    sprite: "Trite.png",
    snippet: "Araña mutante famosa por dar saltos gigantescos e impredecibles.",
    behavior: "Permanece quieta un instante y luego realiza un salto larguísimo que puede cruzar casi toda la habitación directamente hacia donde estás.",
    patterns: [
      "Salto explosivo de altísima velocidad hacia la posición del jugador.",
      "Puede saltar por encima de rocas y huecos."
    ],
    strategy: "Mantente siempre en movimiento lateral en cuanto entres a una sala con Trites; jamás te quedes quieto disparando en línea recta."
  },
  {
    name: "Mulliboom",
    cat: "comun",
    catLabel: "Común",
    floor: "El Sótano",
    hp: "20 HP",
    threat: "★★★☆☆",
    sprite: "Mulliboom.png",
    snippet: "Enemigo kamikaze con una bomba en la cabeza que corre hacia ti.",
    behavior: "Corre a gran velocidad directamente contra Isaac para estallar en tu cara (quitando 1 corazón entero de daño).",
    patterns: [
      "Persecución agresiva e incesante.",
      "Al morir o tocarte detona una explosión de gran radio."
    ],
    strategy: "Dispárale mientras retrocedes para frenarlo con el empuje y aprovecha su explosión final para abrir rocas tintadas o salas secretas gratis."
  },
  {
    name: "Bony",
    cat: "comun",
    catLabel: "Común",
    floor: "Las Cuevas / Las Profundidades",
    hp: "14 HP",
    threat: "★★★☆☆",
    sprite: "Bony.png",
    snippet: "Esqueleto rápido que arroja huesos en las cuatro direcciones cardinales.",
    behavior: "Camina buscando alinearse horizontal o verticalmente contigo; en cuanto coincide en eje, lanza huesos veloces en ráfaga.",
    patterns: [
      "Disparo ultrarrápido de huesos cuando te alineas en cruz con él.",
      "Tiene un tiempo de reacción casi instantáneo."
    ],
    strategy: "Nunca camines directamente hacia arriba, abajo, izquierda o derecha de un Bony. Muévete en diagonal y usa lágrimas en curva con tu movimiento."
  },
  {
    name: "Vis",
    cat: "comun",
    catLabel: "Común",
    floor: "Las Profundidades / El Útero",
    hp: "40 HP",
    threat: "★★★☆☆",
    sprite: "Vis.png|Double_Vis.png",
    snippet: "Enemigo sin cabeza que dispara un láser de Brimstone desde su pecho.",
    behavior: "Se desplaza intentando alinearse contigo; al lograrlo, se detiene, se abre el torso y lanza un rayo láser instantáneo que cruza toda la sala.",
    patterns: [
      "Aviso visual claro cuando su torso se detiene y parpadea antes del láser.",
      "Double Vis dispara láseres hacia adelante y atrás simultáneamente."
    ],
    strategy: "Engáñalo cruzando brevemente su línea para forzarlo a detenerse y disparar; mientras mantiene el láser fijo queda totalmente expuesto por los costados."
  },
  {
    name: "Lump",
    cat: "comun",
    catLabel: "Común",
    floor: "El Útero (Womb)",
    hp: "28 HP",
    threat: "★★★☆☆",
    sprite: "Lump.png",
    snippet: "Protuberancia molesta que emerge del suelo, dispara triple bala y desaparece.",
    behavior: "Se sumerge bajo el suelo del Útero y reaparece en una esquina distinta disparando 3 balas en abanico antes de volver a esconderse.",
    patterns: [
      "Teletransporte continuo por toda la habitación.",
      "Disparo de 3 proyectiles justo antes de sumergirse."
    ],
    strategy: "Mantente cerca del centro de la sala para tener buena visibilidad y reacciona rápido en cuanto veas la animación de salida en el suelo."
  },
  {
    name: "Monstro",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "El Sótano (Piso 1-2)",
    hp: "250 HP",
    threat: "★★☆☆☆",
    sprite: "Boss_Monstro_ingame.png|Monstro.png",
    snippet: "El jefe más emblemático del Sótano. Salta y escupe ráfagas de sangre.",
    behavior: "Combina saltos pequeños hacia ti, escupitajos dispersos de lágrimas rojas de distinto tamaño y un gran salto fuera de pantalla que cae sobre tu posición.",
    patterns: [
      "Salto corto persiguiendo a Isaac.",
      "Escupitajo en cono de lágrimas con velocidades variadas.",
      "Gran salto al techo: al aterrizar lanza un círculo desordenado de sangre."
    ],
    strategy: "Colócate siempre a la izquierda o derecha (nunca justo arriba o abajo) para esquivar fácilmente su escupitajo moviéndote en vertical. Cuando salte fuera de pantalla, sigue caminando en línea recta."
  },
  {
    name: "The Duke of Flies",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "El Sótano",
    hp: "110 HP",
    threat: "★★☆☆☆",
    sprite: "Boss_The_Duke_of_Flies_ingame.png|The_Duke_of_Flies.png",
    snippet: "Jefe flotante que rebota en diagonal e invoca oleadas de moscas.",
    behavior: "Rebota constantemente por la sala en ángulos de 45° mientras tose moscas negras, moscas rojas y moscas grandes que le sirven de escudo orbital.",
    patterns: [
      "Movimiento de rebote diagonal constante.",
      "Invoca moscas orbitales y luego las sopla todas hacia Isaac."
    ],
    strategy: "Tiene poca vida (110 HP). Limpia rápidamente sus moscas rojas en cuanto las lance y dispárale desde las esquinas opuestas."
  },
  {
    name: "The Haunt",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "El Sótano / Sótano Ardiente",
    hp: "200 HP",
    threat: "★★★★☆",
    sprite: "Boss_The_Haunt_ingame.png|The_Haunt.png",
    snippet: "Fantasma temido del Piso 1 con 3 pequeños fantasmas guardianes y láser Brimstone.",
    behavior: "En fase 1 es invulnerable mientras sus 3 Lil' Haunts te persiguen. En fase 2 se pega a la pared superior, se desliza hacia ti y dispara 5 balas o un láser de Brimstone vertical.",
    patterns: [
      "Fase 1: 1 fantasma pequeño primero, luego los otros 2 al mismo tiempo.",
      "Fase 2: Deslizamiento rápido en la pared superior + láser Brimstone o ráfaga de 5 balas."
    ],
    strategy: "En fase 2 NO te pongas directamente debajo de él mientras se mueve; dispárale ligeramente de lado y en cuanto lo veas hincharse apártate del centro de su cuerpo."
  },
  {
    name: "Gurdy",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "Las Cuevas / Catacumbas",
    hp: "595 HP",
    threat: "★★★☆☆",
    sprite: "Boss_Gurdy_ingame.png|Gurdy.png",
    snippet: "Enorme montaña de carne inmóvil en el centro que invoca moscas y escupe sangre.",
    behavior: "No se mueve del centro de la sala, pero dispara grandes ráfagas de 5 balas hacia abajo, izquierda o derecha e invoca Pooters y Boils.",
    patterns: [
      "Disparo de abanico hacia abajo, izquierda y derecha (nunca dispara hacia arriba).",
      "Se esconde un instante para invocar moscas o enemigos explosivos."
    ],
    strategy: "El truco clásico: colócate ARRIBA de Gurdy. No puede disparar hacia la pared superior, así que solo tendrás que lidiar con las moscas que invoque."
  },
  {
    name: "The Bloat",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "Las Profundidades / Necrópolis",
    hp: "450 HP",
    threat: "★★★★★",
    sprite: "Boss_The_Bloat_ingame.png|The_Bloat.png",
    snippet: "El jefe más odiado por la comunidad: láseres Brimstone instantáneos y ojos rebotando.",
    behavior: "Empieza soltando 2 ojos indestructibles que rebotan por la sala. Dispara láseres de Brimstone instantáneos hacia abajo, izquierda y derecha en cuanto te alineas, además de saltar dejando charcos de sangre.",
    patterns: [
      "Láser instantáneo hacia izquierda, derecha o abajo sin casi advertencia.",
      "Salto alto que al caer genera un anillo de 8 proyectiles y charco dañino.",
      "Dos ojos permanentes que rebotan en diagonal por toda la sala."
    ],
    strategy: "NUNCA te coloques debajo ni a los lados de The Bloat. Atácalo siempre desde ARRIBA (no tiene láser hacia arriba) y vigila de reojo la trayectoria de sus ojos rebotadores."
  },
  {
    name: "Mom",
    cat: "jefe",
    catLabel: "Jefe de Piso",
    floor: "Las Profundidades II",
    hp: "645 HP",
    threat: "★★★☆☆",
    sprite: "Boss_Mom_ingame.png|Mom.png",
    snippet: "El gran obstáculo de mitad de partida: pisotones gigantes y puertas emboscadas.",
    behavior: "Su pie cae del techo aplastando todo a su paso (incluyendo sus propios enemigos), mientras su ojo, mano y carne se asoman por las 4 puertas de la sala.",
    patterns: [
      "Pisotón gigante anunciado por una sombra oscura y un grito ('ISAAC!').",
      "Asoma su mano si te acercas demasiado a las 4 puertas.",
      "Invoca enemigos constantemente a través de las puertas."
    ],
    strategy: "Mantente lejos de las 4 puertas para no llevarte un golpe sorpresa de su mano. Haz que su propio pisotón aplaste a los enemigos que invoca y dispara al pie cuando baje."
  },
  {
    name: "Mom's Heart / It Lives",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "El Útero II (Womb II)",
    hp: "950 HP",
    threat: "★★★★☆",
    sprite: "Boss_It_Lives_ingame.png|Boss_Mom's_Heart_ingame.png",
    snippet: "El corazón palpitante al final del Útero que abre el camino hacia Sheol y la Catedral.",
    behavior: "Cuelga en el centro de la sala disparando anillos de proyectiles en espiral, invocando enemigos (y mini jefes en It Lives) y rotando 4 láseres de Brimstone al final de su vida.",
    patterns: [
      "Anillos de lágrimas en espiral y ráfagas radiales.",
      "Se retrae al techo mientras oleadas de enemigos aparecen en la sala.",
      "Al bajar de 25% HP dispara 4 rayos láser que giran lentamente en cruz."
    ],
    strategy: "Quédate pegado a las paredes izquierda o derecha a media altura para leer fácilmente las espirales de balas. En la fase final de los láseres, sigue el giro manteniendo distancia."
  },
  {
    name: "Isaac (Jefe)",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "La Catedral",
    hp: "2000 HP",
    threat: "★★★★☆",
    sprite: "Boss_Isaac_ingame.png|Boss_Isaac_portrait.png",
    snippet: "Tu propio reflejo angelical armado con rayos de luz divina y patrones bullet-hell.",
    behavior: "Pasa por 3 fases: primero llora en círculos de lágrimas, luego despliega alas disparando ráfagas celestes, y en fase 3 se teletransporta invocando diagonales completas de rayos de luz.",
    patterns: [
      "Fase 1-2: Espirales de lágrimas celestes y convocación de querubines.",
      "Fase 3: Desaparece y hace llover columnas diagonales de luz por toda la sala."
    ],
    strategy: "Durante la lluvia diagonal de rayos de fase 3, corre rápidamente hacia la esquina SUPERIOR OPUESTA a donde empezaron los rayos: suele ser un punto seguro garantizado."
  },
  {
    name: "Satan",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "Sheol",
    hp: "600 + 600 HP",
    threat: "★★★★☆",
    sprite: "Boss_Satan_ingame.png|Boss_Satan_portrait.png",
    snippet: "Tres fases intensas: The Fallen, el torso de Satán con Brimstone y sus pezuñas gigantes.",
    behavior: "Primero enfrentas a The Fallen y 2 sanguijuelas. Luego despierta Satán disparando Brimstone central y ráfagas de balas. Por último, sus gigantescas patas intentan aplastarte como Mamá.",
    patterns: [
      "Fase 2: Láser Brimstone central + lágrimas en abanico desde sus manos.",
      "Fase 3: Pisotones repetidos acompañados de sanguijuelas explosivas."
    ],
    strategy: "En fase 2 atácalo siempre desde los costados para evitar su láser central. En fase 3 nunca dejes de caminar en círculo grande para que sus patas y sanguijuelas caigan detrás de ti."
  },
  {
    name: "Hush",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "El Útero Azul (Blue Womb)",
    hp: "6666 HP",
    threat: "★★★★★",
    sprite: "Boss_Hush_ingame.png|Boss_Hush_portrait.png",
    snippet: "Jefe opcional de armadura dinámica accesible venciendo a It Lives antes de los 30 minutos.",
    behavior: "Cuenta con armadura que reduce el daño si disparas demasiado rápido, y ejecuta complejos patrones 'bullet-hell', incluidos tiros morados que atraviesan la pantalla (Continuum) y tornados de luz.",
    patterns: [
      "Tiros Continuum (morados): salen por un borde y entran por el opuesto.",
      "Láseres de luz que te persiguen (se mueven a tu misma velocidad).",
      "Oleadas de moscas y Gapers azules."
    ],
    strategy: "Para los tiros morados Continuum: encuentra un hueco seguro donde no pasen las balas y QUÉDATE COMPLETAMENTE QUIETO ahí hasta que termine el ataque. Objetos como Psy Fly o Infamy brillan aquí."
  },
  {
    name: "Mother",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "Cadáver II (Corpse II)",
    hp: "2222 + 2000 HP",
    threat: "★★★★★",
    sprite: "Boss_Mother_ingame.png|Boss_Mother_portrait.png",
    snippet: "La formidable jefa de la ruta alternativa de Repentance (Downpour → Mines → Mausoleum).",
    behavior: "En fase 1 usa su cuchillo gigante, gusanos en zigzag y pelotas de sangre que rebotan. En fase 2 se desprende en un torso flotante que embiste por el centro de la sala y gira lanzando remolinos.",
    patterns: [
      "Fase 1: Lanzamiento de cuchillo que explota en paredes + voleibol con bola de sangre.",
      "Fase 2: Embestidas rápidas verticales y espirales de balas onduladas."
    ],
    strategy: "En fase 1 quédate en la mitad inferior para tener tiempo de esquivar sus proyectiles. En fase 2, cuando cargue de arriba a abajo, observa el rastro de polvo en el borde superior para saber exactamente por qué carril pasará."
  },
  {
    name: "Delirium",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "El Vacío (The Void)",
    hp: "10000 HP",
    threat: "★★★★★",
    sprite: "Boss_Delirium_ingame.png|Boss_Delirium_portrait.png",
    snippet: "El jefe más caótico del juego: 10,000 HP y se transforma en todos los jefes que hayas visto.",
    behavior: "Combina su forma blanca original (que dispara anillos masivos de lágrimas) con transformaciones ultrarrápidas y teletransportes en cualquier jefe encontrado durante la partida.",
    patterns: [
      "Cuanta menos vida le queda, más rápido cambia de forma y se teletransporta.",
      "Solo pierde su armadura de jefe cuando está en su forma verdadera (blanca)."
    ],
    strategy: "No dejes de moverte jamás por el perímetro de la sala para evitar teletransportes encima de ti. Aprovecha cada segundo que regresa a su forma blanca original para concentrar tu mayor ráfaga de daño."
  },
  {
    name: "The Beast",
    cat: "final",
    catLabel: "Jefe Final",
    floor: "El Hogar (Home · Ascenso)",
    hp: "10000 HP",
    threat: "★★★★★",
    sprite: "Boss_The_Beast_ingame.png|Boss_The_Beast_portrait.png",
    snippet: "Batalla épica en vista lateral tras derrotar a Dogma y a los 4 Ultra Jinetes del Apocalipsis.",
    behavior: "El combate cambia a perspectiva lateral sobre un río de lava con vuelo gratuito. Primero derrotas a Ultra Famine, Pestilence, War y Death, y finalmente a The Beast entre estalactitas y llamas.",
    patterns: [
      "Inhala bolas de fuego hacia su boca y luego dispara un colosal láser de Brimstone horizontal.",
      "Persecución lateral esquivando estalactitas de techo y suelo."
    ],
    strategy: "Al inhalar fuego, esquiva las bolas manteniendo altura media-alta y sube hasta el techo justo antes de que suelte el láser horizontal. Durante las estalactitas, concéntrate primero en esquivar antes que en disparar."
  }
];

const HEART_SPRITES = {
  red: { file: 'Red_Heart.png', alt: 'Corazón Rojo' },
  soul: { file: 'Soul_Heart.png', alt: 'Corazón de Alma' },
  black: { file: 'Black_Heart.png', alt: 'Corazón Negro' },
  bone: { file: 'Bone_Heart.png', alt: 'Corazón de Hueso' },
  coin: { file: 'Penny.png|Coin.png', alt: 'Contenedor de Moneda' }
};

function createWikiImg(filesStr, className, alt, itemId = null) {
  const img = document.createElement('img');
  img.className = `pixel-art ${className || ''}`.trim();
  img.alt = alt || '';
  img.dataset.wiki = filesStr;
  if (itemId) img.dataset.itemId = String(itemId);
  return img;
}

let heroRerolled = false;

function renderHeroPedestals() {
  const wrap = document.getElementById('heroPedestals');
  wrap.innerHTML = '';

  let chosen;
  if (!heroRerolled) {
    chosen = [118, 182, 562].map(id => ITEMS.find(it => it.id === id)).filter(Boolean);
    heroRerolled = true;
  } else {
    const others = ITEMS.filter(it => it.id !== 415).sort(() => Math.random() - 0.5).slice(0, 2);
    const rockBottom = ITEMS.find(it => it.id === 562);
    chosen = [...others, rockBottom].filter(Boolean);
  }

  chosen.forEach(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-pedestal-btn';
    btn.title = `Ver ficha de ${item.name}`;

    const stage = document.createElement('div');
    stage.className = 'pedestal-stage';
    stage.appendChild(createWikiImg(item.sprite, 'pedestal-item-img', item.name, item.id));
    stage.appendChild(createWikiImg('Item_Pedestal.png', 'pedestal-base-img', 'Pedestal'));

    const nameEl = document.createElement('span');
    nameEl.className = 'mini-pedestal-name';
    nameEl.textContent = item.name;

    const idEl = document.createElement('span');
    idEl.className = 'mini-pedestal-id';
    idEl.textContent = `ID #${item.id}`;

    btn.append(stage, nameEl, idEl);
    btn.addEventListener('click', () => openItemModal(item));
    wrap.appendChild(btn);
  });

  resolveWikiElements(wrap);
}

document.getElementById('rerollHeroBtn').addEventListener('click', renderHeroPedestals);

let activeCharId = CHARACTERS[0].id;

function renderCharacterRoster() {
  const grid = document.getElementById('charGrid');
  grid.innerHTML = '';

  CHARACTERS.forEach(char => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `char-tile ${char.id === activeCharId ? 'active' : ''}`;
    btn.setAttribute('aria-pressed', String(char.id === activeCharId));

    btn.appendChild(createWikiImg(char.sprite, '', char.name));

    const textWrap = document.createElement('div');
    textWrap.innerHTML = `
      <span class="char-tile-name">${char.name}</span>
      <span class="char-tile-diff">${char.difficulty}</span>
    `;

    btn.appendChild(textWrap);
    btn.addEventListener('click', () => {
      activeCharId = char.id;
      renderCharacterRoster();
      renderCharacterDossier(char);
    });
    grid.appendChild(btn);
  });

  resolveWikiElements(grid);
}

function renderCharacterDossier(char) {
  const dossier = document.getElementById('charDossier');
  dossier.innerHTML = '';

  const top = document.createElement('div');
  top.className = 'dossier-top';

  const portraitStage = document.createElement('div');
  portraitStage.className = 'char-portrait-stage';
  portraitStage.appendChild(createWikiImg(char.sprite, '', char.name));
  const stamp = document.createElement('span');
  stamp.className = 'char-stamp';
  stamp.textContent = `DIFICULTAD: ${char.difficulty.toUpperCase()}`;
  portraitStage.appendChild(stamp);

  const infoCol = document.createElement('div');
  infoCol.innerHTML = `
    <div class="char-heading-row">
      <h3 class="char-name-big">${char.name}</h3>
      <span class="char-archetype">${char.archetype}</span>
    </div>
    <p class="char-summary">${char.summary}</p>
  `;

  const heartsBar = document.createElement('div');
  heartsBar.className = 'hearts-bar';
  const hLabel = document.createElement('span');
  hLabel.className = 'hearts-label';
  hLabel.textContent = 'SALUD INICIAL:';
  heartsBar.appendChild(hLabel);

  char.hearts.forEach(hType => {
    const meta = HEART_SPRITES[hType] || HEART_SPRITES.red;
    heartsBar.appendChild(createWikiImg(meta.file, 'heart-sprite', meta.alt));
  });

  const hNote = document.createElement('span');
  hNote.className = 'hearts-note';
  hNote.textContent = char.heartsNote;
  heartsBar.appendChild(hNote);

  infoCol.appendChild(heartsBar);
  top.append(portraitStage, infoCol);

  const mid = document.createElement('div');
  mid.className = 'dossier-mid';

  const statsCol = document.createElement('div');
  const statsHead = document.createElement('h4');
  statsHead.className = 'sub-heading';
  statsHead.textContent = 'Estadísticas Base (Repentance)';
  statsCol.appendChild(statsHead);

  const statDefs = [
    { label: 'Velocidad', val: char.stats.speed, max: 1.6, base: 1.0, fmt: v => v.toFixed(2) },
    { label: 'Lágrimas', val: char.stats.tears, max: 4.0, base: 2.73, fmt: v => v.toFixed(2) },
    { label: 'Daño', val: char.stats.damage, max: 6.0, base: 3.5, fmt: v => v.toFixed(2) },
    { label: 'Rango', val: char.stats.range, max: 8.5, base: 6.5, fmt: v => v.toFixed(2) },
    { label: 'Vel. Tiro', val: char.stats.shotSpeed, max: 1.6, base: 1.0, fmt: v => v.toFixed(2) },
    { label: 'Suerte', val: char.stats.luck, max: 3.0, base: 0, fmt: v => (v > 0 ? '+' : '') + v.toFixed(0), min: -2 }
  ];

  const statList = document.createElement('div');
  statList.className = 'stat-list';

  statDefs.forEach(s => {
    const min = s.min ?? 0;
    const pct = Math.max(8, Math.min(100, ((s.val - min) / (s.max - min)) * 100));
    const fillClass = s.val > s.base + 0.05 ? 'high' : (s.val < s.base - 0.05 ? 'low' : '');

    const row = document.createElement('div');
    row.className = 'stat-row';
    row.innerHTML = `
      <span class="stat-name">${s.label}</span>
      <div class="stat-track"><div class="stat-fill ${fillClass}" style="width:${pct}%"></div></div>
      <span class="stat-val">${s.fmt(s.val)}</span>
    `;
    statList.appendChild(row);
  });
  statsCol.appendChild(statList);

  const kitCol = document.createElement('div');
  kitCol.className = 'starting-kit';
  const kitHead = document.createElement('h4');
  kitHead.className = 'sub-heading';
  kitHead.textContent = 'Objetos Clave / Iniciales';
  kitCol.appendChild(kitHead);

  const kitList = document.createElement('div');
  kitList.className = 'kit-items';

  char.startingItems.forEach(itemId => {
    const found = ITEMS.find(it => it.id === itemId);
    if (!found) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kit-item-btn';
    btn.appendChild(createWikiImg(found.sprite, '', found.name, found.id));
    const txt = document.createElement('div');
    txt.innerHTML = `
      <span class="kit-item-title">${found.name} (#${found.id})</span>
      <span class="kit-item-sub">Clic para ver cómo funciona →</span>
    `;
    btn.appendChild(txt);
    btn.addEventListener('click', () => openItemModal(found));
    kitList.appendChild(btn);
  });
  kitCol.appendChild(kitList);

  mid.append(statsCol, kitCol);

  const tipsBox = document.createElement('div');
  tipsBox.className = 'char-tips-box';
  tipsBox.innerHTML = `
    <h4 class="sub-heading">Cómo jugar con ${char.name}</h4>
    <ul class="char-tips-list">
      ${char.tips.map(t => `<li>${t}</li>`).join('')}
    </ul>
  `;

  dossier.append(top, mid, tipsBox);
  resolveWikiElements(dossier);
}

let bestiaryCat = 'todos';

function renderBestiary() {
  const q = document.getElementById('bestiarySearch').value.trim().toLowerCase();
  const grid = document.getElementById('bestiaryGrid');
  const countEl = document.getElementById('bestiaryCount');

  const filtered = BESTIARY.filter(e => {
    const matchCat = bestiaryCat === 'todos' || e.cat === bestiaryCat;
    const matchText = !q ||
      e.name.toLowerCase().includes(q) ||
      e.floor.toLowerCase().includes(q) ||
      e.snippet.toLowerCase().includes(q) ||
      e.strategy.toLowerCase().includes(q);
    return matchCat && matchText;
  });

  countEl.textContent = `Mostrando ${filtered.length} de ${BESTIARY.length} criaturas registradas`;
  grid.innerHTML = '';

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="parchment empty-state">
        <h3>La habitación está vacía...</h3>
        <p>No encontramos ningún enemigo o jefe que coincida con "${q}". Prueba con otro nombre como Monstro, Bloat, Hush o Delirium.</p>
      </div>
    `;
    return;
  }

  filtered.forEach(enemy => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `enemy-card ${enemy.cat === 'final' ? 'is-final' : ''}`;

    const stage = document.createElement('div');
    stage.className = 'enemy-card-stage';
    stage.innerHTML = `
      <span class="enemy-cat-tag tag-${enemy.cat}">${enemy.catLabel}</span>
      <span class="enemy-hp-badge">${enemy.hp}</span>
    `;
    stage.appendChild(createWikiImg(enemy.sprite, '', enemy.name));

    const body = document.createElement('div');
    body.className = 'enemy-card-body';
    body.innerHTML = `
      <h3 class="enemy-name">${enemy.name}</h3>
      <div class="enemy-floor">${enemy.floor}</div>
      <p class="enemy-snippet">${enemy.snippet}</p>
      <div class="enemy-card-foot">
        <span>Peligro: ${enemy.threat}</span>
        <span>VER TÁCTICA →</span>
      </div>
    `;

    card.append(stage, body);
    card.addEventListener('click', () => openBestiaryModal(enemy));
    grid.appendChild(card);
  });

  resolveWikiElements(grid);
}

document.getElementById('bestiarySearch').addEventListener('input', renderBestiary);
document.querySelectorAll('#bestiaryTabs .filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#bestiaryTabs .filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    bestiaryCat = tab.dataset.cat;
    renderBestiary();
  });
});

let itemTypeFilter = 'todos';

function renderItems() {
  const rawQ = document.getElementById('itemSearch').value.trim().toLowerCase();
  const cleanIdQ = rawQ.replace(/^#/, '');
  const qualityFilter = document.getElementById('itemQualitySelect').value;
  const poolFilter = document.getElementById('itemPoolSelect').value;
  const grid = document.getElementById('itemsGrid');
  const countEl = document.getElementById('itemCount');

  const filtered = ITEMS.filter(item => {
    const matchType = itemTypeFilter === 'todos' || item.type === itemTypeFilter;
    const matchQuality = qualityFilter === 'todas' || String(item.quality) === qualityFilter;
    const matchPool = poolFilter === 'todos' || item.pools.includes(poolFilter);

    let matchQuery = true;
    if (rawQ) {
      const isNumeric = /^\d+$/.test(cleanIdQ);
      if (isNumeric) {
        matchQuery = String(item.id) === cleanIdQ || String(item.id).includes(cleanIdQ);
      } else {
        matchQuery =
          item.name.toLowerCase().includes(rawQ) ||
          item.esName.toLowerCase().includes(rawQ) ||
          item.quote.toLowerCase().includes(rawQ) ||
          item.desc.toLowerCase().includes(rawQ) ||
          String(item.id).includes(cleanIdQ);
      }
    }
    return matchType && matchQuality && matchPool && matchQuery;
  });

  countEl.textContent = `Mostrando ${filtered.length} de ${ITEMS.length} objetos icónicos`;
  grid.innerHTML = '';

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="parchment empty-state">
        <h3>Pedestal vacío...</h3>
        <p>No se encontró ningún objeto con "${rawQ}". Prueba buscar por ID como <strong>118</strong>, <strong>182</strong>, <strong>105</strong>, <strong>562</strong> o por nombre.</p>
      </div>
    `;
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `item-card ${item.quality === 4 ? 'q4' : ''}`;

    const topMeta = document.createElement('div');
    topMeta.className = 'item-top-meta';
    topMeta.innerHTML = `
      <span class="item-id-pill">ID #${item.id}</span>
      <span class="item-quality-badge q-badge-${item.quality}">Q${item.quality}</span>
    `;

    const pedestalWrap = document.createElement('div');
    pedestalWrap.className = 'item-pedestal-wrap';
    pedestalWrap.appendChild(createWikiImg(item.sprite, 'item-sprite-main', item.name, item.id));
    pedestalWrap.appendChild(createWikiImg('Item_Pedestal.png', 'item-pedestal-stone', 'Pedestal'));

    const title = document.createElement('h3');
    title.className = 'item-card-name';
    title.textContent = item.name;

    const quote = document.createElement('div');
    quote.className = 'item-card-quote';
    quote.textContent = `"${item.quote}"`;

    const tags = document.createElement('div');
    tags.className = 'item-card-tags';
    tags.innerHTML = `
      <span class="item-mini-tag">${item.type}${item.charge ? ' · ' + item.charge : ''}</span>
      <span class="item-mini-tag">${item.pools[0]}</span>
    `;

    card.append(topMeta, pedestalWrap, title, quote, tags);
    card.addEventListener('click', () => openItemModal(item));
    grid.appendChild(card);
  });

  resolveWikiElements(grid);
}

document.getElementById('itemSearch').addEventListener('input', renderItems);
document.getElementById('itemQualitySelect').addEventListener('change', renderItems);
document.getElementById('itemPoolSelect').addEventListener('change', renderItems);
document.querySelectorAll('#itemTypeTabs .filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#itemTypeTabs .filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    itemTypeFilter = tab.dataset.type;
    renderItems();
  });
});

const modalOverlay = document.getElementById('detailModal');
const modalContent = document.getElementById('modalContent');
const modalCloseBtn = document.getElementById('modalCloseBtn');

function openModal() {
  modalOverlay.classList.add('open');
  modalOverlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  modalOverlay.classList.remove('open');
  modalOverlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

modalCloseBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalOverlay.classList.contains('open')) closeModal();
});

function openBestiaryModal(enemy) {
  modalContent.innerHTML = '';

  const banner = document.createElement('div');
  banner.className = 'modal-vs-banner';

  const frame = document.createElement('div');
  frame.className = 'modal-sprite-frame';
  frame.appendChild(createWikiImg(enemy.sprite, 'main-sprite', enemy.name));

  const headInfo = document.createElement('div');
  headInfo.innerHTML = `
    <h3 class="modal-title">ISAAC VS. ${enemy.name.toUpperCase()}</h3>
    <div class="modal-subtitle">Zona: ${enemy.floor}</div>
    <div class="modal-pills">
      <span class="modal-pill">${enemy.catLabel}</span>
      <span class="modal-pill">Salud: ${enemy.hp}</span>
      <span class="modal-pill">Peligro: ${enemy.threat}</span>
    </div>
  `;
  banner.append(frame, headInfo);

  const body = document.createElement('div');
  body.className = 'modal-body';
  body.innerHTML = `
    <div class="modal-block">
      <h4>Comportamiento</h4>
      <p>${enemy.behavior}</p>
    </div>
    <div class="modal-block">
      <h4>Patrones de ataque</h4>
      <ul class="modal-list">
        ${enemy.patterns.map(p => `<li>${p}</li>`).join('')}
      </ul>
    </div>
    <div class="modal-block">
      <h4>Cómo derrotarlo sin recibir daño</h4>
      <p><strong>Estrategia clave:</strong> ${enemy.strategy}</p>
    </div>
  `;

  modalContent.append(banner, body);
  resolveWikiElements(modalContent);
  openModal();
}

function openItemModal(item) {
  modalContent.innerHTML = '';

  const banner = document.createElement('div');
  banner.className = 'modal-vs-banner';

  const frame = document.createElement('div');
  frame.className = 'modal-sprite-frame';
  const spriteImg = createWikiImg(item.sprite, 'main-sprite', item.name, item.id);
  spriteImg.style.maxWidth = '66px';
  spriteImg.style.maxHeight = '66px';
  spriteImg.style.animation = 'floatItem 2.2s ease-in-out infinite';
  const pedImg = createWikiImg('Item_Pedestal.png', '', 'Pedestal');
  pedImg.style.width = '68px';
  pedImg.style.height = '32px';
  pedImg.style.marginTop = '-8px';
  frame.append(spriteImg, pedImg);

  const headInfo = document.createElement('div');
  headInfo.innerHTML = `
    <h3 class="modal-title">${item.name}</h3>
    <div class="modal-subtitle">"${item.quote}" · (${item.esName})</div>
    <div class="modal-pills">
      <span class="modal-pill">ID Oficial: #${item.id}</span>
      <span class="modal-pill">Calidad ${item.quality} / 4</span>
      <span class="modal-pill">${item.type}${item.charge ? ' (' + item.charge + ')' : ''}</span>
    </div>
  `;
  banner.append(frame, headInfo);

  const body = document.createElement('div');
  body.className = 'modal-body';
  body.innerHTML = `
    <div class="modal-block">
      <h4>Efectos en Estadísticas</h4>
      <div class="stat-mods-wrap">
        ${item.stats.map(s => `<span class="stat-mod-chip mod-${s.kind}">${s.text}</span>`).join('')}
      </div>
    </div>
    <div class="modal-block">
      <h4>¿Cómo funciona?</h4>
      <p>${item.desc}</p>
    </div>
    <div class="modal-block">
      <h4>Sinergias Destacadas</h4>
      <p>${item.synergies}</p>
    </div>
    <div class="modal-block">
      <h4>Dónde encontrarlo (Pools) y Consejo</h4>
      <ul class="modal-list">
        <li><strong>Salas / Pools:</strong> ${item.pools.join(' · ')}</li>
        <li><strong>Consejo práctico:</strong> ${item.tip}</li>
      </ul>
    </div>
  `;

  modalContent.append(banner, body);
  resolveWikiElements(modalContent);
  openModal();
}

const navToggle = document.getElementById('navToggle');
const navLinks = document.getElementById('navLinks');
navToggle.addEventListener('click', () => navLinks.classList.toggle('open'));
navLinks.querySelectorAll('a').forEach(a => {
  a.addEventListener('click', () => navLinks.classList.remove('open'));
});

resolveWikiElements(document);
renderHeroPedestals();
renderCharacterRoster();
renderCharacterDossier(CHARACTERS[0]);
renderBestiary();
renderItems();
