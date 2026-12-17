/* ==========================================================================
   Youthseiko Shop — maquette statique
   Panier local, aucun paiement, aucune requête réseau.
   ========================================================================== */

(function () {
  "use strict";

  var FREE_SHIPPING = 60;
  var SHIPPING = 4.9;
  var STORAGE_KEY = "ys-shop-cart-v1";

  /* ------------------------------------------------------------------ */
  /* Catalogue (fictif)                                                 */
  /* ------------------------------------------------------------------ */

  var PRODUCTS = [
    {
      id: "tee-mirai",
      slug: "tee-mirai",
      name: "T-shirt « Première injection »",
      game: "MIRAI",
      gameKey: "mirai",
      type: "T-shirt coton bio",
      price: 29.9,
      badge: "Précommande",
      badgeTone: "",
      tint: "#ffe0ec",
      tag: "#ff3d8b",
      art: { shape: "tee", body: "#f4f0ff", img: "assets/img/project-mirai-600.webp" },
      sizes: ["S", "M", "L", "XL"],
      stock: "Précommande — expédition le 12 mars 2027",
      short: "Le tourbillon de Mirai imprimé en grand dos, marque rose au cœur.",
      details: {
        matiere: "100 % coton bio, impression sérigraphie 3 couleurs.",
        taille: "Coupe unisexe, taille normalement.",
        livraison: "Expédition suivie sous 3 à 5 jours ouvrés après la date de sortie.",
      },
    },
    {
      id: "poster-heart",
      slug: "poster-heart",
      name: "Poster A2 « Les EX de l’au-delà »",
      game: "HEART",
      gameKey: "heart",
      type: "Poster encadrable",
      price: 19.9,
      badge: "En stock",
      badgeTone: "badge--stock",
      tint: "#ffe6f0",
      tag: "#ff8fbf",
      art: { shape: "poster", body: "#fff8ef", img: "assets/img/project-heart-600.webp" },
      sizes: ["A2"],
      stock: "En stock — expédié sous 48 h",
      short: "L’illustration officielle des quatre héroïnes, papier mat 200 g.",
      details: {
        matiere: "Papier mat 200 g/m², encres pigmentaires.",
        taille: "A2 (42 × 59,4 cm). Cadre non inclus.",
        livraison: "Roulé dans un tube rigide, expédition suivie.",
      },
    },
    {
      id: "tote-babylone",
      slug: "tote-babylone",
      name: "Tote bag « Sortie inconnue »",
      game: "BABYLONE",
      gameKey: "babylone",
      type: "Sac en toile",
      price: 22.0,
      badge: "En stock",
      badgeTone: "badge--stock",
      tint: "#ddf4fe",
      tag: "#59c8f5",
      art: { shape: "tote", body: "#e9f9ff", motif: "cube" },
      sizes: ["Unique"],
      stock: "En stock — expédié sous 48 h",
      short: "Le cube impossible de BABYLONE, sérigraphié sur toile épaisse.",
      details: {
        matiere: "Toile de coton 280 g/m², anses renforcées.",
        taille: "38 × 42 cm, fond 10 cm.",
        livraison: "Expédition suivie sous 48 h.",
      },
    },
    {
      id: "mug-century",
      slug: "mug-century",
      name: "Mug « Take care of me »",
      game: "CENTURY",
      gameKey: "century",
      type: "Mug céramique",
      price: 16.0,
      badge: "Précommande",
      badgeTone: "",
      tint: "#fff0b8",
      tag: "#ffb020",
      art: { shape: "mug", body: "#fff6d8", motif: "sun" },
      sizes: ["33 cl"],
      stock: "Précommande — expédition le 12 mars 2027",
      short: "Un soleil un peu trop présent, pour les matins difficiles.",
      details: {
        matiere: "Céramique 33 cl, impression résistante au lave-vaisselle.",
        taille: "Diamètre 8 cm, hauteur 9,5 cm.",
        livraison: "Expédition suivie après la date de sortie.",
      },
    },
    {
      id: "stickers-yuki",
      slug: "stickers-yuki",
      name: "Pack de stickers « Yuki »",
      game: "YUKI",
      gameKey: "yuki",
      type: "6 stickers vinyle",
      price: 8.0,
      badge: "Nouveau",
      badgeTone: "badge--new",
      tint: "#e4deff",
      tag: "#7b5cff",
      art: { shape: "sticker", body: "#ffe3ef", img: "assets/img/chibi-wave.png", fit: "xMidYMid meet" },
      sizes: ["Pack de 6"],
      stock: "En stock — expédié sous 48 h",
      short: "Yuki en pause café, en pause tout court, et en pause qui juge.",
      details: {
        matiere: "Vinyle mat, découpe à la forme, résistant à l’eau.",
        taille: "Entre 5 et 8 cm selon le motif.",
        livraison: "Enveloppe suivie sous 48 h.",
      },
    },
    {
      id: "artbook-wave1",
      slug: "artbook-wave1",
      name: "Artbook « Wave One »",
      game: "STUDIO",
      gameKey: "studio",
      type: "Livre relié, 120 pages",
      price: 34.9,
      badge: "Précommande",
      badgeTone: "",
      tint: "#ffe8c7",
      tag: "#ff8a4c",
      art: { shape: "book", body: "#fffdf7", img: "assets/img/heroines-cover.webp" },
      sizes: ["Édition standard"],
      stock: "Précommande — expédition le 12 mars 2027",
      short: "Concept art, croquis et notes de la première salve du studio.",
      details: {
        matiere: "Couverture rigide, papier 150 g, 120 pages.",
        taille: "21 × 27 cm, édition française.",
        livraison: "Expédition suivie après la date de sortie.",
      },
    },
    {
      id: "porte-cle-milky-candy",
      slug: "porte-cle-milky-candy",
      name: "Porte-clé Milky-Candy — DON'T BLINK, DARLING",
      game: "DON'T BLINK, DARLING",
      gameKey: "dont-blink-darling",
      type: "Porte-clé acrylique",
      price: null,
      soon: true,
      badge: "Bientôt",
      badgeTone: "badge--soon",
      tint: "#fff7fb",
      tag: "#ff5c9a",
      art: { shape: "photo", img: "assets/img/keychain-milky-candy-1200.webp", fit: "xMidYMid meet" },
      alt: "Porte-clé Milky-Candy en forme de sachet de bonbons avec sakura",
      sizes: ["Taille unique"],
      stock: "Bientôt disponible — précommandes le 14 février 2027",
      short: "Un sachet de bonbons en acrylique transparent, rempli de sakura et de petits cœurs, avec mousqueton rose et breloque cœur.",
      details: {
        matiere: "Acrylique transparent imprimé, mousqueton métal rose, breloque cœur.",
        taille: "130 × 80 mm.",
        livraison: "Précommandes ouvertes le 14 février 2027. Expédition communiquée ultérieurement.",
        preorder: "Bientôt disponible. Les précommandes ouvrent le 14 février 2027, jour de la Saint-Valentin. Le prix sera annoncé avant l’ouverture.",
      },
    },
  ];

  var BY_SLUG = {};
  PRODUCTS.forEach(function (p) { BY_SLUG[p.slug] = p; });

  /* ------------------------------------------------------------------ */
  /* Visuels produits (SVG générés)                                     */
  /* ------------------------------------------------------------------ */

  var uid = 0;
  var INK = "#221d2e";

  var MOTIFS = {
    cube:
      '<g stroke="' + INK + '" stroke-width="3.4" stroke-linejoin="round">' +
      '<polygon points="50,14 82,31 50,48 18,31" fill="#ffffff"/>' +
      '<polygon points="18,31 50,48 50,86 18,69" fill="#e9f9ff"/>' +
      '<polygon points="82,31 50,48 50,86 82,69" fill="#c4edff"/>' +
      "</g>",
    sun:
      '<g stroke="' + INK + '" stroke-width="3.2" stroke-linecap="round">' +
      '<circle cx="50" cy="50" r="18" fill="#ffd84d"/>' +
      Array.apply(null, Array(8)).map(function (_, i) {
        var a = (i * Math.PI) / 4;
        var x1 = (50 + Math.cos(a) * 26).toFixed(1);
        var y1 = (50 + Math.sin(a) * 26).toFixed(1);
        var x2 = (50 + Math.cos(a) * 37).toFixed(1);
        var y2 = (50 + Math.sin(a) * 37).toFixed(1);
        return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
      }).join("") +
      "</g>",
  };

  function artNode(p, x, y, w, h, clipId, fit) {
    if (p.art.img) {
      return (
        '<image href="' + p.art.img + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
        '" preserveAspectRatio="' + (fit || "xMidYMid slice") + '"' +
        (clipId ? ' clip-path="url(#' + clipId + ')"' : "") + "/>"
      );
    }
    return (
      '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="0 0 100 100" ' +
      'preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + MOTIFS[p.art.motif] + "</svg>"
    );
  }

  function svgOpen(label) {
    return (
      '<svg viewBox="0 0 400 420" role="img" aria-label="' + label + '" ' +
      'xmlns="http://www.w3.org/2000/svg">'
    );
  }

  var SHAPES = {
    tee: function (p, label) {
      var id = "c" + (++uid);
      return (
        svgOpen(label) +
        '<defs><clipPath id="' + id + '"><rect x="146" y="126" width="108" height="126" rx="8"/></clipPath></defs>' +
        '<path d="M150 60 L104 80 L56 126 Q49 134 56 142 L96 192 L126 168 L126 372 Q126 382 136 382 L264 382 Q274 382 274 372 L274 168 L304 192 L344 142 Q351 134 344 126 L296 80 L250 60 Q230 96 200 96 Q170 96 150 60 Z" ' +
        'fill="' + p.art.body + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' +
        '<path d="M150 60 Q200 108 250 60" fill="none" stroke="' + INK + '" stroke-width="5"/>' +
        '<rect x="146" y="126" width="108" height="126" rx="8" fill="#ffffff"/>' +
        artNode(p, 146, 126, 108, 126, id) +
        "</svg>"
      );
    },
    poster: function (p, label) {
      var id = "c" + (++uid);
      return (
        svgOpen(label) +
        '<defs><clipPath id="' + id + '"><rect x="72" y="48" width="256" height="324"/></clipPath></defs>' +
        '<rect x="60" y="36" width="280" height="348" rx="5" fill="' + INK + '"/>' +
        '<rect x="72" y="48" width="256" height="324" fill="#fffdf8"/>' +
        artNode(p, 72, 48, 256, 324, id) +
        '<rect x="60" y="36" width="280" height="348" rx="5" fill="none" stroke="' + INK + '" stroke-width="5"/>' +
        "</svg>"
      );
    },
    tote: function (p, label) {
      return (
        svgOpen(label) +
        '<path d="M140 128 C140 66 260 66 260 128" fill="none" stroke="' + INK + '" stroke-width="13" stroke-linecap="round"/>' +
        '<rect x="78" y="120" width="244" height="244" rx="10" fill="' + p.art.body + '" stroke="' + INK + '" stroke-width="5"/>' +
        artNode(p, 128, 168, 144, 140) +
        "</svg>"
      );
    },
    mug: function (p, label) {
      return (
        svgOpen(label) +
        '<path d="M280 192 C340 192 340 292 280 292" fill="none" stroke="' + INK + '" stroke-width="16"/>' +
        '<path d="M104 150 L104 318 Q104 342 128 342 L256 342 Q280 342 280 318 L280 150" fill="' + p.art.body + '" stroke="' + INK + '" stroke-width="5"/>' +
        artNode(p, 136, 182, 112, 106) +
        '<ellipse cx="192" cy="150" rx="88" ry="20" fill="#fffdf8" stroke="' + INK + '" stroke-width="5"/>' +
        '<ellipse cx="192" cy="150" rx="64" ry="12" fill="#e9e2f5"/>' +
        "</svg>"
      );
    },
    sticker: function (p, label) {
      var id = "c" + (++uid);
      return (
        svgOpen(label) +
        '<defs><clipPath id="' + id + '"><circle cx="200" cy="200" r="116"/></clipPath></defs>' +
        '<circle cx="200" cy="200" r="126" fill="#fffdf8" stroke="' + INK + '" stroke-width="5"/>' +
        '<circle cx="200" cy="200" r="116" fill="' + p.art.body + '"/>' +
        artNode(p, 90, 90, 220, 220, id, "xMidYMid meet") +
        "</svg>"
      );
    },
    book: function (p, label) {
      var id = "c" + (++uid);
      return (
        svgOpen(label) +
        '<defs><clipPath id="' + id + '"><rect x="132" y="86" width="150" height="196" rx="4"/></clipPath></defs>' +
        '<rect x="92" y="56" width="220" height="312" rx="6" fill="' + p.art.body + '" stroke="' + INK + '" stroke-width="5"/>' +
        '<rect x="92" y="56" width="30" height="312" fill="' + INK + '" opacity="0.10"/>' +
        '<line x1="122" y1="56" x2="122" y2="368" stroke="' + INK + '" stroke-width="4"/>' +
        '<rect x="132" y="86" width="150" height="196" rx="4" fill="#ffffff"/>' +
        artNode(p, 132, 86, 150, 196, id, p.art.fit || "xMidYMid slice") +
        '<text x="207" y="318" text-anchor="middle" font-family="M PLUS Rounded 1c, Nunito, sans-serif" font-size="19" font-weight="800" fill="' + INK + '">WAVE ONE</text>' +
        '<text x="207" y="340" text-anchor="middle" font-family="Nunito, sans-serif" font-size="11" font-weight="700" letter-spacing="2" fill="' + INK + '" opacity="0.65">YOUTHSEIKO</text>' +
        "</svg>"
      );
    },
  };

  function mock(p) {
    if (p.art && p.art.shape === "photo" && p.art.img) {
      return '<img class="product-photo" src="' + p.art.img + '" alt="' + String(p.alt || p.name).replace(/"/g, "&quot;") + '" loading="lazy">';
    }
    var shape = SHAPES[p.art.shape] || SHAPES.poster;
    return shape(p, p.name);
  }

  function printShot(p) {
    var id = "c" + (++uid);
    return (
      svgOpen("Motif imprimé — " + p.name) +
      '<defs><clipPath id="' + id + '"><rect x="56" y="46" width="288" height="328" rx="6"/></clipPath></defs>' +
      '<rect x="44" y="34" width="312" height="352" rx="8" fill="' + INK + '"/>' +
      '<rect x="56" y="46" width="288" height="328" rx="6" fill="' + p.tint + '"/>' +
      artNode(p, 56, 46, 288, 328, id, p.art.fit || "xMidYMid slice") +
      "</svg>"
    );
  }

  function boxShot(p) {
    return (
      svgOpen("Colis Youthseiko — " + p.name) +
      '<rect x="70" y="116" width="260" height="212" rx="6" fill="#e9d6bd" stroke="' + INK + '" stroke-width="5"/>' +
      '<rect x="70" y="116" width="260" height="34" fill="#dcc3a4" stroke="' + INK + '" stroke-width="5"/>' +
      '<path d="M70 150 L330 150" stroke="' + INK + '" stroke-width="3" opacity="0.4"/>' +
      '<rect x="176" y="116" width="48" height="212" fill="#ffd7a8" opacity="0.75"/>' +
      '<path d="M176 116 L224 116 L224 328 L176 328 Z" fill="none" stroke="' + INK + '" stroke-width="2" opacity="0.35"/>' +
      '<circle cx="200" cy="252" r="52" fill="#fff8ef" stroke="' + INK + '" stroke-width="5"/>' +
      '<circle cx="200" cy="252" r="42" fill="' + p.tint + '"/>' +
      artNode(p, 164, 216, 72, 72, null, "xMidYMid meet") +
      '<text x="200" y="86" text-anchor="middle" font-family="M PLUS Rounded 1c, Nunito, sans-serif" font-size="18" font-weight="800" fill="' + INK + '">YOUTHSEIKO ✦</text>' +
      "</svg>"
    );
  }

  function thumbFor(p) {
    return mock(p);
  }

  /* ------------------------------------------------------------------ */
  /* Formatage et panier                                                */
  /* ------------------------------------------------------------------ */

  function money(n) {
    return n.toFixed(2).replace(".", ",") + " €";
  }

  // Typographie française : évite un « » orphelin en fin de ligne.
  function typo(value) {
    return String(value).replace(/ ([»!?:;])/g, "\u00A0$1").replace(/« /g, "«\u00A0");
  }

  /* ------------------------------------------------------------------ */
  /* Étoiles décoratives                                                */
  /* ------------------------------------------------------------------ */

  var STAR_PATH = "M50 1Q55.4 44.6 99 50Q55.4 55.4 50 99Q44.6 55.4 1 50Q44.6 44.6 50 1Z";

  function sparkSVG(outline) {
    return (
      '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="' + STAR_PATH + '" ' +
      (outline ? 'fill="none" stroke="currentColor" stroke-width="4"' : 'fill="currentColor"') +
      "/></svg>"
    );
  }

  function sparkHTML(p) {
    return (
      '<span class="spark" style="--x:' + p.x + "%;--y:" + p.y + "%;--s:" + p.s + "px;--d:" + p.d +
      "s;--delay:" + p.delay + "s;--o:" + p.o + '"' + (p.rev ? ' data-rev="1"' : "") + ">" +
      sparkSVG(p.line) + "</span>"
    );
  }

  var AMBIENT_SPARKS = [
    { x: 4.5, y: 17, s: 54, o: 0.5, d: 46, delay: -8 },
    { x: 91, y: 22, s: 28, o: 0.5, d: 30, delay: -3, line: true },
    { x: 95.2, y: 40, s: 38, o: 0.42, d: 52, delay: -20 },
    { x: 2, y: 64, s: 26, o: 0.5, d: 34, delay: -12, line: true },
    { x: 94.8, y: 86, s: 44, o: 0.42, d: 44, delay: -5 },
    { x: 7, y: 88, s: 30, o: 0.48, d: 26, delay: -17, rev: true },
    { x: 55, y: 93, s: 18, o: 0.4, d: 22, delay: -9 },
    { x: 75, y: 96, s: 22, o: 0.42, d: 38, delay: -14, rev: true },
    { x: 2, y: 40, s: 16, o: 0.4, d: 20, delay: -6, line: true },
  ];

  var FIELD_SPARKS = [
    { x: 90, y: 14, s: 40, o: 0.3, d: 34, delay: -6 },
    { x: 5, y: 62, s: 26, o: 0.32, d: 28, delay: -15, line: true },
    { x: 70, y: 78, s: 18, o: 0.26, d: 22, delay: -9 },
    { x: 33, y: 6, s: 14, o: 0.24, d: 26, delay: -3, line: true },
  ];

  function renderSparks() {
    document.querySelectorAll("[data-spark-layer]").forEach(function (layer) {
      layer.innerHTML = AMBIENT_SPARKS.map(sparkHTML).join("");
    });
    document.querySelectorAll("[data-sparks]").forEach(function (field, index) {
      var count = Math.max(1, Math.min(4, parseInt(field.getAttribute("data-sparks"), 10) || 3));
      var offset = (index * 2) % FIELD_SPARKS.length;
      var list = [];
      for (var i = 0; i < count; i += 1) list.push(FIELD_SPARKS[(offset + i) % FIELD_SPARKS.length]);
      field.innerHTML = list.map(sparkHTML).join("");
    });
  }

  function readCart() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(function (line) {
        return line && BY_SLUG[line.slug] && line.qty > 0;
      }).map(function (line) {
        return { slug: line.slug, size: String(line.size || ""), qty: Math.min(99, Math.max(1, line.qty | 0)) };
      });
    } catch (e) {
      return [];
    }
  }

  var cart = readCart();

  function saveCart() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch (e) { /* stockage bloqué : panier en mémoire */ }
  }

  function cartCount() {
    return cart.reduce(function (n, l) { return n + l.qty; }, 0);
  }

  function cartSubtotal() {
    return cart.reduce(function (n, l) {
      var p = BY_SLUG[l.slug];
      return n + (p && p.price != null ? p.price * l.qty : 0);
    }, 0);
  }

  function cartShipping() {
    var sub = cartSubtotal();
    if (!sub) return 0;
    return sub >= FREE_SHIPPING ? 0 : SHIPPING;
  }

  function addToCart(slug, size, qty) {
    var p = BY_SLUG[slug];
    if (!p) return;
    if (p.soon || p.price == null) { toast("Bientôt disponible — précommandes le 14 février 2027"); return; }
    qty = Math.max(1, qty | 0);
    size = size || p.sizes[0];
    var line = cart.find(function (l) { return l.slug === slug && l.size === size; });
    if (line) line.qty = Math.min(99, line.qty + qty);
    else cart.push({ slug: slug, size: size, qty: qty });
    saveCart();
    renderAll();
    toast(p.name + " ajouté au panier");
  }

  function setQty(slug, size, qty) {
    var line = cart.find(function (l) { return l.slug === slug && l.size === size; });
    if (!line) return;
    if (qty <= 0) cart = cart.filter(function (l) { return l !== line; });
    else line.qty = Math.min(99, qty);
    saveCart();
    renderAll();
  }

  function removeLine(slug, size) {
    cart = cart.filter(function (l) { return !(l.slug === slug && l.size === size); });
    saveCart();
    renderAll();
  }

  /* ------------------------------------------------------------------ */
  /* Rendu cartes                                                       */
  /* ------------------------------------------------------------------ */

  function badgeHTML(p) {
    if (!p.badge) return "";
    return '<span class="badge ' + (p.badgeTone || "") + '">' + p.badge + "</span>";
  }

  function cardHTML(p) {
    return (
      '<article class="card" data-game="' + p.gameKey + '">' +
      '<div class="card-media" style="--tint:' + p.tint + '">' +
      badgeHTML(p) +
      mock(p) +
      "</div>" +
      '<div class="card-body">' +
      '<span class="game-tag" style="--tag:' + p.tag + '">' + p.game + "</span>" +
      '<h3 class="card-name"><a href="produit.html?p=' + p.slug + '">' + typo(p.name) + "</a></h3>" +
      '<span class="card-type">' + p.type + "</span>" +
      '<div class="card-foot">' +
      '<span class="price">' + (p.price == null ? "Prix à venir" : money(p.price)) + "</span>" +
      (p.soon
        ? '<button class="btn-add" type="button" disabled aria-disabled="true">Bientôt</button>'
        : '<button class="btn-add" type="button" data-add="' + p.slug + '" aria-label="Ajouter ' + typo(p.name) + ' au panier">Ajouter</button>') +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function renderCollage() {
    document.querySelectorAll("[data-mock]").forEach(function (el) {
      var p = BY_SLUG[el.getAttribute("data-mock")];
      if (!p) return;
      var tag = el.querySelector(".tagline");
      el.innerHTML = mock(p) + (tag ? tag.outerHTML : "");
    });
  }

  function renderGrids() {
    document.querySelectorAll("[data-grid]").forEach(function (grid) {
      var limit = parseInt(grid.getAttribute("data-limit"), 10) || PRODUCTS.length;
      var game = grid.getAttribute("data-game") || "";
      var list = PRODUCTS.filter(function (p) { return !game || p.gameKey === game; }).slice(0, limit);
      if (!game) {
        // Mise en avant : bientôt, précommandes, puis stock.
        var rank = function (item) { return item.soon ? 0 : item.badge === "Précommande" ? 1 : 2; };
        list = PRODUCTS.slice().sort(function (a, b) { return rank(a) - rank(b); }).slice(0, limit);
      }
      grid.innerHTML = list.map(cardHTML).join("");
    });
  }

  /* ------------------------------------------------------------------ */
  /* Panier UI                                                          */
  /* ------------------------------------------------------------------ */

  function cartRowHTML(line, index) {
    var p = BY_SLUG[line.slug];
    return (
      '<div class="cart-row">' +
      '<div class="cart-thumb" style="--tint:' + p.tint + '">' + thumbFor(p) + "</div>" +
      '<div class="cart-info">' +
      "<b>" + typo(p.name) + "</b>" +
      "<span>" + p.game + (p.sizes.length > 1 ? " · Taille " + line.size : "") + "</span>" +
      '<div class="qty">' +
      '<button type="button" data-qty="' + index + '" data-delta="-1" aria-label="Réduire la quantité">−</button>' +
      "<span>" + line.qty + "</span>" +
      '<button type="button" data-qty="' + index + '" data-delta="1" aria-label="Augmenter la quantité">+</button>' +
      "</div>" +
      "</div>" +
      '<div class="cart-side">' +
      '<span class="price">' + (p.price == null ? "Prix à venir" : money(p.price * line.qty)) + "</span>" +
      '<button class="remove" type="button" data-remove="' + index + '">Retirer</button>' +
      "</div>" +
      "</div>"
    );
  }

  function renderDrawer() {
    var list = document.getElementById("cart-items");
    var foot = document.getElementById("cart-foot");
    if (!list) return;

    if (!cart.length) {
      list.innerHTML =
        '<div class="cart-empty">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 6h15l-1.6 8.4a2 2 0 0 1-2 1.6H9.2a2 2 0 0 1-2-1.6L6 6Z"/><path d="M6 6 5 3H2"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>' +
        "<p><strong>Ton panier est vide.</strong><br>Les objets n’attendent que toi.</p>" +
        "</div>";
      if (foot) foot.hidden = true;
      return;
    }
    if (foot) foot.hidden = false;
    list.innerHTML = cart.map(cartRowHTML).join("");

    var sub = cartSubtotal();
    var remaining = Math.max(0, FREE_SHIPPING - sub);
    var pct = Math.min(100, (sub / FREE_SHIPPING) * 100);
    var meter = document.getElementById("ship-meter-text");
    var bar = document.getElementById("ship-meter-bar");
    var total = document.getElementById("cart-total");
    if (meter) {
      meter.textContent = remaining > 0
        ? "Plus que " + money(remaining) + " d’achat pour la livraison offerte"
        : "Livraison offerte 🎉";
    }
    if (bar) bar.style.width = pct + "%";
    if (total) total.textContent = money(sub + cartShipping());
  }

  function renderCounts() {
    var n = cartCount();
    document.querySelectorAll("[data-cart-count]").forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0;
    });
    document.querySelectorAll("[data-cart-label]").forEach(function (el) {
      el.setAttribute("aria-label", "Ouvrir le panier, " + n + " article" + (n > 1 ? "s" : ""));
    });
  }

  /* ------------------------------------------------------------------ */
  /* Page produit                                                       */
  /* ------------------------------------------------------------------ */

  function renderProductPage() {
    var mount = document.getElementById("pdp");
    if (!mount) return;

    var params = new URLSearchParams(location.search);
    var p = BY_SLUG[params.get("p")] || PRODUCTS[0];
    document.title = p.name + " — Youthseiko Shop";
    var crumb = document.getElementById("pdp-crumb");
    if (crumb) crumb.textContent = p.name;

    mount.innerHTML =
      '<div class="pdp-media">' +
      '<div class="gallery-main" id="gallery-main" style="--tint:' + p.tint + '">' + mock(p) + "</div>" +
      '<div class="gallery-thumbs" role="group" aria-label="Aperçus du produit">' +
      '<button type="button" data-view="main" aria-pressed="true" style="--tint:' + p.tint + '">' + mock(p) + "</button>" +
      '<button type="button" data-view="print" aria-pressed="false" style="--tint:' + p.tint + '">' + printShot(p) + "</button>" +
      '<button type="button" data-view="box" aria-pressed="false" style="--tint:' + p.tint + '">' + boxShot(p) + "</button>" +
      "</div>" +
      "</div>" +
      '<div class="pdp-info">' +
      '<span class="game-tag" style="--tag:' + p.tag + '">' + p.game + " · " + p.type + "</span>" +
      "<h1>" + typo(p.name) + "</h1>" +
      '<div class="pdp-price"><span class="price">' + (p.price == null ? "Prix à venir" : money(p.price)) + '</span><span class="tax">' + (p.soon ? "Précommandes le 14 février 2027" : "TVA incluse, hors livraison") + "</span></div>" +
      '<p class="pdp-desc">' + p.short + "</p>" +
      (p.sizes.length > 1
        ? '<div class="option-block"><span class="option-label">Taille</span><div class="chips" role="group" aria-label="Taille">' +
          p.sizes.map(function (s, i) {
            return '<button class="chip" type="button" data-size="' + s + '" aria-pressed="' + (i === 0) + '">' + s + "</button>";
          }).join("") + "</div></div>"
        : "") +
      '<div class="stock-line"><span class="stock-dot ' + (p.soon ? "stock-dot--soon" : p.badge === "Précommande" ? "stock-dot--pre" : "") + '"></span>' + p.stock + "</div>" +
      (p.soon
        ? '<div class="buy-row"><button class="btn btn--primary btn--block" type="button" disabled>Bientôt disponible</button></div>'
        : '<div class="buy-row">' +
          '<div class="qty qty--lg">' +
          '<button type="button" id="qty-minus" aria-label="Réduire la quantité">−</button>' +
          '<span id="pdp-qty" aria-live="polite">1</span>' +
          '<button type="button" id="qty-plus" aria-label="Augmenter la quantité">+</button>' +
          "</div>" +
          '<button class="btn btn--primary" type="button" id="add-main">Ajouter au panier</button>' +
          "</div>") +
      '<div class="accordion">' +
      "<details open><summary>Matière et impression</summary><p>" + p.details.matiere + "</p></details>" +
      "<details><summary>Dimensions</summary><p>" + p.details.taille + "</p></details>" +
      "<details><summary>Livraison et retours</summary><p>" + p.details.livraison + " Retours acceptés sous 14 jours après réception.</p></details>" +
      "<details><summary>Précommande</summary><p>" + (p.details.preorder || "Une précommande est débitée immédiatement et reste annulable jusqu’à l’expédition. Un email confirme la date de sortie.") + "</p></details>" +
      "</div>" +
      "</div>";

    var qty = 1;
    var size = p.sizes[0];
    var qtyEl = document.getElementById("pdp-qty");
    var qtyMinus = document.getElementById("qty-minus");
    var qtyPlus = document.getElementById("qty-plus");
    if (qtyMinus) qtyMinus.addEventListener("click", function () {
      qty = Math.max(1, qty - 1); qtyEl.textContent = qty;
    });
    if (qtyPlus) qtyPlus.addEventListener("click", function () {
      qty = Math.min(10, qty + 1); qtyEl.textContent = qty;
    });
    document.querySelectorAll("[data-size]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        size = btn.getAttribute("data-size");
        document.querySelectorAll("[data-size]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === btn));
        });
      });
    });
    var addMain = document.getElementById("add-main");
    if (addMain) addMain.addEventListener("click", function () {
      addToCart(p.slug, size, qty);
    });

    var views = { main: mock(p), print: printShot(p), box: boxShot(p) };
    var main = document.getElementById("gallery-main");
    document.querySelectorAll("[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var view = btn.getAttribute("data-view");
        main.innerHTML = views[view];
        document.querySelectorAll("[data-view]").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b === btn));
        });
      });
    });

    var related = document.getElementById("related");
    if (related) {
      related.innerHTML = PRODUCTS.filter(function (x) { return x.slug !== p.slug; })
        .slice(0, 3).map(cardHTML).join("");
    }
  }

  /* ------------------------------------------------------------------ */
  /* Page panier                                                        */
  /* ------------------------------------------------------------------ */

  function renderCartPage() {
    var list = document.getElementById("cart-page-list");
    if (!list) return;
    var summary = document.getElementById("cart-page-summary");

    if (!cart.length) {
      list.innerHTML =
        '<div class="cart-empty" style="background:#fff;border:2px solid #221d2e;border-radius:18px">' +
        "<p><strong>Ton panier est vide.</strong></p>" +
        '<p style="margin-top:8px"><a class="btn btn--primary" href="index.html#nouveautes">Voir les nouveautés</a></p>' +
        "</div>";
      if (summary) summary.innerHTML = "";
      return;
    }

    list.innerHTML = cart.map(cartRowHTML).join("");
    var sub = cartSubtotal();
    var ship = cartShipping();
    var remaining = Math.max(0, FREE_SHIPPING - sub);
    summary.innerHTML =
      "<h2>Récapitulatif</h2>" +
      '<div class="summary-row"><span>Sous-total</span><b>' + money(sub) + "</b></div>" +
      '<div class="summary-row"><span>Livraison</span><b>' + (ship === 0 ? "Offerte" : money(ship)) + "</b></div>" +
      (remaining > 0
        ? '<div class="ship-meter" style="margin-top:12px"><p>Plus que ' + money(remaining) + " d’achat pour la livraison offerte</p>" +
          '<div class="meter"><i style="width:' + Math.min(100, (sub / FREE_SHIPPING) * 100) + '%"></i></div></div>'
        : "") +
      '<div class="summary-row summary-row--total"><span>Total</span><b>' + money(sub + ship) + "</b></div>" +
      '<button class="btn btn--primary btn--block" type="button" id="checkout-open">Passer commande</button>' +
      '<p class="cart-note">Maquette : le paiement Stripe s’ouvrirait à cette étape.</p>';

    var open = document.getElementById("checkout-open");
    if (open) open.addEventListener("click", openCheckout);
  }

  /* ------------------------------------------------------------------ */
  /* Checkout de démonstration                                          */
  /* ------------------------------------------------------------------ */

  function openCheckout() {
    var dialog = document.getElementById("checkout-dialog");
    if (!dialog) return;
    if (dialog.open) return;
    dialog.showModal();
  }

  function bindCheckout() {
    var dialog = document.getElementById("checkout-dialog");
    if (!dialog) return;

    dialog.querySelectorAll("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () { dialog.close(); });
    });

    var form = dialog.querySelector("form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(form);
      var email = String(data.get("email") || "ton adresse");
      var first = String(data.get("first") || "").trim();
      var total = cartSubtotal() + cartShipping();
      var hasPreorder = cart.some(function (l) { return BY_SLUG[l.slug].badge === "Précommande"; });
      var orderNo = "YS-" + new Date().getFullYear() + "-" + String(Math.floor(1000 + Math.random() * 9000));
      var safeEmail = email.replace(/[<>&"]/g, "");
      var safeFirst = first.replace(/[<>&"]/g, "");

      dialog.querySelector(".sheet-inner").innerHTML =
        '<div class="confirm">' +
        '<div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="#221d2e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></div>' +
        "<h2>Commande confirmée" + (safeFirst ? ", " + safeFirst : "") + " !</h2>" +
        "<p>Ceci est une simulation : aucun paiement n’a été effectué.</p>" +
        '<span class="order-no">' + orderNo + "</span>" +
        '<div class="mail-timeline">' +
        "<div><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#221d2e\" stroke-width=\"1.8\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/></svg><span><b>Maintenant</b><br>Confirmation envoyée à " + safeEmail + " — " + money(total) + ".</span></div>" +
        "<div><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#221d2e\" stroke-width=\"1.8\" aria-hidden=\"true\"><path d=\"M12 2v20M2 12h20\"/></svg><span><b>Préparation</b><br>" + (hasPreorder ? "Précommande : un rappel avec la date de sortie serait envoyé." : "Colis préparé sous 48 h, email de suivi à l’expédition.") + "</span></div>" +
        "<div><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#221d2e\" stroke-width=\"1.8\" aria-hidden=\"true\"><path d=\"m3 7 9-4 9 4v10l-9 4-9-4Z\"/><path d=\"m3 7 9 4 9-4M12 11v10\"/></svg><span><b>Expédition</b><br>Numéro de suivi et facture PDF envoyés par email.</span></div>" +
        "</div>" +
        '<button class="btn btn--dark" type="button" data-close-final>Continuer la visite</button>' +
        '<p class="cart-note">Dans la vraie boutique : Stripe Checkout, webhook signé, stock décrémenté, email Brevo.</p>' +
        "</div>";

      dialog.querySelectorAll("[data-close-final]").forEach(function (btn) {
        btn.addEventListener("click", function () { dialog.close(); });
      });

      // Une vraie commande viderait le panier ; la maquette fait pareil.
      cart = [];
      saveCart();
      renderAll();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Toast                                                              */
  /* ------------------------------------------------------------------ */

  var toastTimer = null;
  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.querySelector("span").textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  /* ------------------------------------------------------------------ */
  /* Interactions globales                                              */
  /* ------------------------------------------------------------------ */

  function bindGlobal() {
    document.addEventListener("click", function (event) {
      var add = event.target.closest("[data-add]");
      if (add) {
        event.preventDefault();
        addToCart(add.getAttribute("data-add"));
        return;
      }
      var qty = event.target.closest("[data-qty]");
      if (qty) {
        event.preventDefault();
        var i = parseInt(qty.getAttribute("data-qty"), 10);
        var delta = parseInt(qty.getAttribute("data-delta"), 10);
        if (cart[i]) setQty(cart[i].slug, cart[i].size, cart[i].qty + delta);
        return;
      }
      var rem = event.target.closest("[data-remove]");
      if (rem) {
        event.preventDefault();
        var j = parseInt(rem.getAttribute("data-remove"), 10);
        if (cart[j]) removeLine(cart[j].slug, cart[j].size);
        return;
      }
      var open = event.target.closest("[data-open-cart]");
      if (open) {
        event.preventDefault();
        var dialog = document.getElementById("cart-dialog");
        if (dialog && !dialog.open) dialog.showModal();
      }
    });

    document.querySelectorAll("[data-close-cart]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var dialog = document.getElementById("cart-dialog");
        if (dialog) dialog.close();
      });
    });

    document.querySelectorAll("[data-open-cart]").forEach(function (btn) {
      btn.addEventListener("click", function (event) {
        event.preventDefault();
        var dialog = document.getElementById("cart-dialog");
        if (dialog && !dialog.open) dialog.showModal();
      });
    });

    document.querySelectorAll("[data-demo-form]").forEach(function (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        toast("Inscription simulée — rien n’a été enregistré.");
        form.reset();
      });
    });

    var year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
  }

  function renderAll() {
    renderCounts();
    renderDrawer();
    renderCartPage();
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (document.body.hasAttribute("data-clear-cart")) {
      cart = [];
      saveCart();
    }
    renderSparks();
    renderCollage();
    renderGrids();
    renderProductPage();
    bindGlobal();
    bindCheckout();
    renderAll();
    // Rendu initial des cartes dépendantes du panier sur la page produit.
    if (document.getElementById("pdp")) renderCounts();
  });
})();
