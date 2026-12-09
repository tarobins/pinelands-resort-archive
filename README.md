# Pinelands Resort 3D Reconstruction & Archive

**Live Site:** https://pinelands-resort-archive.web.app

Interactive Three.js 3D reconstruction and primary source archive of **Pinelands Resort** (historically *Belmont House*, *Pinelands Lodge*, and *Bel-Pines*), which stood on Pinelands Bay, Lake Joseph, Muskoka, Ontario (`45°06'13.3"N 79°36'47.1"W`, R.R. 3, Port Carling) from 1902 until its demolition in 2006–2007.

## What's Inside
- **Interactive 3D Grounds (`grounds3d.js`)**: Reconstructs the 4-tower Main Lodge (`#18`), weathered timber Steamship & Boat Dock with X-braced diving tower (`#1`), Sailboat `#217`, Belmont & Hillside Terraces (`#22`, `#20`), Lakeview Boathouse (`#2`), Cedar Terrace (`#3`), named cabins (`Maple`, `Hemlock`, `Birch`, `Magnolia`, `Honeysuckle`, `Oak`), circular Sports & Entertainment Pavilion (`#26`), Clay Tennis Court (`#15`), Outdoor Pool (`#9`), and organic Pinelands Bay shoreline. Includes `.glb` export.
- **Aerial Blueprint & Primary Source Vault (`app.js`, `images/`)**: Original resort brochures, 1989 wood-grain conference brochure, 6-panel postcard, 27-landmark illustrated map, 1904 lakefront photo, dock/staff albums from the Pinelands Facebook group, and Muskoka Lakes Museum historical notes.

## Local Preview
```bash
python -m http.server 8765
```
Then open `http://localhost:8765/`.

## Documentation & Future Work
See **[RECONSTRUCTION_NOTES.md](RECONSTRUCTION_NOTES.md)** for full historical notes, 3D coordinate mappings, photo provenance, what landmarks are still estimated vs. photo-verified, and the workflow for adding new photos and redeploying.

## Help Complete the 3D Model
Have old photos of Pinelands Resort—especially `#26` Circular Pavilion, named cabins (`#4–6`, `#10–12`), `#3` Cedar Terrace, `#20` Hillside Terrace, or early dock/steamship shots? Share them in the [Pinelands Resort/Lodge Facebook Group](https://www.facebook.com/groups/2232335029) or open an issue/PR in this repository.
