// Pinelands Resort Digital Archive — Interactive Logic

const LANDMARKS = [
  {
    id: 1,
    x: 65,
    y: 28,
    camPreset: "lodge",
    title: "The Main Lodge (Former Belmont House)",
    era: "1902 · 1941 Merger",
    catalogId: "PIN-LOC-01",
    summary:
      "The iconic white wooden lodge with four mansard-roofed towers, roof dormers, yellow entrance awning, and enclosed wraparound veranda overlooking the sweeping front lawn. Originally Belmont House (1902), merged with Pinelands House in 1941.",
    quote:
      "3D Model Basis: Positioned up the upper lawn (z = -28) from the aerial brochure spread, with tower/dormer proportions matched from pinelands-main-lodge.jpg.",
  },
  {
    id: 2,
    x: 13,
    y: 78,
    camPreset: "dock",
    title: "The Steamship & Boat Dock",
    era: "1906–2004",
    catalogId: "PIN-LOC-02",
    summary:
      "Weathered wooden T-dock jutting into Pinelands Bay beside Lakeview Boathouse (#2), equipped with moored runabouts on both sides and the white X-braced diving tower at the end.",
    quote:
      "3D Model Basis: Tower geometry, dual boat slips, and plank deck reconstructed directly from fb-22-dock-motorboats-tower.jpg and the aerial spread.",
  },
  {
    id: 3,
    x: 34,
    y: 58,
    camPreset: "aerial",
    title: "Pinelands Bay Sandy Beach",
    era: "Natural Shoreline",
    catalogId: "PIN-LOC-03",
    summary:
      "A thin crescent of golden-white sand and shallow tea-amber Lake Joseph water sheltered by white pines and specimen shade trees.",
    quote:
      "3D Model Basis: Shoreline curve calibrated from Google Maps satellite imagery (pinelands-bay-satellite.jpg) and shallow water tones from ig-pinelands-sailboat.jpg.",
  },
  {
    id: 4,
    x: 52,
    y: 38,
    camPreset: "aerial",
    title: "Clay Tennis Court & Central Lawns",
    era: "1940s–1990s",
    catalogId: "PIN-LOC-04",
    summary:
      "Directly in front-left of the Main Lodge sat the reddish-tan Barco Dust clay tennis court (#15), flanked by the volleyball court (#16), whirlpool spa (#17), and open lawn view corridor.",
    quote:
      "3D Model Basis: Court placement, diagonal footpath, and mid-right pine grove aligned from the aerial brochure photograph.",
  },
  {
    id: 5,
    x: 82,
    y: 41,
    camPreset: "terraces",
    title: "Belmont & Hillside Terraces",
    era: "1970s–1990s",
    catalogId: "PIN-LOC-05",
    summary:
      "Sweeping diagonally beside the Main Lodge's east wing stood single-storey red-roofed Belmont Terrace (#22) in front and two-storey dark-timber Hillside Terrace (#20) & Treetops (#21) upslope behind.",
    quote:
      "3D Model Basis: -29° sweep and two-tier dark/cedar elevations matched from the 6-panel postcard and 27-point illustrated map.",
  },
  {
    id: 6,
    x: 88,
    y: 13,
    camPreset: "pool",
    title: "Outdoor Pool & Upper Tennis Courts",
    era: "Mid–Late 20th Century",
    catalogId: "PIN-LOC-06",
    summary:
      "High on the sunny northwest clearing sat the kidney-shaped Heated Outdoor Pool (#9) and Asphalt Tennis Courts (#8), tucked below Magnolia (#10) and Honeysuckle (#11) cottages.",
    quote:
      "3D Model Basis: Kidney pool silhouette and upper-left clearing positions reconstructed from the aerial brochure top-left inset and 27-point map.",
  },
];

const TIMELINE_EVENTS = [
  {
    year: "1902–1904",
    era: "origins",
    title: "Belmont House & W.H. Fairhall's Site Selection",
    body: "Belmont House was established on the shores of Cox Bay, Lake Joseph in 1902. Resort literature notes that in 1904, sawmill owner W.H. Fairhall carefully chose the tranquil pine-sheltered site for his home, seeking both accessibility and Muskoka's natural beauty.",
  },
  {
    year: "1906",
    era: "origins",
    title: "Pinelands House Founded by J.H. Jones",
    body: "J.H. Jones opened Pinelands House on the neighbouring Lake Joseph property. Early Pinelands Hotel operations even manufactured their own bottled maple syrup for guests—an artifact preserved by the Muskoka Lakes Museum.",
  },
  {
    year: "1914–1930s",
    era: "origins",
    title: "The Steamship & Guest Register Era",
    body: "Vacationers from Toronto travelled north by train to Gravenhurst and boarded Muskoka steamships directly to the resort dock. The surviving Pinelands guest register (1910s–1960s) records early arrivals such as Mr. and Mrs. E. Hadley on July 31, 1914.",
  },
  {
    year: "1941–1942",
    era: "origins",
    title: "The Jones Brothers Merger (Bel-Pines)",
    body: "Brothers Clarence and Bert Jones (a member of the Ancient Order of Foresters, Court No. 1735) purchased both Pinelands House and Belmont House in 1941, uniting them into a single grand resort known variously as Bel-Pines Lodges, Pinelands Lodge, and Pinelands Resort.",
  },
  {
    year: "1950s–1980s",
    era: "golden",
    title: "American-Plan Summers & Student Staff",
    body: "Pinelands became a quintessential Old Muskoka family destination. Each summer, university and high school students lived on-site as dining room waiters, kitchen crew, and camp counselors—hosting evening dances, talent shows, and grand buffet dinners.",
  },
  {
    year: "1980s–1990s",
    era: "golden",
    title: "Seminars, Conferences & Resorts Ontario Era",
    body: "Operating from R.R. 3, Port Carling (P0B 1J0) and carrying the Tourism Ontario Recommended seal, Pinelands expanded into spring and fall conferences while adding modern lakeside terrace suites alongside the historic wooden lodge.",
  },
  {
    year: "2004–2007",
    era: "closure",
    title: "Closure, Contents Auction & Demolition",
    body: "Facing rising Muskoka property taxes and development pressures that claimed many historic wooden resorts, Pinelands closed around 2004. An auction of resort contents was held in 2007, and the historic lodge buildings were demolished to make way for The Muskokan Resort Club.",
  },
  {
    year: "July 2019",
    era: "closure",
    title: "Loss of the Final Circular Theatre Remnant",
    body: "A circular theatre and dance hall building that had survived on the property for over a decade after the resort's closure was destroyed by fire in July 2019, marking the end of the last standing structure.",
  },
];

const VAULT_ITEMS = [
  {
    id: "fb-dock-tower",
    category: "waterfront",
    catalogId: "PIN-DOCK-1970s",
    modelRole: "3D Data: Dock white X-braced diving tower & dual boat slips",
    camPreset: "dock",
    title: "On the Wooden Dock: Diving Tower & Motorboats",
    image: "images/fb/fb-22-dock-motorboats-tower.jpg",
    description:
      "Ground-level photograph standing on the weathered timber planks of the Pinelands dock (shared by Lynda Sullivan Ord Malo, Pinelands Facebook group), showing motorboats moored on both sides and the signature white X-braced diving tower at the end.",
    quote:
      "Close-up view of the wooden dock planking, moored runabouts, and white diving tower.",
  },
  {
    id: "fb-dock-collage",
    category: "waterfront",
    catalogId: "PIN-DOCK-COLLAGE",
    title: "Waterfront & Dock Photo Album Spread",
    image: "images/fb/fb-18-waterfront-collage.jpg",
    description:
      "Six-photo album page from the Pinelands waterfront (shared by Lynda Sullivan Ord Malo) featuring views looking out down the wooden dock toward the diving tower, swimmers, and boats approaching the Lakeview boathouse.",
    quote:
      "Bottom-left panel shows the white diving tower at the dock end beside the Lakeview boathouse.",
  },
  {
    id: "fb-pinelands-1904",
    category: "architecture",
    catalogId: "PIN-HIST-1904",
    title: "\"Pinelands Resort 1904\" Lakefront Reflection",
    image: "images/fb/fb-16-pinelands-1904.jpg",
    description:
      "Historic sepia photograph labeled 'Pinelands Resort 1904' (shared by Tracey Shipley, Pinelands Facebook group) showing the four-towered wooden lodge reflected in Lake Joseph with a canoe on the sandy shore and early timber landing dock.",
    quote:
      "Early 1900s view of the original wooden lodge, shoreline bench, canoe, and flat landing dock.",
  },
  {
    id: "fb-lakeside-lawn",
    category: "community",
    catalogId: "PIN-LAWN-1970s",
    title: "Guests on the Sweeping Front Lawn Looking Toward the Lodge",
    image: "images/fb/fb-21-lakeside-lawn-lodge.jpg",
    description:
      "Vintage snapshot from the lower lakeside lawn (shared by Lynda Sullivan Ord Malo) showing guests in Muskoka chairs looking across the open grass slope toward the white clapboard Main Lodge.",
    quote:
      "Shows the wide open central lawn corridor between the beach and the Main Lodge.",
  },
  {
    id: "satellite-then-now",
    category: "architecture",
    catalogId: "PIN-MAP-2026",
    modelRole: "3D Data: Pinelands Bay shoreline crescent & dock alignment",
    camPreset: "aerial",
    title: "Pinelands Bay Today (Modern Satellite Aerial · Pine Glen Rd)",
    image: "images/pinelands-bay-satellite.jpg",
    description:
      "Modern satellite view of Pinelands Bay off Pine Glen Rd on Lake Joseph. The sandy shoreline curve, long dock, and tennis court clearing remain recognizable from the historic resort grounds, now redeveloped as fractional villas.",
    quote:
      "Compare the shoreline curve and dock alignment directly with the vintage aerial brochure spread (PIN-EPHEM-002).",
  },
  {
    id: "anderson-postcard",
    category: "waterfront",
    catalogId: "PIN-HIST-1900s",
    title: "Anderson's Muskoka Series: \"Belmont House,\" Pinelands",
    image: "images/ig-belmont-postcard-anderson.jpg",
    description:
      "Early 20th-century tinted postcard from Anderson's Muskoka Series (shared by Muskoka Steamships & Discovery Centre) showing canoes and swimmers along the shoreline in front of Belmont House on Lake Joseph.",
    quote:
      "“Belmont House, Pinelands, Lake Joseph, Muskoka Lakes, Ontario, Canada.” — Early 1900s Postcard",
  },
  {
    id: "steamships-sailboat",
    category: "waterfront",
    catalogId: "PIN-LAKE-217",
    modelRole: "3D Data: Lake Joseph shallow amber-blue water & Sailboat #217",
    camPreset: "dock",
    title: "Cox Bay & Sailboat #217 (Muskoka Steamships Archive)",
    image: "images/ig-pinelands-sailboat.jpg",
    description:
      "Lakefront view across Cox Bay toward the white turreted Main Lodge with red roofs, shared by the Muskoka Steamships & Discovery Centre.",
    quote:
      "“Pinelands Lodge was located on the south end of Lake Joseph and, for around 100 years, was a thriving family destination.” — Muskoka Steamships & Discovery Centre",
  },
  {
    id: "postcard-collage",
    category: "architecture",
    catalogId: "PIN-POST-001",
    modelRole: "3D Data: Belmont & Hillside Terrace siding, Lakeview Boathouse & Pool",
    camPreset: "terraces",
    title: "Multi-View Resort Postcard (Dining Room, Boathouse & Cabins)",
    image: "images/pinelands-postcard-collage.jpg",
    description:
      "Classic 6-panel Muskoka postcard showcasing the grand hardwood dining room, autumn waterfront boathouse, lakeside cabin row, outdoor pool, guest room interior, and sailboat on Cox Bay.",
    quote:
      "A rare interior view of the Main Lodge dining room where student waiters served generations of families.",
  },
  {
    id: "fb-layout-map",
    category: "brochure",
    catalogId: "PIN-MAP-027",
    modelRole: "3D Data: Master layout & index of all 27 buildings and cottages",
    camPreset: "aerial",
    title: "Official 27-Landmark Illustrated Grounds Map",
    image: "images/fb/fb-02-resort-layout-map.jpg",
    description:
      "Illustrated brochure map (shared by Lauren J. Harrison, Pinelands Facebook group) indexing all 27 buildings and amenities: Main Lodge (#18, with Lake Joseph & Muskoka Lounges), Cedar/Hillside/Belmont Terraces, named cottages (Maple, Hemlock, Birch, Magnolia, Honeysuckle, Oak), Sports & Entertainment Pavilion (#26), and Baseball Diamond (#23).",
    quote:
      "“I'm not sure where I got this picture, but I have a copy of it on my wall at home.” — Pinelands Resort/Lodge Facebook Group",
  },
  {
    id: "fb-staff-late80s",
    category: "community",
    catalogId: "PIN-STAFF-1988",
    title: "Late 1980s Summer Staff on the Main Lodge Steps",
    image: "images/fb/fb-01-staff-late80s.jpg",
    description:
      "High-resolution group portrait (shared by Rebecca Lohse, Pinelands Facebook group) of the late-1980s summer student staff gathered on the white wooden steps beneath the Main Lodge's yellow entrance awning.",
    quote:
      "“Staff pic. Late 80s???” — Rebecca Lohse, Pinelands Resort/Lodge Facebook Group",
  },
  {
    id: "fb-ballfield-2002",
    category: "community",
    catalogId: "PIN-REC-2002",
    title: "Family Baseball on the Pinelands Lawn (June 2002)",
    image: "images/fb/fb-08-ballfield-2003.jpg",
    description:
      "Candid film photograph dated June 27, 2002 (shared by Jessica Anne, Pinelands Facebook group) of guests and kids' camp staff playing ball on the waterfront diamond (#23) with the swings and Lake Joseph behind.",
    quote:
      "“My youngest daughter hit her one and only base hit on this field, and loved it.” — Linda L Fuller, Facebook Group Comment",
  },
  {
    id: "fb-highway-map",
    category: "brochure",
    catalogId: "PIN-MAP-HWY",
    title: "Directions Map from Toronto (Hwys 400, 169 & 118)",
    image: "images/fb/fb-04-resort-map.jpg",
    description:
      "Regional travel map (shared by Mike Chopowick, 2007) showing the classic route north from Toronto up Highway 400 and across Muskoka Highways 169 & 118 to Pinelands Resort on Lake Joseph.",
    quote:
      "Located just north of Highway 118 between Glen Orchard and Port Carling.",
  },
  {
    id: "brochure-1989",
    category: "brochure",
    catalogId: "PIN-EPHEM-1989",
    title: "1989 Wood-Grain Resort Brochure (Meetings & Conventions)",
    image: "images/pinelands-brochure-1989.jpg",
    description:
      "Earlier 1989 wood-grain edition stamped with the circular pine emblem ('Muskoka • Ontario · On the Beautiful Muskoka Lakes'). Highlights the banquet/meeting room, kids' playroom & nursery, tennis, lawn bowling, and sailboat #217.",
    quote:
      "“An ideal setting during the spring and fall months for your next meeting, seminar or convention.” — 1989 Brochure",
  },
  {
    id: "brochure-ext",
    category: "brochure",
    catalogId: "PIN-EPHEM-001",
    title: "4-Panel Resort Brochure (Exterior & Cover)",
    image: "images/101174560_10157996160416026_117797350767853568_n.jpg",
    description:
      "Classic forest-green brochure featuring the white lodge crest, sailboat #217 on Lake Joseph, kids' camp & evening dance snapshots, tennis, lawn bowling, and the Seminars & Conferences history.",
    quote:
      "“Because like W.H. Fairhall, you'll find what you want at Pinelands.” — R.R. 3, Port Carling, ON P0B 1J0",
  },
  {
    id: "brochure-aerial",
    category: "brochure",
    catalogId: "PIN-EPHEM-002",
    modelRole: "3D Data: Main Lodge setback, Clay Tennis Court & pine corridor",
    camPreset: "aerial",
    title: "Aerial Grounds Spread & Resorts Ontario Seal",
    image: "images/101472743_10157996160421026_7009328430265139200_n.jpg",
    description:
      "Full 4-panel aerial spread showing the entire Cox Bay shoreline: the steamship dock, sandy beach, main lodge, lakeside cabins, outdoor pool, hot tub, fireplace lounge, and chef-carved buffet.",
    quote:
      "“A warm fire, a comfortable chair and friendly people to chat with..... this is Pinelands.”",
  },
  {
    id: "belmont-lodge",
    category: "architecture",
    catalogId: "PIN-ARCH-003",
    modelRole: "3D Data: Main Lodge 4 mansard towers, dormers, veranda & yellow awning",
    camPreset: "lodge",
    title: "The Turreted Main Lodge & Verandas",
    image: "images/pinelands-main-lodge.jpg",
    subtitle: "WOODEN FRAME · MANSARD TOWERS",
    description:
      "Originally built as Belmont House in 1902, the three-storey white clapboard lodge featured four red mansard-roofed towers, dormer windows, yellow-awning entrance steps, and enclosed wraparound verandas facing Lake Joseph.",
    quote:
      "Demolished in 2006–2007; remembered as one of Muskoka's last traditional Grand Hotels.",
  },
  {
    id: "maple-syrup",
    category: "community",
    catalogId: "PIN-MUS-004",
    title: "Pinelands Hotel Bottled Maple Syrup",
    image: null,
    subtitle: "MUSKOKA LAKES MUSEUM ARCHIVE",
    description:
      "Before the 1941 merger with Belmont House, Pinelands Hotel produced and bottled its own maple syrup for guests. A surviving label is preserved in the Muskoka Lakes Museum online exhibit.",
    quote:
      "“Just another perk of staying at the Pinelands!” — Muskoka Lakes Museum Exhibit",
  },
  {
    id: "guest-register",
    category: "community",
    catalogId: "PIN-MUS-005",
    title: "Historic Guest Check-In Register (1910s–1960s)",
    image: null,
    subtitle: "HANDWRITTEN LEDGER · PORT CARLING",
    description:
      "Used across five decades—starting before the Pinelands/Belmont merger—the handwritten guest book recorded arrivals by steamship and car, including Mr. and Mrs. E. Hadley on July 31, 1914.",
    quote:
      "Preserved at the Muskoka Lakes Museum, James Bartleman Island Park, Port Carling.",
  },
  {
    id: "waterfront-life",
    category: "waterfront",
    catalogId: "PIN-CULT-006",
    title: "Cox Bay Sailing, Waterskiing & Paddleboats",
    image: null,
    subtitle: "LAKE JOSEPH WATERFRONT",
    description:
      "Protected from rough open-lake swells by the contours of Cox Bay, Pinelands' shallow sandy shoreline was ideal for sailing #217, paddleboating, waterskiing, and afternoon swims to the raft.",
    quote:
      "“Its long shallow beach with soft white sand and cool clear water is an ideal setting.”",
  },
];

// State
let activeLandmarkId = 1;
let activeEra = "all";
let activeVaultCat = "all";
let vaultQuery = "";

// DOM Elements
const mapPinsEl = document.getElementById("mapPins");
const dossierEl = document.getElementById("landmarkDossier");
const timelineTrackEl = document.getElementById("timelineTrack");
const vaultGridEl = document.getElementById("vaultGrid");
const vaultSearchEl = document.getElementById("vaultSearch");

// Lightbox
const lightboxEl = document.getElementById("lightbox");
const lightboxImgEl = document.getElementById("lightboxImg");
const lightboxTitleEl = document.getElementById("lightboxTitle");
const lightboxTextEl = document.getElementById("lightboxText");

// Render Map Pins & Dossier
function renderMap() {
  mapPinsEl.innerHTML = LANDMARKS.map(
    (loc) => `
      <button
        class="map-pin ${loc.id === activeLandmarkId ? "active" : ""}"
        style="left: ${loc.x}%; top: ${loc.y}%;"
        data-landmark-id="${loc.id}"
        aria-label="Inspect ${loc.title}"
        title="${loc.title}"
      >
        ${loc.id}
      </button>
    `
  ).join("");

  const current = LANDMARKS.find((l) => l.id === activeLandmarkId) || LANDMARKS[0];
  const idx = LANDMARKS.findIndex((l) => l.id === current.id);

  dossierEl.innerHTML = `
    <div class="dossier-meta">
      <span class="catalog-id">${current.catalogId}</span>
      <span class="dossier-era">${current.era}</span>
    </div>
    <h3>${current.id}. ${current.title}</h3>
    <p>${current.summary}</p>
    <blockquote class="dossier-quote">${current.quote}</blockquote>
    ${
      current.camPreset
        ? `<button class="btn btn-primary btn-sm" data-focus-3d="${current.camPreset}">
            Focus This Area in 3D ↑
          </button>`
        : ""
    }
    <div class="dossier-nav">
      <button class="btn btn-secondary" id="prevLandmark">← Previous</button>
      <div class="dossier-dots">
        ${LANDMARKS.map(
          (l) => `
            <button
              class="dossier-dot ${l.id === current.id ? "active" : ""}"
              data-landmark-id="${l.id}"
              aria-label="Jump to ${l.title}"
            ></button>
          `
        ).join("")}
      </div>
      <button class="btn btn-secondary" id="nextLandmark">Next →</button>
    </div>
  `;

  document.getElementById("prevLandmark").addEventListener("click", () => {
    const prevIdx = (idx - 1 + LANDMARKS.length) % LANDMARKS.length;
    activeLandmarkId = LANDMARKS[prevIdx].id;
    renderMap();
  });

  document.getElementById("nextLandmark").addEventListener("click", () => {
    const nextIdx = (idx + 1) % LANDMARKS.length;
    activeLandmarkId = LANDMARKS[nextIdx].id;
    renderMap();
  });

  document.querySelectorAll("[data-landmark-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeLandmarkId = Number(btn.dataset.landmarkId);
      renderMap();
    });
  });

  bindFocus3dTriggers();
}

// Render Timeline
function renderTimeline() {
  const filtered =
    activeEra === "all"
      ? TIMELINE_EVENTS
      : TIMELINE_EVENTS.filter((e) => e.era === activeEra);

  timelineTrackEl.innerHTML = filtered
    .map(
      (ev) => `
      <article class="timeline-card">
        <span class="timeline-year">${ev.year}</span>
        <h3>${ev.title}</h3>
        <p>${ev.body}</p>
      </article>
    `
    )
    .join("");
}

// Render Vault
function renderVault() {
  const q = vaultQuery.trim().toLowerCase();
  const filtered = VAULT_ITEMS.filter((item) => {
    const matchesCat = activeVaultCat === "all" || item.category === activeVaultCat;
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.quote.toLowerCase().includes(q) ||
      (item.modelRole && item.modelRole.toLowerCase().includes(q)) ||
      item.catalogId.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  if (filtered.length === 0) {
    vaultGridEl.innerHTML = `
      <div class="memory-card" style="grid-column: 1 / -1;">
        <p>No archive items matched "<strong>${escapeHtml(vaultQuery)}</strong>". Try clearing the search filter.</p>
      </div>
    `;
    return;
  }

  vaultGridEl.innerHTML = filtered
    .map(
      (item) => `
      <article class="vault-card">
        ${
          item.image
            ? `<div class="vault-thumb">
                <img src="${item.image}" alt="${escapeHtml(item.title)}" />
              </div>`
            : `<div class="vault-thumb-placeholder">
                <span>${item.subtitle || "ARCHIVAL RECORD"}</span>
                <strong>${escapeHtml(item.title)}</strong>
              </div>`
        }
        <div class="vault-body">
          <div><span class="catalog-id">${item.catalogId}</span></div>
          ${
            item.modelRole
              ? `<div style="margin-top:0.45rem;"><span class="model-role-tag">${escapeHtml(item.modelRole)}</span></div>`
              : ""
          }
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.description)}</p>
          <div class="vault-quote-box">${escapeHtml(item.quote)}</div>
          <div class="vault-actions">
            ${
              item.image
                ? `<button
                    class="btn btn-secondary btn-sm"
                    data-lightbox-src="${item.image}"
                    data-lightbox-title="${escapeHtml(item.title)}"
                    data-lightbox-caption="${escapeHtml(item.description)}"
                  >
                    Inspect Source ↗
                  </button>`
                : ""
            }
            ${
              item.camPreset
                ? `<button class="btn btn-primary btn-sm" data-focus-3d="${item.camPreset}">
                    View in 3D ↑
                  </button>`
                : ""
            }
          </div>
        </div>
      </article>
    `
    )
    .join("");

  bindLightboxTriggers();
  bindFocus3dTriggers();
}

function bindFocus3dTriggers() {
  // Handled globally via delegated click listener below
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-focus-3d]");
  if (!btn) return;
  const preset = btn.getAttribute("data-focus-3d");
  if (!preset) return;
  const camBtn = document.querySelector(`[data-cam="${preset}"]`);
  if (camBtn) {
    document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("active"));
    camBtn.classList.add("active");
    camBtn.click();
  }
  if (typeof window.pinelandsSetCamera === "function") {
    window.pinelandsSetCamera(preset);
  }
  document.getElementById("reconstruction-3d")?.scrollIntoView({ behavior: "smooth" });
});

// Lightbox
function openLightbox(src, title, caption) {
  lightboxImgEl.src = src;
  lightboxImgEl.alt = title;
  lightboxTitleEl.textContent = title;
  lightboxTextEl.textContent = caption;
  lightboxEl.classList.add("open");
  lightboxEl.setAttribute("aria-hidden", "false");
}

function closeLightbox() {
  lightboxEl.classList.remove("open");
  lightboxEl.setAttribute("aria-hidden", "true");
  lightboxImgEl.src = "";
}

function bindLightboxTriggers() {
  document.querySelectorAll("[data-lightbox-src]").forEach((btn) => {
    btn.onclick = () => {
      openLightbox(
        btn.dataset.lightboxSrc,
        btn.dataset.lightboxTitle || "Pinelands Artifact",
        btn.dataset.lightboxCaption || ""
      );
    };
  });
}

document.querySelectorAll("[data-close-lightbox]").forEach((el) => {
  el.addEventListener("click", closeLightbox);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && lightboxEl.classList.contains("open")) {
    closeLightbox();
  }
});

// Filter bindings
document.querySelectorAll(".timeline-filters .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".timeline-filters .filter-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeEra = btn.dataset.era;
    renderTimeline();
  });
});

document.querySelectorAll(".vault-filters .filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".vault-filters .filter-btn")
      .forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeVaultCat = btn.dataset.cat;
    renderVault();
  });
});

vaultSearchEl.addEventListener("input", (e) => {
  vaultQuery = e.target.value;
  renderVault();
});

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Init
renderMap();
renderTimeline();
renderVault();
bindLightboxTriggers();
