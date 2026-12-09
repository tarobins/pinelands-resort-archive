# Pinelands Resort — 3D Reconstruction & Historical Knowledge Base

This document captures the historical research, spatial measurements, photo provenance, and 3D modeling notes compiled while building the **Pinelands Resort 3D Reconstruction & Archive** (`https://pinelands-resort-archive.web.app`). Use it as a reference when new photographs or guest recollections arrive.

---

## 1. Site & Historical Facts

- **Location**: Pinelands Bay (historically also referred to as Cox Bay), south end of **Lake Joseph**, Muskoka, Ontario, Canada.
- **Exact Coordinates**: `45°06'13.3"N 79°36'47.1"W` (off Pine Glen Rd, north of Highway 118, between Glen Orchard and Port Carling).
- **Mailing Address & Phones (from 1989 & later brochures)**: `R.R. 3, Port Carling, Ontario, Canada P0B 1J0` · `1-800-461-4260`, `1-705-765-3226`, `1-705-645-2191`.
- **Origins & Merger**:
  - **1902**: *Belmont House* established.
  - **1904**: Sawmill owner **W.H. Fairhall** selected the site for his home (noted in the *Seminars & Conferences* brochure copy).
  - **1906**: *Pinelands House* opened by **J.H. Jones**. Early *Pinelands Hotel* operations bottled their own maple syrup (preserved at the Muskoka Lakes Museum).
  - **1910s–1960s**: Historic handwritten guest register records early steamship arrivals (e.g., *Mr. and Mrs. E. Hadley, July 31, 1914*).
  - **1941–1942**: Brothers **Clarence and Bert Jones** (Bert belonged to the Ancient Order of Foresters, Court No. 1735) purchased both properties, merging them under names including *Bel-Pines Lodges*, *Pinelands Lodge*, and *Pinelands Resort*.
- **Closure & Remnants**:
  - **~2004**: Resort closed.
  - **2006–2007**: Contents auctioned (2007) and historic wooden buildings demolished for fractional/timeshare redevelopment (*The Muskokan Resort Club*).
  - **July 2019**: A surviving circular theatre / dance hall structure (`#26`) was destroyed by fire.

---

## 2. Primary Source Inventory & Provenance

| File / Source | Origin | Key Details Used in 3D Model |
|---|---|---|
| `images/101174560_*.jpg` | 4-panel green resort brochure (cover & exterior) | Sailboat `#217`, Fairhall 1904 text, front-right lawn game & tennis inset, Main Lodge photo |
| `images/101472743_*.jpg` | 4-panel aerial brochure spread | Main Lodge setback up the sweeping lawn, diagonal footpath, Clay Tennis Court (`#15`) in front-left of Lodge, mid-right pine grove, dock & beach layout, Whirlpool Spa inset |
| `images/pinelands-brochure-1989.jpg` | 1989 wood-grain conference brochure (user upload) | Banquet/meeting room interior, kids' nursery/playroom, 1989 phone numbers |
| `images/pinelands-postcard-collage.jpg` | 6-panel vintage postcard (user upload) | `#22` Belmont Terrace cedar row + yellow patio umbrella, `#20` two-storey dark-timber Hillside Terrace, `#2` Lakeview Boathouse, `#9` Outdoor Pool, hardwood Main Dining Room |
| `images/pinelands-main-lodge.jpg` | Front-facing Main Lodge photo (user upload) | 4 truncated red mansard towers + dormers, 2 roof dormers, red king-post gable above 2nd-floor sunroom, enclosed veranda, left & right metal fire escapes, green front-lawn table, offset front-right maple |
| `images/pinelands-bay-satellite.jpg` | Google Maps satellite view at `45°06'13.3"N 79°36'47.1"W` | Pinelands Bay shoreline crescent, dock alignment, northwest tennis/pool clearing |
| `images/ig-belmont-postcard-anderson.jpg` | Muskoka Steamships Instagram (`p/DDCqqYnCSDB/`) | Early 1900s *Anderson's Muskoka Series* Belmont House shoreline & canoes |
| `images/ig-pinelands-sailboat.jpg` | Muskoka Steamships Instagram (`p/DDCqqYnCSDB/`) | Authentic Muskoka lakebed tea-amber shallows, dark cobalt/slate water, pine shadows |
| `images/fb/fb-01-staff-late80s.jpg` | Pinelands Facebook Group (`groups/2232335029`, Rebecca Lohse) | Black wrought-iron carriage lanterns flanking yellow awning, glass-paneled red double doors, raised landing & **left-descending** white stairs |
| `images/fb/fb-02-resort-layout-map.jpg` | Pinelands Facebook Group (Lauren J. Harrison) | Master 27-point illustrated map indexing all cottages, terraces, courts, and amenities |
| `images/fb/fb-16-pinelands-1904.jpg` | Pinelands Facebook Group (Tracey Shipley) | *Pinelands Resort 1904* lakefront reflection, early low dock, canoe |
| `images/fb/fb-22-dock-motorboats-tower.jpg` | Pinelands Facebook Group (Lynda Sullivan Ord Malo) | Weathered longitudinal dock planks, **white X-braced diving tower**, angled stairs, dual moored 1970s runabouts |
| `https://mlmuseum.com/online-exhibit/pinelands-lodge/` | Muskoka Lakes Museum | 1902/1906/1941 dates, Bel-Pines brochure, bottled maple syrup, Foresters Court #1735, 1910s–1960s guest register |

---

## 3. 3D Coordinate System & 27-Landmark Confidence (`grounds3d.js`)

In `grounds3d.js`, `+Z` faces **South/Lake Joseph**, `-Z` goes **North/inland**, `-X` is **West (dock side)**, and `+X` is **East (terraces side)**.

### High-Confidence (Directly Verified by Photos)
- **#18 Pinelands Main Lodge** `(14, y, -28)`, `rotY: -0.05` — Front facade, 4 towers, dormers, fire escapes, veranda, yellow awning, lanterns, and left-descending stairs matched to photos. *(Rear/back wing is estimated.)*
- **#1 The Dock** `(-42, 0.44, shore..+25)` — Weathered longitudinal planks, pilings, white X-braced diving tower with stairs & diving board, and dual moored runabouts matched to `fb-22` & aerial spread.
- **#15 Barco Dust Clay Tennis Court** `(1, y, -15)` & **#16 Volleyball Court** `(-2, y, -5.5)` — Positioned directly in front-left of the Main Lodge from the aerial spread.
- **#22 Belmont Terrace** `(37, y, -15)` & **#20 Hillside Terrace / #21 Treetops** `(42, y, -23)` — Sweeping at `-0.50 rad` (`~-29°`) beside the Main Lodge's east wing, matched to postcard & 27-point map.
- **#9 Heated Outdoor Pool** `(-56, y, -58)` & **#8 Asphalt Tennis Courts** `(-58, y, -46)` — Positioned high in the northwest clearing per the aerial spread top-left inset.

### Estimated / Needs More Photos
- **#26 Sports & Entertainment Pavilion** `(-14, y, -29)` — Circular/octagonal footprint placed from the 27-point map; exterior siding, doors, windows, and roof pitch are estimated.
- **#4 Maple, #5 Hemlock, #6 Birch, #10 Magnolia, #11 Honeysuckle, #12 Oak Cottages** — Placed from the 27-point map; currently share a generic cedar/red-roof cabin template because close-up photos of individual cabins are missing.
- **#3 Cedar Terrace** `(-45, y, -7)` — Angled along the western drive per the 27-point map; needs ground-level front/back photos.
- **#18 Main Lodge Rear & East/West Gable Details** — Needs photos from behind the lodge (`#19 Parking`) and interior Dining Room / Lake Joseph Lounge / Muskoka Lounge shots if interior modeling is added later.

---

## 4. Workflow for Adding New Photos

1. **Save new images** into `images/` or `images/fb/` with descriptive filenames.
2. **Register them in `app.js`** inside `VAULT_ITEMS` with `catalogId`, `modelRole`, `camPreset` (`aerial`, `lodge`, `dock`, `terraces`, `pool`), and source attribution.
3. **Update 3D geometry/positions in `grounds3d.js`** and bump the cache-busting query strings (`?v=N`) on `styles.css`, `app.js`, and `grounds3d.js` in `index.html`.
4. **Test locally**:
   ```bash
   python -m http.server 8765
   ```
5. **Deploy to Firebase Hosting (free Spark plan)**:
   ```bash
   firebase deploy --only hosting
   ```
6. **Push to GitHub**:
   ```bash
   git add -A && git commit -m "..." && git push origin main
   ```
