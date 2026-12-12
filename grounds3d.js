import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Water } from "three/addons/objects/Water.js";

const canvas = document.getElementById("pinelands3dCanvas");
const stage = document.getElementById("model3dStage");
const hudBox = document.getElementById("model3dHud");
const exportBtn = document.getElementById("exportGlbBtn");
const neuralBtn = document.getElementById("neuralRenderBtn");

if (canvas && stage) {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    42,
    stage.clientWidth / stage.clientHeight,
    0.5,
    1200
  );
  camera.position.set(-22, 30, 68);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI / 2 - 0.025;
  controls.minDistance = 8;
  controls.maxDistance = 175;
  controls.target.set(6, 3.2, -5);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // --- Deterministic PRNG for clean, repeatable Muskoka terrain & forest ---
  let seedVal = 421902;
  function rand() {
    seedVal = (seedVal * 1664525 + 1013904223) % 4294967296;
    return seedVal / 4294967296;
  }

  // --- Procedural High-Res PBR Textures ---
  function makeCanvasTexture(size, drawFn, repeatX = 1, repeatY = 1, isColor = true) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAniso;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeWaterNormalTexture(size = 256) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const TAU = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * TAU;
        const v = (y / size) * TAU;
        const dx =
          Math.cos(u * 3 + v * 2) * 0.34 +
          Math.cos(u * 7 - v * 5) * 0.24 +
          Math.cos(u * 13 + v * 11) * 0.14 +
          Math.cos(u * 23 - v * 17) * 0.07;
        const dy =
          Math.sin(v * 3 - u * 2) * 0.34 +
          Math.sin(v * 6 + u * 5) * 0.24 +
          Math.sin(v * 14 - u * 9) * 0.14 +
          Math.sin(v * 21 + u * 15) * 0.07;
        const nx = Math.max(0, Math.min(255, Math.floor((dx * 0.5 + 0.5) * 255)));
        const ny = Math.max(0, Math.min(255, Math.floor((dy * 0.5 + 0.5) * 255)));
        const idx = (y * size + x) * 4;
        d[idx] = nx;
        d[idx + 1] = ny;
        d[idx + 2] = 248;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // --- Photo-UV Cropping Helpers (Exact Panel & Seamless Surface Crops) ---
  function loadPhotoCrop(src, sx, sy, sw, sh, onReady, { seamless = false, repeatX = 1, repeatY = 1, outW = 512, outH = 512 } = {}) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = outW;
      c.height = outH;
      const ctx = c.getContext("2d");
      const rx = img.width * sx;
      const ry = img.height * sy;
      const rw = img.width * sw;
      const rh = img.height * sh;

      if (seamless) {
        // 2x2 mirrored tile eliminates all visible seams on repeating grass/sand/clapboard/shingles
        const hw = outW / 2;
        const hh = outH / 2;
        ctx.drawImage(img, rx, ry, rw, rh, 0, 0, hw, hh);
        ctx.save();
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, rx, ry, rw, rh, 0, 0, hw, hh);
        ctx.restore();
        ctx.save();
        ctx.translate(0, outH);
        ctx.scale(1, -1);
        ctx.drawImage(img, rx, ry, rw, rh, 0, 0, hw, hh);
        ctx.restore();
        ctx.save();
        ctx.translate(outW, outH);
        ctx.scale(-1, -1);
        ctx.drawImage(img, rx, ry, rw, rh, 0, 0, hw, hh);
        ctx.restore();
      } else {
        ctx.drawImage(img, rx, ry, rw, rh, 0, 0, outW, outH);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      if (repeatX > 1 || repeatY > 1 || seamless) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
      } else {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
      }
      onReady(tex);
    };
    img.src = src;
  }

  // Painted Summer Sky Dome with Muskoka clouds (gives vibrant blue sky & water reflections!)
  function makeSkyTexture(mode = "day") {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    if (mode === "day") {
      grad.addColorStop(0.0, "#1c548c");
      grad.addColorStop(0.32, "#4689c4");
      grad.addColorStop(0.5, "#a9d0e8");
      grad.addColorStop(0.55, "#d8eaf2");
      grad.addColorStop(1.0, "#244732");
    } else if (mode === "sunset") {
      grad.addColorStop(0.0, "#2c3d66");
      grad.addColorStop(0.28, "#8c5b6e");
      grad.addColorStop(0.47, "#e88b55");
      grad.addColorStop(0.54, "#f7c483");
      grad.addColorStop(1.0, "#29221d");
    } else {
      grad.addColorStop(0.0, "#091321");
      grad.addColorStop(0.35, "#172d47");
      grad.addColorStop(0.5, "#325173");
      grad.addColorStop(0.56, "#1f3247");
      grad.addColorStop(1.0, "#0c1410");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Soft wispy clouds in upper hemisphere
    if (mode !== "twilight") {
      for (let i = 0; i < 42; i++) {
        const cx = ((i * 197) % 980) + 20;
        const cy = 95 + ((i * 67) % 120);
        const rx = 45 + (i % 5) * 24;
        const ry = 10 + (i % 3) * 6;
        const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
        const col = mode === "day" ? "255,255,255" : "255,210,165";
        cg.addColorStop(0, `rgba(${col},0.42)`);
        cg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const raw = ctx.getImageData(0, 0, 1024, 512);
    const tex = new THREE.DataTexture(new Uint8Array(raw.data), 1024, 512, THREE.RGBAFormat);
    tex.flipY = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  const texClapboard = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#f2efe6";
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = "rgba(165,158,145,0.45)";
        ctx.fillRect(0, y + 13, s, 3);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillRect(0, y, s, 2);
      }
    },
    4,
    3
  );

  const texShingles = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#7e2d1e";
      ctx.fillRect(0, 0, s, s);
      for (let row = 0; row < 32; row++) {
        const y = row * 16;
        const offset = (row % 2) * 16;
        for (let x = -16; x < s; x += 32) {
          const shade = 114 + ((row * 17 + x * 7) % 28) - 14;
          ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.36)}, ${Math.floor(shade * 0.24)})`;
          ctx.fillRect(x + offset, y, 30, 14);
        }
      }
    },
    6,
    4
  );

  const texCedar = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#75452a";
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 24) {
        const v = 102 + ((x * 11) % 24);
        ctx.fillStyle = `rgb(${v}, ${Math.floor(v * 0.56)}, ${Math.floor(v * 0.34)})`;
        ctx.fillRect(x, 0, 22, s);
        ctx.fillStyle = "rgba(35,16,6,0.45)";
        ctx.fillRect(x + 22, 0, 2, s);
      }
    },
    4,
    1
  );

  const texGrass = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#466e34";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 24000; i++) {
        const px = rand() * s;
        const py = rand() * s;
        const r = rand();
        ctx.fillStyle =
          r < 0.33
            ? "rgba(92,132,62,0.38)"
            : r < 0.66
              ? "rgba(54,88,38,0.36)"
              : "rgba(34,58,26,0.32)";
        ctx.fillRect(px, py, 2.5, 2.5);
      }
    },
    36,
    28
  );

  const texSand = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#cbb78e";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 12000; i++) {
        const px = rand() * s;
        const py = rand() * s;
        ctx.fillStyle = rand() > 0.5 ? "rgba(232,216,184,0.35)" : "rgba(148,128,95,0.32)";
        ctx.fillRect(px, py, 2, 2);
      }
    },
    22,
    4
  );

  const texGranite = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = "#76716c";
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4000; i++) {
        const px = rand() * s;
        const py = rand() * s;
        ctx.fillStyle = rand() > 0.7 ? "rgba(165,134,122,0.45)" : "rgba(48,48,52,0.4)";
        ctx.fillRect(px, py, 3, 3);
      }
    },
    2,
    2
  );

  // Crisp realistic sash-window texture (dark interior + subtle curtains + white window panes)
  const texWindow = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.fillStyle = "#182730";
      ctx.fillRect(0, 0, s, s);
      // Subtle warm interior reflection & drapes on left/right edges
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, "#1c313d");
      g.addColorStop(1, "#0f1b22");
      ctx.fillStyle = g;
      ctx.fillRect(8, 8, s - 16, s - 16);
      ctx.fillStyle = "rgba(225,218,200,0.22)";
      ctx.fillRect(10, 10, 18, s - 20);
      ctx.fillRect(s - 28, 10, 18, s - 20);
      // White wooden muntins / sash bars
      ctx.strokeStyle = "#f2efe6";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, s - 8, s - 8);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s / 2, 4);
      ctx.lineTo(s / 2, s - 4);
      ctx.moveTo(4, s / 2);
      ctx.lineTo(s - 4, s / 2);
      ctx.stroke();
    },
    1,
    1
  );

  // Botanical alpha-tested foliage textures: Muskoka White Pine needle sprays & Sugar Maple leaf clusters
  const texPineNeedleAlpha = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // Scaled woody brown twiglet at base (like the Pinus strobus photo)
      ctx.strokeStyle = "#5c4026";
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.98);
      ctx.quadraticCurveTo(s * 0.48, s * 0.70, s * 0.50, s * 0.44);
      ctx.stroke();

      // 52 distinct 5-needle Pinus strobus fascicles sweeping forward in a narrow plume
      for (let f = 0; f < 52; f++) {
        const t = 0.04 + (f / 52) * 0.56 + (rand() - 0.5) * 0.04;
        const nx = s * 0.5 + (rand() - 0.5) * 8;
        const ny = s * (0.94 - t * 0.52);

        // Tiny tan fascicle sheath at the twig node
        ctx.fillStyle = "#8d6b45";
        ctx.fillRect(nx - 2, ny - 2, 4, 4);

        const baseAng = -Math.PI / 2 + (rand() - 0.5) * 0.52;
        const bundleLen = 95 + rand() * 55;
        for (let n = 0; n < 5; n++) {
          const ang = baseAng + (n - 2) * 0.055 + (rand() - 0.5) * 0.04;
          const len = bundleLen * (0.88 + rand() * 0.22);
          const ex = Math.max(4, Math.min(s - 4, nx + Math.cos(ang) * len));
          const ey = Math.max(3, Math.min(s - 3, ny + Math.sin(ang) * len));
          const cx = (nx + ex) * 0.5 + (ex - nx) * 0.08;
          const cy = (ny + ey) * 0.5 + 8;
          const g = 96 + Math.floor(rand() * 78);
          ctx.strokeStyle = `rgb(${Math.floor(g * 0.44)}, ${g}, ${Math.floor(g * 0.24)})`;
          ctx.lineWidth = 2.0 + rand() * 0.9;
          ctx.beginPath();
          ctx.moveTo(nx, ny);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();
        }
      }
    },
    1,
    1
  );
  texPineNeedleAlpha.flipY = false;

  const texMapleLeafAlpha = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      for (let i = 0; i < 110; i++) {
        const angle = rand() * Math.PI * 2;
        const dist = Math.pow(rand(), 0.62) * (s * 0.40);
        const cx = s * 0.5 + Math.cos(angle) * dist;
        const cy = s * 0.5 + Math.sin(angle) * dist;
        const r = 11 + rand() * 14;
        const rot = rand() * Math.PI * 2;
        const g = 92 + Math.floor(rand() * 72);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.55)}, ${g}, ${Math.floor(g * 0.32)})`;
        // 5-point maple leaf silhouette
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.32, -r * 0.35);
        ctx.lineTo(r * 0.95, -r * 0.22);
        ctx.lineTo(r * 0.45, r * 0.22);
        ctx.lineTo(r * 0.65, r * 0.85);
        ctx.lineTo(0, r * 0.45);
        ctx.lineTo(-r * 0.65, r * 0.85);
        ctx.lineTo(-r * 0.45, r * 0.22);
        ctx.lineTo(-r * 0.95, -r * 0.22);
        ctx.lineTo(-r * 0.32, -r * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    },
    1,
    1
  );

  // --- Lighting, Sky & Fog ---
  const hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x354a2c, 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4df, 2.35);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 95;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  scene.add(sunLight);

  const sunVec = new THREE.Vector3();

  // --- Lake Joseph Water (Translucent Muskoka Tannin-Blue with Shallow Golden Shoals) ---
  const waterGeo = new THREE.PlaneGeometry(600, 420);
  const water = new Water(waterGeo, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: makeWaterNormalTexture(256),
    sunDirection: new THREE.Vector3(0.4, 0.75, 0.4),
    sunColor: 0xfff4d6,
    waterColor: 0x243322,
    distortionScale: 1.35,
    alpha: 0.56,
    fog: true,
  });
  water.material.transparent = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.35, 160);
  scene.add(water);

  // Root group for GLTF export
  const resortRoot = new THREE.Group();
  resortRoot.name = "PinelandsResortGrounds";
  scene.add(resortRoot);

  const inspectables = [];
  const glowingWindows = [];

  function tagInspectable(obj, title, desc) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.title = title;
        child.userData.desc = desc;
        inspectables.push(child);
      }
    });
  }

  // Materials
  const matGrass = new THREE.MeshStandardMaterial({
    map: texGrass,
    roughness: 0.94,
    vertexColors: true,
  });
  const matSand = new THREE.MeshStandardMaterial({ map: texSand, roughness: 0.92 });
  const matPath = new THREE.MeshStandardMaterial({ color: 0xd6ccb8, roughness: 0.96 });
  const matWhiteWall = new THREE.MeshStandardMaterial({
    map: texClapboard,
    bumpMap: texClapboard,
    bumpScale: 0.05,
    roughness: 0.68,
  });
  const matTrim = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.62 });
  const matDarkSkirt = new THREE.MeshStandardMaterial({ color: 0x223029, roughness: 0.85 });
  const matRedRoof = new THREE.MeshStandardMaterial({
    map: texShingles,
    bumpMap: texShingles,
    bumpScale: 0.07,
    roughness: 0.76,
  });
  const matCedar = new THREE.MeshStandardMaterial({
    map: texCedar,
    bumpMap: texCedar,
    bumpScale: 0.05,
    roughness: 0.82,
  });
  const matDarkTimber = new THREE.MeshStandardMaterial({ color: 0x3f2c20, roughness: 0.86 });
  const matDarkRoof = new THREE.MeshStandardMaterial({ color: 0x2a332e, roughness: 0.84 });
  const matDeck = new THREE.MeshStandardMaterial({ color: 0x9b7c56, roughness: 0.85 });
  const matGranite = new THREE.MeshStandardMaterial({ map: texGranite, roughness: 0.88 });
  const matYellow = new THREE.MeshStandardMaterial({ color: 0xe3b33b, roughness: 0.45 });
  const matBrick = new THREE.MeshStandardMaterial({ color: 0x7d3a2c, roughness: 0.88 });
  const matPoolWater = new THREE.MeshStandardMaterial({
    color: 0x2bb6db,
    roughness: 0.08,
    metalness: 0.18,
  });
  const matBelmontFacade = matCedar;
  const matHillsideFacade = matDarkTimber;
  const matBoathouseFacade = matDarkTimber;
  const matVerandaPhoto = matWhiteWall;
  const matLodgeClapboardPhoto = matWhiteWall;
  const matWindow = new THREE.MeshStandardMaterial({
    map: texWindow,
    roughness: 0.1,
    metalness: 0.55,
    emissive: new THREE.Color(0xffb558),
    emissiveIntensity: 0,
  });
  glowingWindows.push(matWindow);

  // Sample clean pool water & golden Cox Bay sand directly from archive photos
  loadPhotoCrop(
    "images/pinelands-postcard-collage.jpg",
    0.53,
    0.26,
    0.12,
    0.10,
    (tex) => {
      matPoolWater.map = tex;
      matPoolWater.needsUpdate = true;
    },
    { seamless: true, repeatX: 2, repeatY: 2 }
  );

  // =========================================================================
  // SHARED TERRAIN HEIGHTFIELD (No buried buildings, no floating slabs, no cut-off edge!)
  // =========================================================================
  function shorelineZ(x) {
    return 14.5 - 0.0014 * x * x + Math.sin(x * 0.04) * 1.4;
  }

  function smoothstep(edge0, edge1, val) {
    const t = Math.max(0, Math.min(1, (val - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function getTerrainHeight(x, z) {
    const shore = shorelineZ(x);
    let y = 0.15;

    if (z > shore - 0.2) {
      // Gently sloping lakebed well below beachRibbon so green lawn never pokes between beach and water
      y = Math.max(-2.6, -(z - (shore - 0.2)) * 0.25 - 0.35);
    } else if (z > shore - 4.8) {
      // Lawn sloping gently down to tuck cleanly beneath the sandy beach
      const t = (shore - 0.2 - z) / 4.6;
      y = t * 0.63 - 0.35;
    } else {
      const inland = shore - 4.8 - z;
      y = 0.28 + Math.pow(Math.max(0, inland - 12) * 0.055, 1.32);
      // Gentle Muskoka hills in the distance behind the resort
      if (inland > 38) {
        y += Math.sin(x * 0.03) * 2.2 + Math.cos(z * 0.04) * 1.5;
      }
      y = Math.min(16, y);
    }

    // Carve level architectural pads matching exact aerial photo positions:
    // Tennis (#8) & Pool (#9) far up the northwest hillside; Main Lodge (#18) set far back on the upper lawn!
    const tennisBlend = 1 - smoothstep(9.0, 15.0, Math.hypot(x + 58, z + 46));
    if (tennisBlend > 0) y = THREE.MathUtils.lerp(y, 2.2, tennisBlend);

    const poolBlend = 1 - smoothstep(8.0, 13.5, Math.hypot(x + 56, z + 58));
    if (poolBlend > 0) y = THREE.MathUtils.lerp(y, 3.0, poolBlend);

    const lodgeBlend = 1 - smoothstep(16.0, 24.0, Math.hypot(x - 14, z + 28));
    if (lodgeBlend > 0) y = THREE.MathUtils.lerp(y, 1.35, lodgeBlend);

    return y;
  }

  // Wide Terrain spanning x: -240..240, z: -180..240 with continuous lakebed gradient (zero seams!)
  const terrainGeo = new THREE.PlaneGeometry(480, 420, 140, 120);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const colGrass = new THREE.Color(0xffffff);
  const colSand = new THREE.Color(0xd2bc90);
  const colShallowBed = new THREE.Color(0xc99c52);
  const colDeepBed = new THREE.Color(0x16221a);
  const colForest = new THREE.Color(0x7e946e);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const zWorld = posAttr.getZ(i) + 30;
    const y = getTerrainHeight(x, zWorld);
    posAttr.setY(i, y);

    const shore = shorelineZ(x);
    const distFromShore = shore - zWorld;
    const c = new THREE.Color();
    if (distFromShore < 0) {
      const tDeep = Math.min(1, (-distFromShore) / 26);
      c.lerpColors(colShallowBed, colDeepBed, Math.pow(tDeep, 0.72));
    } else if (distFromShore < 3.0) {
      c.copy(colSand);
    } else if (distFromShore < 5.0) {
      c.lerpColors(colSand, colGrass, (distFromShore - 3.0) / 2.0);
    } else if (distFromShore > 32) {
      c.lerpColors(colGrass, colForest, Math.min(1, (distFromShore - 32) / 28));
    } else {
      c.copy(colGrass);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, matGrass);
  terrain.position.set(0, 0, 30);
  terrain.receiveShadow = true;
  tagInspectable(
    terrain,
    "Cox / Pinelands Bay Shoreline & Lawns",
    "Curving white-sand shoreline and pine-shaded lawns of Pinelands Resort."
  );
  resortRoot.add(terrain);

  // Dedicated Organic Thin Sandy Beach Ribbon (wider in central swimming cove, narrower near dock & east rocks, with wet-sand waterline edge)
  const beachGeo = new THREE.PlaneGeometry(160, 1, 96, 6);
  beachGeo.rotateX(-Math.PI / 2);
  const bPos = beachGeo.attributes.position;
  const bCol = new Float32Array(bPos.count * 3);
  const cDrySand = new THREE.Color(0xe5d6b5);
  const cWetSand = new THREE.Color(0x8e7c5c);
  for (let i = 0; i < bPos.count; i++) {
    const bx = bPos.getX(i);
    const v = bPos.getZ(i) + 0.5; // 0 (lawn edge) .. 1 (underwater edge)
    // Natural scalloped width: wider (~5.4m) in the central beach cove, narrower (~2.6m) near dock & far east rocks
    const coveFactor = Math.exp(-Math.pow((bx + 4) / 36, 2));
    const scallop = Math.sin(bx * 0.14) * 0.45 + Math.cos(bx * 0.29) * 0.25;
    const width = 2.8 + coveFactor * 2.6 + scallop;
    const backEdge = shorelineZ(bx) - width * 0.55;
    const bzWorld = backEdge + v * width;
    bPos.setZ(i, bzWorld);
    bPos.setY(i, (1 - v) * 0.78 - 0.50);

    // Subtle dark wet-sand band right at the waterline (v > 0.62)
    const wetT = smoothstep(0.55, 0.85, v);
    const col = new THREE.Color().lerpColors(cDrySand, cWetSand, wetT);
    bCol[i * 3] = col.r;
    bCol[i * 3 + 1] = col.g;
    bCol[i * 3 + 2] = col.b;
  }
  beachGeo.setAttribute("color", new THREE.BufferAttribute(bCol, 3));
  beachGeo.computeVertexNormals();
  const matOrganicSand = new THREE.MeshStandardMaterial({
    map: texSand,
    vertexColors: true,
    roughness: 0.9,
  });
  const beachRibbon = new THREE.Mesh(beachGeo, matOrganicSand);
  beachRibbon.receiveShadow = true;
  tagInspectable(
    beachRibbon,
    "Cox / Pinelands Bay Sandy Beach",
    "Natural curving white-sand beach—widest along the central swimming cove with a damp waterline edge."
  );
  resortRoot.add(beachRibbon);

  // Small Canoes & Paddleboats pulled halfway onto the sandy shoreline (visible in aerial brochure spread!)
  [
    [-32, 0.35, 0xa83828],
    [-29, 0.25, 0x2d668c],
    [15, -0.2, 0xd4a438],
    [29, -0.35, 0xf2efe6],
  ].forEach(([cx, rotY, col]) => {
    const cz = shorelineZ(cx) - 0.3;
    const canoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 3.2),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })
    );
    canoe.position.set(cx, 0.05, cz);
    canoe.rotation.y = rotY;
    canoe.castShadow = true;
    resortRoot.add(canoe);
  });

  // Distant Muskoka Peninsula across Lake Joseph (completes the lake horizon naturally!)
  const farShoreGeo = new THREE.PlaneGeometry(600, 120, 48, 12);
  farShoreGeo.rotateX(-Math.PI / 2);
  const fsPos = farShoreGeo.attributes.position;
  for (let i = 0; i < fsPos.count; i++) {
    const fx = fsPos.getX(i);
    const fz = fsPos.getZ(i);
    const ridge = Math.max(0, (60 - Math.abs(fz)) * 0.22 + Math.sin(fx * 0.03) * 3.5);
    fsPos.setY(i, ridge - 1.2);
  }
  farShoreGeo.computeVertexNormals();
  const farShore = new THREE.Mesh(
    farShoreGeo,
    new THREE.MeshStandardMaterial({ color: 0x2b4a33, roughness: 0.95 })
  );
  farShore.position.set(0, 0, 290);
  resortRoot.add(farShore);

  // Gravel Driveways & Footpaths following terrain height
  function addCurvedPath(points, width = 1.7) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, getTerrainHeight(x, z) + 0.06, z))
    );
    const pts = curve.getPoints(40);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, len + 0.25), matPath);
      seg.position.copy(a).add(b).multiplyScalar(0.5);
      seg.lookAt(b);
      seg.receiveShadow = true;
      resortRoot.add(seg);
    }
  }
  // Narrow pale-gravel resort road sweeping from the dock cleanly east of #2/#3, across the upper lawn above the clay tennis court, and in front of the Main Lodge
  addCurvedPath([[26, -26], [11, -23], [-3, -20], [-17, -14], [-28, -9], [-36, -3], [-39, 4], [-42, 10]], 1.45);
  // Western drive branching uphill cleanly between the western cottages toward #8 Tennis & #9 Pool
  addCurvedPath([[-36, -3], [-35, -14], [-39, -24], [-48, -36], [-55, -43]], 1.50);

  // Canadian Shield Granite Outcrops
  [
    [-56, 10, 3.6], [-51, 11.5, 2.2], [54, 9, 4.0], [50, 11.5, 2.4],
  ].forEach(([rx, rz, rs]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), matGranite);
    rock.scale.set(1.45, 0.52, 1.15);
    rock.position.set(rx, getTerrainHeight(rx, rz) + 0.15, rz);
    rock.rotation.set(0.2, rx, 0.1);
    rock.castShadow = true;
    rock.receiveShadow = true;
    resortRoot.add(rock);
  });

  // White Muskoka Beach Chaise Loungers (angled backrests + frames, clustered along the sand as in aerial brochure)
  [
    [-25, 9.2, 0.12], [-23.4, 9.3, 0.05], [-21.8, 9.5, -0.05],
    [-18.5, 9.8, 0.10], [-16.9, 9.9, 0.02],
    [4.5, 11.1, 0.06], [6.2, 11.2, -0.04], [7.9, 11.0, 0.08],
    [22.5, 10.1, -0.08], [24.2, 9.9, 0.04],
  ].forEach(([lx, lz, rot]) => {
    const ch = new THREE.Group();
    ch.position.set(lx, getTerrainHeight(lx, lz) + 0.04, lz);
    ch.rotation.y = rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 1.32), matTrim);
    seat.position.set(0, 0.28, 0.28);
    seat.castShadow = true;
    ch.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.07, 0.78), matTrim);
    back.position.set(0, 0.50, -0.60);
    back.rotation.x = 0.62;
    back.castShadow = true;
    ch.add(back);
    [[-0.34, 0.85], [0.34, 0.85], [-0.34, -0.35], [0.34, -0.35]].forEach(([fx, fz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.05), matTrim);
      leg.position.set(fx, 0.14, fz);
      ch.add(leg);
    });
    resortRoot.add(ch);
  });

  // #1 The Steamship & Boat Dock (Reconstructed directly from fb-22-dock-motorboats-tower.jpg)
  const texDockPlanks = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#928270";
      ctx.fillRect(0, 0, s, s);
      const cols = 9;
      const w = s / cols;
      for (let i = 0; i < cols; i++) {
        const shade = 138 + ((i * 23) % 24) - 12;
        ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.90)}, ${Math.floor(shade * 0.78)})`;
        ctx.fillRect(i * w + 1.5, 0, w - 3, s);
        ctx.fillStyle = "#261f18";
        ctx.fillRect(i * w, 0, 2.5, s);
      }
    },
    1,
    3
  );
  const texDockTPlanks = texDockPlanks.clone();
  texDockTPlanks.center.set(0.5, 0.5);
  texDockTPlanks.rotation = Math.PI / 2;
  texDockTPlanks.repeat.set(1, 2.6);
  texDockTPlanks.needsUpdate = true;

  const texDockBump = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#c0c0c0";
      ctx.fillRect(0, 0, s, s);
      const cols = 9;
      const w = s / cols;
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = "#181818";
        ctx.fillRect(i * w, 0, 3, s);
        const jy = ((i * 173 + 60) % (s - 40)) + 20;
        ctx.fillRect(i * w, jy, w, 2);
      }
    },
    1,
    3,
    false
  );
  const texDockTBump = texDockBump.clone();
  texDockTBump.center.set(0.5, 0.5);
  texDockTBump.rotation = Math.PI / 2;
  texDockTBump.repeat.set(1, 2.6);
  texDockTBump.needsUpdate = true;

  // Sample individual clean sun-bleached planks from fb-22-dock-motorboats-tower.jpg (x=0.43..0.61, y=0.70..0.82)
  // and lay them as 9 straight planks with crisp dark gaps & staggered butt-joints
  {
    const dockImg = new Image();
    dockImg.crossOrigin = "anonymous";
    dockImg.onload = () => {
      const c = texDockPlanks.image;
      const ctx = c.getContext("2d");
      const s = c.width;
      const iw = dockImg.width;
      const ih = dockImg.height;
      const cols = 9;
      const pw = s / cols;

      // 4 clean source plank bands in the sunlit center-right of the photo
      const srcPlanks = [
        [0.44, 0.70, 0.042, 0.12],
        [0.49, 0.70, 0.042, 0.12],
        [0.54, 0.70, 0.040, 0.12],
        [0.41, 0.71, 0.038, 0.11],
      ];

      for (let i = 0; i < cols; i++) {
        const [sxN, syN, swN, shN] = srcPlanks[i % srcPlanks.length];
        const x0 = i * pw;
        // Draw vertically mirrored pair so each plank's grain tiles seamlessly along the pier
        ctx.drawImage(dockImg, iw * sxN, ih * syN, iw * swN, ih * shN, x0, 0, pw, s / 2);
        ctx.save();
        ctx.translate(x0, s);
        ctx.scale(1, -1);
        ctx.drawImage(dockImg, iw * sxN, ih * syN, iw * swN, ih * shN, 0, 0, pw, s / 2);
        ctx.restore();

        // Subtle per-plank sun-bleach / weathering tint variation
        const tintAlpha = ((i * 37) % 18) / 100;
        ctx.fillStyle = i % 2 === 0 ? `rgba(225,215,200,${tintAlpha})` : `rgba(60,50,40,${tintAlpha * 0.7})`;
        ctx.fillRect(x0, 0, pw, s);

        // Crisp dark gap between planks (signature look in fb-22-dock-motorboats-tower.jpg)
        ctx.fillStyle = "#221b15";
        ctx.fillRect(x0, 0, 3, s);

        // Staggered horizontal plank end-joint
        const jy = ((i * 173 + 60) % (s - 40)) + 20;
        ctx.fillStyle = "rgba(32,25,19,0.75)";
        ctx.fillRect(x0, jy, pw, 2);
      }

      texDockPlanks.needsUpdate = true;
      texDockTPlanks.needsUpdate = true;
    };
    dockImg.src = "images/fb/fb-22-dock-motorboats-tower.jpg";
  }
  const matDockPlank = new THREE.MeshStandardMaterial({
    map: texDockPlanks,
    bumpMap: texDockBump,
    bumpScale: 0.05,
    roughness: 0.88,
  });
  const matDockTPlank = new THREE.MeshStandardMaterial({
    map: texDockTPlanks,
    bumpMap: texDockTBump,
    bumpScale: 0.05,
    roughness: 0.88,
  });

  const dockGroup = new THREE.Group();
  const pierStartZ = shorelineZ(-42) - 1;
  const pierLen = 25;
  const pierBodyLen = pierLen - 1.9;
  const mainPier = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, pierBodyLen), matDockPlank);
  mainPier.position.set(-42, 0.44, pierStartZ + pierBodyLen / 2);
  mainPier.castShadow = true;
  mainPier.receiveShadow = true;
  dockGroup.add(mainPier);

  const dockT = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.32, 3.8), matDockTPlank);
  dockT.position.set(-42, 0.44, pierStartZ + pierLen);
  dockT.castShadow = true;
  dockT.receiveShadow = true;
  dockGroup.add(dockT);

  // White X-braced diving tower with upper railings, stepped stairs, and diving board
  const towerZ = pierStartZ + pierLen - 0.5;
  const txL = -43.1;
  const txR = -40.9;
  const tzF = towerZ - 0.85;
  const tzB = towerZ + 0.85;

  [
    [txL, tzF], [txR, tzF], [txL, tzB], [txR, tzB],
  ].forEach(([tx, tz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.4, 0.15), matTrim);
    post.position.set(tx, 2.75, tz);
    post.castShadow = true;
    dockGroup.add(post);
  });

  // Front & back diagonal X-bracing (signature silhouette in fb-22-dock-motorboats-tower.jpg!)
  [tzF, tzB].forEach((tz) => {
    [-0.68, 0.68].forEach((ang) => {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.2, 0.11), matTrim);
      brace.position.set(-42, 2.15, tz);
      brace.rotation.z = ang;
      brace.castShadow = true;
      dockGroup.add(brace);
    });
    // Upper crossbar + safety rail at top of tower
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.12), matTrim);
    midBar.position.set(-42, 3.7, tz);
    dockGroup.add(midBar);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 0.12), matTrim);
    topRail.position.set(-42, 4.9, tz);
    dockGroup.add(topRail);
  });

  // Diving platform + diving board extending out over Lake Joseph
  const divPlat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.9), matTrim);
  divPlat.position.set(-42, 3.75, towerZ);
  divPlat.castShadow = true;
  dockGroup.add(divPlat);

  const divBoard = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 2.6), matTrim);
  divBoard.position.set(-42, 3.84, towerZ + 1.4);
  divBoard.castShadow = true;
  dockGroup.add(divBoard);

  // Angled staircase with handrails on shoreward side
  for (let s = 0; s < 7; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.34), matTrim);
    step.position.set(-42, 0.9 + s * 0.42, tzF - 2.6 + s * 0.36);
    step.castShadow = true;
    dockGroup.add(step);
  }
  [-42.55, -41.45].forEach((hx) => {
    const hRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.9), matTrim);
    hRail.position.set(hx, 2.6, tzF - 1.35);
    hRail.rotation.x = 0.82;
    dockGroup.add(hRail);
  });

  // Dock pilings & wooden mooring cleats
  for (let pz = pierStartZ + 3; pz <= pierStartZ + pierLen; pz += 4.2) {
    [-43.5, -40.5].forEach((px) => {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.7, 8), matCedar);
      piling.position.set(px, 0.1, pz);
      piling.castShadow = true;
      dockGroup.add(piling);
    });
  }

  // Dock beach chairs & colorful folded towels
  [
    [-41.0, pierStartZ + 18.5, 0x3b7fb5],
    [-42.9, pierStartZ + 14.0, 0xd45b43],
  ].forEach(([tx, tz, col]) => {
    const towel = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.04, 1.65),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
    );
    towel.position.set(tx, 0.62, tz);
    dockGroup.add(towel);
  });

  // Sculpted 1970s Muskoka Runabouts moored on both sides of the dock
  function addRunabout(bx, bz, rotY, hullMat, hasWhiteCanopy = true, isOutboard = true) {
    const boat = new THREE.Group();
    boat.position.set(bx, -0.05, bz);
    boat.rotation.y = rotY;

    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.95, -2.5);
    hullShape.lineTo(0.95, -2.5);
    hullShape.lineTo(0.95, 0.9);
    hullShape.quadraticCurveTo(0.9, 2.2, 0, 2.8);
    hullShape.quadraticCurveTo(-0.9, 2.2, -0.95, 0.9);
    hullShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.72, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06 });
    hullGeo.rotateX(-Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.castShadow = true;
    boat.add(hull);

    // Cockpit interior + seats
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.25, 2.6), matRedRoof);
    cockpit.position.set(0, 0.68, -0.6);
    boat.add(cockpit);

    // Windshield frame
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.45, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xd9edf7, roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.7 })
    );
    windshield.position.set(0, 0.95, 0.55);
    windshield.rotation.x = -0.35;
    boat.add(windshield);

    if (hasWhiteCanopy) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 1.9), matTrim);
      canopy.position.set(0, 1.15, -0.45);
      canopy.castShadow = true;
      boat.add(canopy);
    }

    if (isOutboard) {
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.65, 0.48), matTrim);
      motor.position.set(0, 0.75, -2.65);
      boat.add(motor);
    }

    dockGroup.add(boat);
  }

  // Left boat: Red-and-white open bow runabout with white convertible top & outboard motor
  addRunabout(-45.5, pierStartZ + 14.5, 0.05, matRedRoof, true, true);
  // Right boat: Dark mahogany cabin cruiser with white cabin top
  addRunabout(-38.3, pierStartZ + 16.5, -0.05, matDarkTimber, true, false);

  tagInspectable(
    dockGroup,
    "#1 The Steamship & Boat Dock",
    "Weathered timber plank pier jutting into Lake Joseph with moored runabouts on both sides and the white X-braced diving tower at the end."
  );
  resortRoot.add(dockGroup);

  // Sailboat #217 on Lake Joseph (sculpted tapered hull + main & jib sails)
  const sailboat = new THREE.Group();
  const sbShape = new THREE.Shape();
  sbShape.moveTo(-0.85, -2.5);
  sbShape.lineTo(0.85, -2.5);
  sbShape.lineTo(0.9, 0.5);
  sbShape.quadraticCurveTo(0.8, 2.1, 0, 2.8);
  sbShape.quadraticCurveTo(-0.8, 2.1, -0.9, 0.5);
  sbShape.closePath();
  const sbHullGeo = new THREE.ExtrudeGeometry(sbShape, { depth: 0.65, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05 });
  sbHullGeo.rotateX(-Math.PI / 2);
  const sbHull = new THREE.Mesh(sbHullGeo, matTrim);
  sbHull.castShadow = true;
  sailboat.add(sbHull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7.6, 8), matDeck);
  mast.position.set(0, 3.8, 0);
  sailboat.add(mast);
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([0, 0.9, 0, 0, 7.2, 0, 0, 1.1, 3.6]), 3)
  );
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(
    sailGeo,
    new THREE.MeshStandardMaterial({ color: 0xfcfaf4, side: THREE.DoubleSide, roughness: 0.55 })
  );
  sail.castShadow = true;
  sailboat.add(sail);
  sailboat.position.set(-14, 0.0, 33);
  sailboat.rotation.y = 0.55;
  tagInspectable(sailboat, "Sailboat #217 on Cox Bay", "Featured on the cover of the Pinelands Resort brochure.");
  resortRoot.add(sailboat);

  // Floating Swim Raft
  const raft = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 4.4), matDeck);
  raft.position.set(24, -0.1, 28);
  raft.castShadow = true;
  tagInspectable(raft, "#25 Swimming Raft & Boats", "Offshore floating swim platform in Pinelands Bay.");
  resortRoot.add(raft);

  // =========================================================================
  // #18 PINELANDS MAIN LODGE (Set back at top of sweeping lawn as in aerial photo)
  // =========================================================================
  const lodge = new THREE.Group();
  lodge.position.set(14, getTerrainHeight(14, -35), -35);
  lodge.rotation.y = -0.05;

  function makeGableRoof(width, height, depth, material) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(0, height);
    shape.lineTo(width / 2, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeMansardCap(baseSize, topSize, height, material) {
    const geo = new THREE.CylinderGeometry(topSize * 0.72, baseSize * 0.72, height, 4);
    geo.rotateY(Math.PI / 4);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
  }

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(27.2, 1.35, 13.8), matDarkSkirt);
  skirt.position.set(-0.8, 0.68, 1.6);
  skirt.receiveShadow = true;
  lodge.add(skirt);

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(25.0, 6.4, 10.0), [
    matWhiteWall,
    matWhiteWall,
    matWhiteWall,
    matWhiteWall,
    matLodgeClapboardPhoto,
    matWhiteWall,
  ]);
  mainBody.position.set(0, 4.5, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  lodge.add(mainBody);

  const mainGable = makeGableRoof(11.4, 3.6, 26.2, matRedRoof);
  mainGable.rotation.y = Math.PI / 2;
  mainGable.position.set(0, 7.7, 0);
  lodge.add(mainGable);

  const westWing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4.6, 8.6), matWhiteWall);
  westWing.position.set(-14.2, 3.6, 0.2);
  westWing.castShadow = true;
  lodge.add(westWing);
  const westWingRoof = makeGableRoof(9.6, 2.2, 4.8, matRedRoof);
  westWingRoof.rotation.y = Math.PI / 2;
  westWingRoof.position.set(-14.2, 5.9, 0.2);
  lodge.add(westWingRoof);

  // 4 Signature Mansard Towers + Dormers (raised cleanly above the main roof slope as in pinelands-main-lodge.jpg)
  [
    { x: -9.8, z: 3.6, w: 3.3, h: 8.8, capH: 2.7 },
    { x: -2.6, z: 4.0, w: 3.6, h: 10.2, capH: 3.1 },
    { x: 4.0, z: 3.7, w: 3.4, h: 9.2, capH: 2.8 },
    { x: 10.6, z: 3.6, w: 3.3, h: 8.6, capH: 2.6 },
  ].forEach(({ x, z, w, h, capH }) => {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), matWhiteWall);
    shaft.position.set(x, 1.3 + h / 2, z);
    shaft.castShadow = true;
    lodge.add(shaft);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.22, w + 0.35), matTrim);
    cornice.position.set(x, 1.3 + h, z);
    lodge.add(cornice);

    const cap = makeMansardCap(w + 0.3, w * 0.42, capH, matRedRoof);
    cap.position.set(x, 1.4 + h + capH / 2, z);
    lodge.add(cap);

    const dormerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.7), matTrim);
    dormerFrame.position.set(x, 1.4 + h + 0.85, z + w * 0.42);
    lodge.add(dormerFrame);
    const dormerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.0, 0.12), matWindow);
    dormerGlass.position.set(x, 1.4 + h + 0.85, z + w * 0.42 + 0.32);
    lodge.add(dormerGlass);
  });

  // 4 Smaller Gable Roof Dormers (windows 2, 3, 6, and 7 — raised cleanly out of the roof slope)
  [-6.8, -5.0, 6.4, 8.4].forEach((dx) => {
    const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 1.6), matTrim);
    dBox.position.set(dx, 9.45, 3.9);
    lodge.add(dBox);
    const dRoof = makeGableRoof(1.4, 0.7, 1.85, matRedRoof);
    dRoof.position.set(dx, 10.12, 3.9);
    lodge.add(dRoof);
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.95, 0.1), matWindow);
    dWin.position.set(dx, 9.45, 4.71);
    lodge.add(dWin);
  });

  // Central Entrance Gable Pediment (white face + red roof border + decorative red king-post truss from pinelands-main-lodge.jpg!)
  const centerSunroom = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.2, 2.2), matTrim);
  centerSunroom.position.set(-2.6, 4.9, 5.4);
  lodge.add(centerSunroom);
  const centerSunWin = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.45, 0.14), matWindow);
  centerSunWin.position.set(-2.6, 5.0, 6.52);
  lodge.add(centerSunWin);
  const centerGableOuter = makeGableRoof(4.3, 1.65, 2.6, matRedRoof);
  centerGableOuter.position.set(-2.6, 6.0, 5.4);
  lodge.add(centerGableOuter);
  const centerGableWhite = makeGableRoof(3.7, 1.38, 0.18, matTrim);
  centerGableWhite.position.set(-2.6, 6.02, 6.66);
  lodge.add(centerGableWhite);
  // Decorative red king-post & struts on the central white gable
  const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.25, 0.1), matRedRoof);
  kingPost.position.set(-2.6, 6.65, 6.76);
  lodge.add(kingPost);
  [-0.55, 0.55].forEach((ang) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.9, 0.1), matRedRoof);
    strut.position.set(-2.6 + (ang > 0 ? 0.38 : -0.38), 6.45, 6.76);
    strut.rotation.z = ang;
    lodge.add(strut);
  });

  // Enclosed Ground-Floor Veranda
  const verandaBody = new THREE.Mesh(new THREE.BoxGeometry(27.0, 2.6, 3.6), [
    matWhiteWall,
    matWhiteWall,
    matWhiteWall,
    matWhiteWall,
    matVerandaPhoto,
    matWhiteWall,
  ]);
  verandaBody.position.set(-0.8, 2.65, 6.6);
  verandaBody.castShadow = true;
  lodge.add(verandaBody);
  const verandaRoof = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.32, 4.1), matRedRoof);
  verandaRoof.position.set(-0.8, 4.08, 6.6);
  verandaRoof.castShadow = true;
  lodge.add(verandaRoof);

  for (let wx = -13.2; wx <= 11.4; wx += 1.65) {
    if (Math.abs(wx + 2.6) < 1.5) continue;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.45, 0.14), matWindow);
    pane.position.set(wx, 2.85, 8.42);
    lodge.add(pane);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), matTrim);
    mullion.position.set(wx - 0.82, 2.65, 8.43);
    lodge.add(mullion);
  }

  // Second-floor & tower facade windows (matching pinelands-main-lodge.jpg!)
  [-14.2, -9.8, -8.0, -6.2, 4.0, 6.2, 8.2, 10.6].forEach((wx) => {
    const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.45, 0.14), matWindow);
    const wz = [-9.8, 4.0, 10.6].includes(wx) ? 5.15 : 5.02;
    w2.position.set(wx, 5.5, wz);
    lodge.add(w2);
  });

  // Yellow Scalloped Entrance Awning + Black Colonial Lanterns + Glass-Paneled Red Double Doors
  const awning = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.45, 2.2, 16, 1, false, 0, Math.PI),
    matYellow
  );
  awning.rotation.z = Math.PI / 2;
  awning.rotation.y = Math.PI / 2;
  awning.position.set(-2.6, 3.25, 8.6);
  awning.castShadow = true;
  lodge.add(awning);

  // Two black wrought-iron carriage lanterns flanking the yellow awning (seen in fb-01-staff-late80s.jpg!)
  const matIron = new THREE.MeshStandardMaterial({ color: 0x1a1c1b, roughness: 0.45, metalness: 0.65 });
  const matLanternGlow = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 0.8,
  });
  glowingWindows.push(matLanternGlow);
  [-4.25, -0.95].forEach((lx) => {
    const lBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.24), matLanternGlow);
    lBody.position.set(lx, 3.75, 8.56);
    lodge.add(lBody);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 4), matIron);
    lCap.rotation.y = Math.PI / 4;
    lCap.position.set(lx, 4.0, 8.56);
    lodge.add(lCap);
  });

  const redDoor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.2, 0.15), matRedRoof);
  redDoor.position.set(-2.6, 2.45, 8.44);
  lodge.add(redDoor);
  [-3.05, -2.15].forEach((dx) => {
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.18), matWindow);
    doorGlass.position.set(dx, 2.55, 8.45);
    lodge.add(doorGlass);
  });

  // Raised Front Entrance Landing + Left-Descending White Stairs (exact match to fb-01-staff-late80s.jpg & pinelands-main-lodge.jpg!)
  const landingUnder = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.2, 2.4), matDarkSkirt);
  landingUnder.position.set(-2.6, 0.6, 9.6);
  lodge.add(landingUnder);
  const frontLanding = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 2.6), matDeck);
  frontLanding.position.set(-2.6, 1.28, 9.6);
  frontLanding.castShadow = true;
  lodge.add(frontLanding);

  // White front railing across landing (where late-80s staff leaned in fb-01-staff-late80s.jpg!)
  const landRailTop = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 0.12), matTrim);
  landRailTop.position.set(-2.6, 2.15, 10.82);
  lodge.add(landRailTop);
  const landRailMid = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 0.08), matTrim);
  landRailMid.position.set(-2.6, 1.72, 10.82);
  lodge.add(landRailMid);
  [-4.8, -3.3, -1.8, -0.4].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, 0.14), matTrim);
    post.position.set(px, 1.75, 10.82);
    lodge.add(post);
  });

  // 5 wooden treads descending to the LEFT (west) down to the front walkway
  for (let s = 0; s < 5; s++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 2.2), matDeck);
    tread.position.set(-5.05 - s * 0.42, 1.12 - s * 0.22, 9.6);
    tread.castShadow = true;
    lodge.add(tread);
  }
  [8.55, 10.65].forEach((rz) => {
    const sRail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.1), matTrim);
    sRail.position.set(-5.95, 1.52, rz);
    sRail.rotation.z = 0.46;
    lodge.add(sRail);
    const botPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), matTrim);
    botPost.position.set(-7.0, 0.48, rz);
    lodge.add(botPost);
  });

  // Veranda railing posts & top rail across the full facade
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(27.0, 0.1, 0.12), matTrim);
  railTop.position.set(-0.8, 1.95, 8.55);
  lodge.add(railTop);
  for (let px = -14.0; px <= 12.0; px += 2.0) {
    if (Math.abs(px + 2.6) < 2.3) continue;
    const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), matTrim);
    vPost.position.set(px, 1.6, 8.55);
    lodge.add(vPost);
  }

  // Exterior White Metal Fire Escapes on Far-Left & Far-Right Gable Ends (visible in pinelands-main-lodge.jpg!)
  [-16.45, 12.65].forEach((fx) => {
    const feCol1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.2, 0.08), matTrim);
    feCol1.position.set(fx, 3.8, 1.5);
    lodge.add(feCol1);
    const feCol2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.2, 0.08), matTrim);
    feCol2.position.set(fx, 3.8, -1.5);
    lodge.add(feCol2);
    [2.6, 5.2].forEach((fy) => {
      const fePlat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 3.2), matTrim);
      fePlat.position.set(fx, fy, 0);
      lodge.add(fePlat);
    });
    const feDiag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 3.6), matTrim);
    feDiag.position.set(fx, 3.9, 0);
    feDiag.rotation.x = 0.72;
    lodge.add(feDiag);
  });

  // Green Wooden Picnic / Ping-Pong Table on Front-Left Grass Lawn (with 4 legs, clear of clay tennis court)
  const pingPong = new THREE.Group();
  pingPong.position.set(-7.5, getTerrainHeight(-7.5, -15.5), -15.5);
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.08, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x2f593b, roughness: 0.85 })
  );
  tableTop.position.y = 0.76;
  tableTop.castShadow = true;
  pingPong.add(tableTop);
  [[-1.0, -0.52], [1.0, -0.52], [-1.0, 0.52], [1.0, 0.52]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.08), matDarkTimber);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    pingPong.add(leg);
  });
  resortRoot.add(pingPong);

  [-5.5, 7.0].forEach((cx) => {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.0, 0.95), matBrick);
    chim.position.set(cx, 10.6, -1.2);
    chim.castShadow = true;
    lodge.add(chim);
  });

  tagInspectable(
    lodge,
    "#18 Pinelands Main Lodge (1902 Belmont House)",
    "Three-storey white clapboard lodge with four truncated red mansard towers, roof dormers, central gabled sunroom, enclosed veranda, and yellow entrance awning."
  );
  resortRoot.add(lodge);

  // =========================================================================
  // TERRACES, BOATHOUSE & NAMED COTTAGES (True to 27-point Map & Postcard)
  // =========================================================================
  function addTerraceRow(x, z, length, title, desc, bodyMat = matCedar, frontMat = null) {
    const grp = new THREE.Group();
    const y = getTerrainHeight(x, z);
    grp.position.set(x, y, z);

    const matArr = frontMat
      ? [bodyMat, bodyMat, bodyMat, bodyMat, frontMat, bodyMat]
      : bodyMat;
    const body = new THREE.Mesh(new THREE.BoxGeometry(length, 3.0, 5.2), matArr);
    body.position.y = 1.5;
    body.castShadow = true;
    body.receiveShadow = true;
    grp.add(body);

    const roof = makeGableRoof(5.9, 1.3, length + 0.8, matRedRoof);
    roof.rotation.y = Math.PI / 2;
    roof.position.y = 3.0;
    grp.add(roof);

    // Individual picture windows & doors along front
    const bays = Math.max(2, Math.floor(length / 3.2));
    for (let i = 0; i < bays; i++) {
      const wx = -length / 2 + 1.8 + i * (length / bays);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 0.12), matWindow);
      win.position.set(wx, 1.65, 2.62);
      grp.add(win);
    }

    const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.35, 2.3), matDeck);
    deck.position.set(0, 0.55, 3.6);
    deck.castShadow = true;
    grp.add(deck);

    const deckRail = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.1), matTrim);
    deckRail.position.set(0, 1.25, 4.7);
    grp.add(deckRail);

    tagInspectable(grp, title, desc);
    resortRoot.add(grp);
    return grp;
  }

  // #22 Belmont Terrace & #20 Hillside Terrace (-1.57 rad / -90° running from near east end of lodge straight toward the lake)
  const belmontGrp = addTerraceRow(
    35,
    -10.5,
    22,
    "#22 Belmont Terrace",
    "Single-storey cedar-clad lakeside terrace with pitched red roof, picture windows, raised wooden deck, and patio tables.",
    matCedar,
    matBelmontFacade
  );
  belmontGrp.rotation.y = -1.57;
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.65, 10), matYellow);
  umbrella.position.set(31.5, getTerrainHeight(31.5, -15.5) + 2.1, -15.5);
  umbrella.castShadow = true;
  resortRoot.add(umbrella);

  // #20 Hillside Terrace & #21 Treetops (parallel upslope directly east/behind Belmont Terrace)
  const hillsideGrp = new THREE.Group();
  hillsideGrp.position.set(43, getTerrainHeight(43, -11.5), -11.5);
  hillsideGrp.rotation.y = -1.57;
  const hsBody = new THREE.Mesh(new THREE.BoxGeometry(24, 5.2, 5.6), [
    matDarkTimber,
    matDarkTimber,
    matDarkTimber,
    matDarkTimber,
    matHillsideFacade,
    matDarkTimber,
  ]);
  hsBody.position.y = 2.6;
  hsBody.castShadow = true;
  hsBody.receiveShadow = true;
  hillsideGrp.add(hsBody);
  const hsRoof = makeGableRoof(6.4, 1.6, 25.0, matDarkRoof);
  hsRoof.rotation.y = Math.PI / 2;
  hsRoof.position.y = 5.2;
  hillsideGrp.add(hsRoof);
  const hsBalcony = new THREE.Mesh(new THREE.BoxGeometry(24, 0.25, 1.8), matDeck);
  hsBalcony.position.set(0, 2.6, 3.5);
  hillsideGrp.add(hsBalcony);
  for (let hx = -10; hx <= 10; hx += 2.5) {
    const hw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 0.12), matWindow);
    hw.position.set(hx, 3.8, 2.84);
    hillsideGrp.add(hw);
  }
  tagInspectable(
    hillsideGrp,
    "#20 Hillside Terrace & #21 Treetops",
    "Two-storey dark-stained timber wing behind Belmont Terrace with upper balcony walkway and Treetops suite at the east end."
  );
  resortRoot.add(hillsideGrp);

  // #2 Lakeview Boathouse & #3 Cedar Terrace (angled along western dock shoreline & drive)
  const boathouseGrp = addTerraceRow(-47, 3, 9.5, "#2 Lakeview Cottage", "Two-storey dark-timber waterfront cottage right beside #1 The Dock.", matDarkTimber, matBoathouseFacade);
  boathouseGrp.rotation.y = 0.55;
  const cedarGrp = addTerraceRow(-45, -7, 13, "#3 Cedar Terrace", "Long low single-storey cedar motel strip along the western drive.", matCedar, matBelmontFacade);
  cedarGrp.rotation.y = 0.65;

  // Named Muskoka Cottages positioned accurately from aerial photo & 27-point map
  function addMuskokaCottage(cx, cz, rotY, name, desc) {
    const cot = new THREE.Group();
    cot.position.set(cx, getTerrainHeight(cx, cz), cz);
    cot.rotation.y = rotY;

    const wall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.5, 4.0), matCedar);
    wall.position.y = 1.25;
    wall.castShadow = true;
    wall.receiveShadow = true;
    cot.add(wall);

    const roof = makeGableRoof(4.8, 1.6, 4.6, matRedRoof);
    roof.position.y = 2.5;
    cot.add(roof);

    const porch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 1.4), matDeck);
    porch.position.set(0, 0.14, 2.6);
    cot.add(porch);
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.5), matRedRoof);
    porchRoof.position.set(0, 2.15, 2.6);
    cot.add(porchRoof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 0.12), matWindow);
    win.position.set(0, 1.4, 2.02);
    cot.add(win);

    tagInspectable(cot, name, desc);
    resortRoot.add(cot);
  }

  addMuskokaCottage(-44, -18, 0.72, "#4 Maple Cottage", "Cozy gabled cabin tucked into the pines west of the drive, facing the road.");
  addMuskokaCottage(-46, -27, 0.68, "#5 Hemlock Cottage", "Classic Muskoka cabin tucked in the western pine grove along the drive.");
  addMuskokaCottage(-34, -29, -0.35, "#6 Birch Cottage", "Single-storey gabled cabin east of the western drive overlooking the lawn.");
  addMuskokaCottage(-30, -14, 0.35, "#12 Oak Cottage", "Gabled cottage beside the sweeping gravel road overlooking the central lawn.");
  addMuskokaCottage(-64, -64, 0.2, "#10 Magnolia Cottage", "Upper pine-grove cottage just north of #9 Heated Outdoor Pool.");
  addMuskokaCottage(-54, -66, 0.1, "#11 Honeysuckle Cottage", "Northernmost hillside cottage above the outdoor pool.");

  // #26 Sports & Entertainment Pavilion (tucked back uphill west among the pines)
  const pavilion = new THREE.Group();
  pavilion.position.set(-28, getTerrainHeight(-28, -32), -32);
  const pavBody = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.0, 3.1, 16), matWhiteWall);
  pavBody.position.y = 1.55;
  pavBody.castShadow = true;
  pavilion.add(pavBody);
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.2, 16), matDarkRoof);
  pavRoof.position.y = 4.2;
  pavRoof.castShadow = true;
  pavilion.add(pavRoof);
  tagInspectable(
    pavilion,
    "#26 Sports & Entertainment Pavilion",
    "Circular theatre and dance hall tucked among the pines west of the Main Lodge—the final structure lost to fire in July 2019."
  );
  resortRoot.add(pavilion);

  // #9 True Kidney-Shaped Heated Outdoor Pool (Upper northwest clearing as seen in top-left of aerial photo!)
  const poolGroup = new THREE.Group();
  poolGroup.position.set(-56, getTerrainHeight(-56, -58) + 0.12, -58);

  const kidneyShape = new THREE.Shape();
  kidneyShape.moveTo(-4.2, 0);
  kidneyShape.bezierCurveTo(-4.4, 2.8, -1.2, 3.2, 0.2, 1.8);
  kidneyShape.bezierCurveTo(1.5, 0.6, 2.6, 2.8, 4.4, 1.6);
  kidneyShape.bezierCurveTo(5.6, 0.6, 4.8, -2.5, 2.0, -2.6);
  kidneyShape.bezierCurveTo(-0.5, -2.7, -3.9, -2.8, -4.2, 0);

  const poolDeck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.36, 8.6), matTrim);
  poolDeck.receiveShadow = true;
  poolGroup.add(poolDeck);

  const poolGeo = new THREE.ExtrudeGeometry(kidneyShape, { depth: 0.3, bevelEnabled: false });
  poolGeo.rotateX(-Math.PI / 2);
  const poolWater = new THREE.Mesh(poolGeo, matPoolWater);
  poolWater.position.set(0, 0.1, 0);
  poolGroup.add(poolWater);
  tagInspectable(poolGroup, "#9 Heated Outdoor Pool", "Kidney-shaped outdoor swimming pool in the sunny upper northwest clearing.");
  resortRoot.add(poolGroup);

  // #8 Fenced Asphalt Tennis Courts (Right below #9 Pool in top-left of aerial photo!)
  const tennisGrp = new THREE.Group();
  tennisGrp.position.set(-58, getTerrainHeight(-58, -46) + 0.25, -46);
  const tennis = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.25, 10),
    new THREE.MeshStandardMaterial({ color: 0x2b5949, roughness: 0.88 })
  );
  tennis.receiveShadow = true;
  tennisGrp.add(tennis);
  const courtLines = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 0.04, 8.2),
    new THREE.MeshStandardMaterial({ color: 0xf4f0e6, wireframe: true })
  );
  courtLines.position.y = 0.14;
  tennisGrp.add(courtLines);
  const net = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.9, 9.2),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 })
  );
  net.position.y = 0.55;
  net.castShadow = true;
  tennisGrp.add(net);
  tagInspectable(tennisGrp, "#8 Asphalt Tennis Courts", "Double fenced tennis courts just below the outdoor pool.");
  resortRoot.add(tennisGrp);

  // #15 Barco Dust Red Clay Tennis Court (granular terracotta clay, regulation white lines, net posts & woven mesh net)
  const texRedClayCourt = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#a34d36";
      ctx.fillRect(0, 0, s, s);
      // Subtle court-drag brushing & granular red-clay dust
      for (let i = 0; i < 18000; i++) {
        const px = rand() * s;
        const py = rand() * s;
        ctx.fillStyle = rand() > 0.5 ? "rgba(196,108,78,0.34)" : "rgba(118,48,32,0.30)";
        ctx.fillRect(px, py, 2, 2);
      }
      // Slight wear along baselines
      ctx.fillStyle = "rgba(130,55,38,0.16)";
      ctx.fillRect(s * 0.06, s * 0.14, s * 0.08, s * 0.72);
      ctx.fillRect(s * 0.86, s * 0.14, s * 0.08, s * 0.72);

      // Regulation white court lines (court runs along X = horizontal on canvas)
      ctx.strokeStyle = "#f4efe4";
      ctx.lineWidth = 4;
      const xL = s * 0.09, xR = s * 0.91, yT = s * 0.12, yB = s * 0.88;
      const yST = s * 0.21, ySB = s * 0.79; // singles sidelines
      const xSL = s * 0.28, xSR = s * 0.72; // service lines
      ctx.strokeRect(xL, yT, xR - xL, yB - yT); // doubles outer
      ctx.beginPath();
      ctx.moveTo(xL, yST); ctx.lineTo(xR, yST); // top singles
      ctx.moveTo(xL, ySB); ctx.lineTo(xR, ySB); // bottom singles
      ctx.moveTo(xSL, yST); ctx.lineTo(xSL, ySB); // left service line
      ctx.moveTo(xSR, yST); ctx.lineTo(xSR, ySB); // right service line
      ctx.moveTo(xSL, s * 0.5); ctx.lineTo(xSR, s * 0.5); // center service line
      ctx.moveTo(xL, s * 0.5); ctx.lineTo(xL + 10, s * 0.5); // left center mark
      ctx.moveTo(xR - 10, s * 0.5); ctx.lineTo(xR, s * 0.5); // right center mark
      ctx.stroke();
    },
    1,
    1
  );
  const texTennisNet = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      // White top net-tape band
      ctx.fillStyle = "#f4f2eb";
      ctx.fillRect(0, 0, s, 10);
      // Woven dark mesh grid
      ctx.strokeStyle = "#1d221f";
      ctx.lineWidth = 2;
      for (let x = 0; x <= s; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, 10);
        ctx.lineTo(x, s);
        ctx.stroke();
      }
      for (let y = 10; y <= s; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(s, y);
        ctx.stroke();
      }
    },
    6,
    1
  );

  const clayTennisGrp = new THREE.Group();
  clayTennisGrp.position.set(1, getTerrainHeight(1, -15) + 0.04, -15);
  const matRedClaySide = new THREE.MeshStandardMaterial({ color: 0x8f432e, roughness: 0.95 });
  const matRedClayTop = new THREE.MeshStandardMaterial({
    map: texRedClayCourt,
    bumpMap: texRedClayCourt,
    bumpScale: 0.025,
    roughness: 0.94,
  });
  const clayPad = new THREE.Mesh(
    new THREE.BoxGeometry(12.5, 0.28, 8.2),
    [matRedClaySide, matRedClaySide, matRedClayTop, matRedClaySide, matRedClaySide, matRedClaySide]
  );
  clayPad.position.y = -0.06;
  clayPad.receiveShadow = true;
  clayTennisGrp.add(clayPad);

  // Dark green net posts + woven mesh tennis net with white top band
  [-3.95, 3.95].forEach((pz) => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.96, 8),
      new THREE.MeshStandardMaterial({ color: 0x1d3324, roughness: 0.55 })
    );
    post.position.set(0, 0.52, pz);
    post.castShadow = true;
    clayTennisGrp.add(post);
  });
  const clayNet = new THREE.Mesh(
    new THREE.PlaneGeometry(7.9, 0.78),
    new THREE.MeshStandardMaterial({
      map: texTennisNet,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.8,
    })
  );
  clayNet.rotation.y = Math.PI / 2;
  clayNet.position.y = 0.50;
  clayNet.castShadow = true;
  clayTennisGrp.add(clayNet);

  // Dark-green chain-link perimeter fence + open gate facing the central lawn
  const texChainLink = makeCanvasTexture(
    128,
    (ctx, s) => {
      ctx.clearRect(0, 0, s, s);
      ctx.strokeStyle = "#364a3b";
      ctx.lineWidth = 2.0;
      for (let i = -s; i < s * 2; i += 24) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + s, s);
        ctx.moveTo(i + s, 0);
        ctx.lineTo(i, s);
        ctx.stroke();
      }
    },
    10,
    4
  );
  const matFencePost = new THREE.MeshStandardMaterial({ color: 0x1d3324, roughness: 0.55 });
  const matFenceMesh = new THREE.MeshStandardMaterial({
    map: texChainLink,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.65,
  });
  const fH = 2.25;
  const fW = 6.25;
  const fD = 4.1;
  const addFenceRun = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rotY = -Math.atan2(z2 - z1, x2 - x1);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, fH), matFenceMesh);
    panel.position.set((x1 + x2) / 2, fH / 2 + 0.08, (z1 + z2) / 2);
    panel.rotation.y = rotY;
    panel.castShadow = true;
    panel.userData.skipDepthWall = true;
    clayTennisGrp.add(panel);
    [fH + 0.08, 0.10].forEach((ry) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), matFencePost);
      rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = rotY;
      clayTennisGrp.add(rail);
    });
  };
  // North, West, East, and South (split at gate x = -2.9 .. -1.5)
  addFenceRun(-fW, -fD, fW, -fD);
  addFenceRun(-fW, -fD, -fW, fD);
  addFenceRun(fW, -fD, fW, fD);
  addFenceRun(-fW, fD, -2.9, fD);
  addFenceRun(-1.5, fD, fW, fD);
  // Fence posts at corners, midpoints, and gate jambs
  [
    [-fW, -fD], [0, -fD], [fW, -fD],
    [-fW, 0], [fW, 0],
    [-fW, fD], [-2.9, fD], [-1.5, fD], [2.4, fD], [fW, fD],
  ].forEach(([px, pz]) => {
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, fH + 0.14, 6), matFencePost);
    fp.position.set(px, (fH + 0.14) / 2, pz);
    fp.castShadow = true;
    clayTennisGrp.add(fp);
  });
  // Swung-open gate leaf hinged at (-2.9, fD)
  const gatePivot = new THREE.Group();
  gatePivot.position.set(-2.9, 0.08, fD);
  gatePivot.rotation.y = -0.95;
  const gatePanel = new THREE.Mesh(new THREE.PlaneGeometry(1.38, fH - 0.12), matFenceMesh);
  gatePanel.position.set(0.69, (fH - 0.12) / 2, 0);
  gatePanel.castShadow = true;
  gatePanel.userData.skipDepthWall = true;
  gatePivot.add(gatePanel);
  const gateTop = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.06), matFencePost);
  gateTop.position.set(0.7, fH - 0.12, 0);
  gatePivot.add(gateTop);
  const gateEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, fH - 0.1, 6), matFencePost);
  gateEdge.position.set(1.38, (fH - 0.1) / 2, 0);
  gatePivot.add(gateEdge);
  clayTennisGrp.add(gatePivot);
  tagInspectable(
    clayTennisGrp,
    "#15 Barco Dust Clay Tennis Court",
    "Red clay tennis court with regulation white lines and woven net directly in front and to the left of the Main Lodge."
  );
  resortRoot.add(clayTennisGrp);

  // #16 Beach Volleyball Sand Court (with rippled sand texture, timber border, boundary lines, poles & net)
  const texVolleySand = makeCanvasTexture(
    512,
    (ctx, s) => {
      ctx.fillStyle = "#e2cfa6";
      ctx.fillRect(0, 0, s, s);
      // Soft wind/foot-raked sand ripples
      for (let y = 0; y < s; y += 6) {
        const wave = Math.sin((y / s) * Math.PI * 16) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(178,150,104,${0.12 + wave * 0.14})`;
        ctx.fillRect(0, y, s, 3);
      }
      // Fine warm sand grains & tiny pebbles
      for (let i = 0; i < 16000; i++) {
        const px = rand() * s;
        const py = rand() * s;
        ctx.fillStyle = rand() > 0.45 ? "rgba(250,240,215,0.45)" : "rgba(155,126,82,0.38)";
        ctx.fillRect(px, py, 2, 2);
      }
    },
    2,
    1.5
  );
  const volleyGrp = new THREE.Group();
  volleyGrp.position.set(-2, 0, -5.5);
  const vGeo = new THREE.PlaneGeometry(9.5, 6.2, 16, 12);
  vGeo.rotateX(-Math.PI / 2);
  const vPos = vGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const wx = -2 + vPos.getX(i);
    const wz = -5.5 + vPos.getZ(i);
    vPos.setY(i, getTerrainHeight(wx, wz) + 0.09);
  }
  vGeo.computeVertexNormals();
  const volleyCourt = new THREE.Mesh(
    vGeo,
    new THREE.MeshStandardMaterial({
      map: texVolleySand,
      bumpMap: texVolleySand,
      bumpScale: 0.06,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    })
  );
  volleyCourt.receiveShadow = true;
  volleyGrp.add(volleyCourt);
  // Clean outer court boundary + center line flush on the sand (no wireframe grid diagonals)
  const linePts = [
    [-4.3, -2.6], [4.3, -2.6],
    [4.3, -2.6], [4.3, 2.6],
    [4.3, 2.6], [-4.3, 2.6],
    [-4.3, 2.6], [-4.3, -2.6],
    [0, -2.6], [0, 2.6],
  ].map(([lx, lz]) => new THREE.Vector3(lx, getTerrainHeight(-2 + lx, -5.5 + lz) + 0.105, lz));
  const vLines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: 0xf7f4eb })
  );
  volleyGrp.add(vLines);
  const vBaseY = getTerrainHeight(-2, -5.5);
  [-3.2, 3.2].forEach((vz) => {
    const vPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 2.35, 8),
      new THREE.MeshStandardMaterial({ color: 0x26382c, roughness: 0.55 })
    );
    vPole.position.set(0, getTerrainHeight(-2, -5.5 + vz) + 1.18, vz);
    vPole.castShadow = true;
    volleyGrp.add(vPole);
  });
  const vNet = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 0.85),
    new THREE.MeshStandardMaterial({
      map: texTennisNet,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.8,
    })
  );
  vNet.rotation.y = Math.PI / 2;
  vNet.position.set(0, vBaseY + 1.85, 0);
  vNet.castShadow = true;
  volleyGrp.add(vNet);
  tagInspectable(volleyGrp, "#16 Volleyball Court", "Central lawn volleyball court just below the Barco Dust clay tennis court.");
  resortRoot.add(volleyGrp);

  const spaGrp = new THREE.Group();
  spaGrp.position.set(-1.5, getTerrainHeight(-1.5, 1.2) + 0.1, 1.2);
  const spaDeck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.45, 4.6), matDeck);
  spaDeck.receiveShadow = true;
  spaDeck.castShadow = true;
  spaGrp.add(spaDeck);
  const spaTub = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.55, 8), matPoolWater);
  spaTub.position.y = 0.25;
  spaGrp.add(spaTub);
  tagInspectable(
    spaGrp,
    "#17 Outdoor Whirlpool Spa",
    "Raised cedar hot-tub deck and lounge area on the central lawn overlooking Lake Joseph."
  );
  resortRoot.add(spaGrp);

  // #27 Children's Playground — Classic 1970s Stainless-Steel & Red Tubular Playground Slide
  const playGrp = new THREE.Group();
  playGrp.position.set(-18, getTerrainHeight(-18, 1.5), 1.5);
  const matSlideSteel = new THREE.MeshStandardMaterial({ color: 0xdbe2e6, metalness: 0.85, roughness: 0.22 });
  const matSlideRed = new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.45, metalness: 0.25 });

  // Angled rear ladder rails + 7 rungs climbing to y=2.1
  const ladLen = Math.hypot(1.05, 2.1);
  const ladAng = Math.atan2(1.05, 2.1);
  [-0.28, 0.28].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, ladLen, 6), matSlideRed);
    rail.position.set(lx, 1.05, -0.525);
    rail.rotation.x = ladAng;
    rail.castShadow = true;
    playGrp.add(rail);
    // Vertical support post under top platform + safety handrail loop
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.65, 6), matSlideRed);
    post.position.set(lx, 1.325, 0.05);
    post.castShadow = true;
    playGrp.add(post);
    const handRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.55), matSlideRed);
    handRail.position.set(lx, 2.65, -0.18);
    playGrp.add(handRail);
  });
  for (let r = 1; r <= 7; r++) {
    const rt = r / 8;
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), matSlideSteel);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, rt * 2.1, -1.05 + rt * 1.05);
    rung.castShadow = true;
    playGrp.add(rung);
  }
  // Small top platform
  const topPlat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.42), matSlideSteel);
  topPlat.position.set(0, 2.10, 0.05);
  topPlat.castShadow = true;
  playGrp.add(topPlat);

  // Curved S-dip stainless-steel slide chute + raised red side rails
  const chuteSegs = [
    [0.24, 2.08, 0.65, 1.65],
    [1.15, 1.48, 1.55, 0.65],
    [2.15, 0.62, 1.35, 0.22],
    [2.95, 0.34, 0.72, 0.04],
  ];
  let prevZ = 0.22, prevY = 2.10;
  chuteSegs.forEach(([nz, ny]) => {
    const dz = nz - prevZ;
    const dy = ny - prevY;
    const segLen = Math.hypot(dz, dy) + 0.04;
    const segAng = -Math.atan2(dy, dz);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.04, segLen), matSlideSteel);
    seg.position.set(0, (prevY + ny) / 2, (prevZ + nz) / 2);
    seg.rotation.x = segAng;
    seg.castShadow = true;
    playGrp.add(seg);
    [-0.29, 0.29].forEach((rx) => {
      const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, segLen), matSlideRed);
      sRail.position.set(rx, (prevY + ny) / 2 + 0.06, (prevZ + nz) / 2);
      sRail.rotation.x = segAng;
      sRail.castShadow = true;
      playGrp.add(sRail);
    });
    prevZ = nz;
    prevY = ny;
  });
  // Run-out end support leg
  const endLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 6), matSlideRed);
  endLeg.position.set(0, 0.18, 2.85);
  endLeg.castShadow = true;
  playGrp.add(endLeg);

  tagInspectable(playGrp, "#27 Children's Playground", "Classic 1970s stainless-steel and red tubular playground slide on the lakeside lawn.");
  resortRoot.add(playGrp);

  // #7 West Parking & #19 Lodge Rear Parking gravel pads (from 27-point map)
  [
    [-33, -21, 9, 6, "#7 West Parking Area"],
    [6, -44, 14, 6, "#19 Main Lodge Rear Parking"],
  ].forEach(([px, pz, pw, pd, title]) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.1, pd), matPath);
    pad.position.set(px, getTerrainHeight(px, pz) + 0.05, pz);
    pad.receiveShadow = true;
    tagInspectable(pad, title, "Gravel guest parking area indexed on the 27-point resort grounds map.");
    resortRoot.add(pad);
  });

  const diamond = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 4),
    new THREE.MeshStandardMaterial({ color: 0x9c8256, roughness: 0.95 })
  );
  diamond.rotation.x = -Math.PI / 2;
  diamond.position.set(27, getTerrainHeight(27, 3.5) + 0.06, 3.5);
  tagInspectable(diamond, "#23 Waterfront Baseball Diamond", "Central green lawn ballfield overlooking Lake Joseph.");
  resortRoot.add(diamond);

  const swings = new THREE.Group();
  swings.position.set(42, getTerrainHeight(42, 4), 4);
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.65, 8), matRedRoof);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.y = 2.2;
  crossBar.castShadow = true;
  swings.add(crossBar);
  const legLen = Math.hypot(0.95, 2.2);
  const legAng = Math.atan2(0.95, 2.2);
  [-1.7, 1.7].forEach((sx) => {
    [-0.95, 0.95].forEach((sz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, legLen, 6), matRedRoof);
      leg.position.set(sx, 1.1, sz / 2);
      leg.rotation.x = sz > 0 ? -legAng : legAng;
      leg.castShadow = true;
      swings.add(leg);
    });
  });
  // Two hanging swings (chains + seats)
  [-0.7, 0.7].forEach((swx) => {
    [-0.24, 0.24].forEach((off) => {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.65, 5), matTrim);
      chain.position.set(swx + off, 1.375, 0);
      swings.add(chain);
    });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.24), matDeck);
    seat.position.set(swx, 0.55, 0);
    seat.castShadow = true;
    swings.add(seat);
  });
  tagInspectable(swings, "#24 Children's Swings", "Waterfront swing set near the eastern lawn and Belmont Terrace.");
  resortRoot.add(swings);

  // =========================================================================
  // REAL 3D MUSKOKA WHITE PINES & SUGAR MAPLES (Blender GLB + InstancedMesh)
  // =========================================================================
  const pineSpecs = [];
  const mapleSpecs = [];
  const pineTints = [0x88b878, 0x6f9e60, 0x5d8d54, 0x99c480, 0x769f6f];

  function addLayeredPine(x, z, scale = 1, seed = 1) {
    pineSpecs.push({
      x,
      y: getTerrainHeight(x, z) - 0.05,
      z,
      sx: scale * (0.86 + rand() * 0.24),
      sy: scale * (0.84 + rand() * 0.28),
      sz: scale * (0.86 + rand() * 0.24),
      rotX: (rand() - 0.5) * 0.08,
      rotY: ((seed * 2.39996 + rand() * 0.8) % (Math.PI * 2)),
      rotZ: (rand() - 0.5) * 0.08,
      variant: Math.abs(seed) % 4,
      tint: pineTints[Math.abs(seed) % pineTints.length],
    });
  }

  function addFoliageMaple(x, z, scale = 1, tint = 0x5d9442) {
    mapleSpecs.push({
      x,
      y: getTerrainHeight(x, z) - 0.05,
      z,
      sx: scale * (0.88 + rand() * 0.24),
      sy: scale * (0.86 + rand() * 0.24),
      sz: scale * (0.88 + rand() * 0.24),
      rotX: (rand() - 0.5) * 0.07,
      rotY: rand() * Math.PI * 2,
      rotZ: (rand() - 0.5) * 0.07,
      variant: mapleSpecs.length % 3,
      tint,
    });
  }

  // Procedural Furrowed White Pine Bark & Plated Sugar Maple Bark (Diffuse + Bump)
  function makeBarkPair(isMaple) {
    const colorTex = makeCanvasTexture(
      512,
      (ctx, s) => {
        ctx.fillStyle = isMaple ? "#544c44" : "#4b382a";
        ctx.fillRect(0, 0, s, s);
        // Vertical bark plates & deep fissures
        for (let i = 0; i < 420; i++) {
          const x = rand() * s;
          const y = rand() * s;
          const w = isMaple ? 4 + rand() * 10 : 5 + rand() * 12;
          const h = isMaple ? 28 + rand() * 75 : 40 + rand() * 110;
          const isCrevice = rand() < 0.34;
          if (isMaple) {
            ctx.fillStyle = isCrevice
              ? `rgba(${34 + Math.floor(rand() * 18)}, ${30 + Math.floor(rand() * 16)}, ${26 + Math.floor(rand() * 14)}, 0.72)`
              : `rgba(${96 + Math.floor(rand() * 34)}, ${88 + Math.floor(rand() * 30)}, ${78 + Math.floor(rand() * 26)}, 0.55)`;
          } else {
            ctx.fillStyle = isCrevice
              ? `rgba(${28 + Math.floor(rand() * 16)}, ${19 + Math.floor(rand() * 12)}, ${14 + Math.floor(rand() * 10)}, 0.78)`
              : `rgba(${92 + Math.floor(rand() * 36)}, ${68 + Math.floor(rand() * 26)}, ${52 + Math.floor(rand() * 22)}, 0.55)`;
          }
          ctx.fillRect(x, y, w, h);
          if (y + h > s) ctx.fillRect(x, y - s, w, h);
        }
        // Subtle Muskoka moss / lichen flecks
        for (let i = 0; i < 55; i++) {
          ctx.fillStyle = `rgba(${78 + Math.floor(rand() * 30)}, ${94 + Math.floor(rand() * 28)}, ${68 + Math.floor(rand() * 20)}, 0.28)`;
          ctx.beginPath();
          ctx.ellipse(rand() * s, rand() * s, 3 + rand() * 6, 4 + rand() * 9, rand() * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      2,
      2,
      true
    );
    const bumpTex = makeCanvasTexture(
      512,
      (ctx, s) => {
        ctx.fillStyle = "#888888";
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 420; i++) {
          const x = rand() * s;
          const y = rand() * s;
          const w = 4 + rand() * 11;
          const h = 35 + rand() * 95;
          const v = rand() < 0.36 ? 30 + Math.floor(rand() * 40) : 165 + Math.floor(rand() * 75);
          ctx.fillStyle = `rgba(${v},${v},${v},0.65)`;
          ctx.fillRect(x, y, w, h);
          if (y + h > s) ctx.fillRect(x, y - s, w, h);
        }
      },
      2,
      2,
      false
    );
    return { colorTex, bumpTex };
  }
  const pineBarkMaps = makeBarkPair(false);
  const mapleBarkMaps = makeBarkPair(true);

  const breezeUniform = { value: 0 };
  function applyBreezeShader(mat, isFoliage) {
    mat.customProgramCacheKey = () => (isFoliage ? "breezeFoliage" : "breezeWood");
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBreezeTime = breezeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uBreezeTime;"
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 treePos = vec3(0.0);
          #ifdef USE_INSTANCING
            treePos = instanceMatrix[3].xyz;
          #endif
          float hFactor = max(0.0, position.y - 2.2) * 0.08;
          transformed.x += sin(uBreezeTime * 1.15 + treePos.x * 0.09 + treePos.z * 0.07) * 0.045 * hFactor;
          transformed.z += cos(uBreezeTime * 0.95 + treePos.x * 0.08 + treePos.z * 0.11) * 0.032 * hFactor;
          ${
            isFoliage
              ? `float flutter = sin(uBreezeTime * 3.8 + position.x * 3.7 + position.z * 3.3 + treePos.x * 0.5) * 0.016 * clamp(position.y * 0.12, 0.0, 1.0);
          transformed.x += flutter;
          transformed.y += flutter * 0.55;`
              : ""
          }`
        );
    };
  }

  const treeLoader = new GLTFLoader();
  treeLoader.load("models/muskoka_trees.glb?v=3", (gltf) => {
    const byName = {};
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.material.side = THREE.DoubleSide;
        byName[obj.name] = obj;
      }
    });

    const dummy = new THREE.Object3D();
    const buildInstanced = (meshName, specs, matMode = "none") => {
      const src = byName[meshName];
      if (!src || specs.length === 0) return;
      const mat = src.material.clone();
      if (matMode === "mapleLeaf") {
        mat.map = texMapleLeafAlpha;
        mat.alphaTest = 0.34;
        mat.color.setHex(0xdff2c8);
        mat.roughness = 0.82;
        mat.needsUpdate = true;
      } else if (matMode === "pineNeedle") {
        mat.map = texPineNeedleAlpha;
        mat.alphaTest = 0.08;
        mat.color.setHex(0xc8e4b6);
        mat.roughness = 0.80;
        mat.needsUpdate = true;
      } else if (matMode === "pineBark" || matMode === "mapleBark") {
        const maps = matMode === "pineBark" ? pineBarkMaps : mapleBarkMaps;
        mat.map = maps.colorTex;
        mat.bumpMap = maps.bumpTex;
        mat.bumpScale = matMode === "pineBark" ? 0.08 : 0.06;
        mat.color.setHex(0xffffff);
        mat.roughness = 0.92;
        mat.needsUpdate = true;
      }
      const isFoliage = matMode === "pineNeedle" || matMode === "mapleLeaf";
      applyBreezeShader(mat, isFoliage);
      const inst = new THREE.InstancedMesh(src.geometry, mat, specs.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      specs.forEach((sp, idx) => {
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(sp.rotX, sp.rotY, sp.rotZ);
        dummy.scale.set(sp.sx, sp.sy, sp.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      resortRoot.add(inst);
    };

    [0, 1, 2, 3].forEach((v) => {
      const pSpecs = pineSpecs.filter((s) => s.variant === v);
      buildInstanced(`Pine${v}_Wood`, pSpecs, "pineBark");
      buildInstanced(`Pine${v}_Foliage`, pSpecs, "pineNeedle");
    });
    [0, 1, 2].forEach((v) => {
      const mSpecs = mapleSpecs.filter((s) => s.variant === v);
      buildInstanced(`Maple${v}_Wood`, mSpecs, "mapleBark");
      buildInstanced(`Maple${v}_Foliage`, mSpecs, "mapleLeaf");
    });
  });

  // Hero foreground & resort-grounds trees (clear central view corridor to Main Lodge, cluster pines on right of central lawn as in photo!)
  [
    [-51, 5, 1.25, 1], [-45, 7, 1.1, 2], [-34, 4, 1.2, 3], [-24, 2, 1.25, 4],
    [13, 6.0, 1.35, 5], [19, 4.5, 1.4, 6], [23, 7.0, 1.2, 7], [53, 5.5, 1.25, 8],
    [-20, -14, 1.15, 9], [-6, -45, 1.35, 10], [18, -48, 1.3, 11], [33, -40, 1.25, 12],
    [-55, -14, 1.35, 13], [-68, -48, 1.25, 14], [55, -24, 1.3, 15],
    [25, -49, 1.3, 16], [-26, -40, 1.25, 17], [38, -38, 1.3, 18],
  ].forEach(([x, z, s, seed]) => addLayeredPine(x, z, s, seed));

  // Dense background Muskoka forest ridge & shoreline framing (keeping pool, tennis, lodge, and central lawn clear!)
  for (let i = 0; i < 95; i++) {
    const fx = -115 + rand() * 230;
    const fz = -28 - rand() * 72;
    if (Math.abs(fx - 14) < 22 && Math.abs(fz + 35) < 13) continue;
    // Keep Belmont & Hillside (-1.57 rad) clear of trees
    if (Math.abs(fx - 39) < 9.5 && Math.abs(fz + 11) < 15) continue;
    if (Math.hypot(fx + 56, fz + 58) < 12) continue;
    if (Math.hypot(fx + 58, fz + 46) < 13) continue;
    if (i % 6 === 0) {
      const mTints = [0x4b7d3b, 0x5c8f40, 0x769b3d, 0x9c7b2e];
      addFoliageMaple(fx, fz, 0.95 + rand() * 0.4, mTints[i % mTints.length]);
    } else {
      addLayeredPine(fx, fz, 1.0 + rand() * 0.55, i);
    }
  }
  // Shoreline wings east and west
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const fx = side * (58 + rand() * 55);
    const fz = shorelineZ(fx) - 6 - rand() * 25;
    addLayeredPine(fx, fz, 1.0 + rand() * 0.45, i + 100);
  }

  // Specimen shade trees on lower central lawn + front-right Main Lodge maple
  [
    [-12, 6.0, 1.1, 0x3b6930],
    [-3, 5.0, 1.05, 0x457536],
    [18.5, -16.5, 0.95, 0x4f843d],
    [48, 7.0, 1.0, 0x628c3f],
    [-53, 2, 1.1, 0xc77e2e],
  ].forEach(([x, z, s, tint]) => addFoliageMaple(x, z, s, tint));

  // Scattered Eastern White Pine cones under the pines (1 single InstancedMesh draw call)
  {
    const conePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.032, 0.03),
      new THREE.Vector2(0.026, 0.06),
      new THREE.Vector2(0.034, 0.095),
      new THREE.Vector2(0.022, 0.13),
      new THREE.Vector2(0.026, 0.155),
      new THREE.Vector2(0.012, 0.19),
      new THREE.Vector2(0.0, 0.21),
    ];
    const coneGeo = new THREE.LatheGeometry(conePts, 7);
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0x623d22,
      roughness: 0.88,
    });
    const coneTransforms = [];
    const cDummy = new THREE.Object3D();
    pineSpecs.forEach((p) => {
      const count = 3 + Math.floor(rand() * 4);
      for (let c = 0; c < count; c++) {
        const ang = rand() * Math.PI * 2;
        const dist = (0.7 + rand() * 2.5) * p.sx;
        const cx = p.x + Math.cos(ang) * dist;
        const cz = p.z + Math.sin(ang) * dist;
        if (cz > shorelineZ(cx) - 1.2) continue;
        const cy = getTerrainHeight(cx, cz) + 0.03;
        cDummy.position.set(cx, cy, cz);
        cDummy.rotation.set(Math.PI / 2 + (rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.3);
        const cs = 0.85 + rand() * 0.55;
        cDummy.scale.set(cs, cs, cs);
        cDummy.updateMatrix();
        coneTransforms.push(cDummy.matrix.clone());
      }
    });
    if (coneTransforms.length > 0) {
      const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, coneTransforms.length);
      coneInst.castShadow = true;
      coneInst.receiveShadow = true;
      coneTransforms.forEach((m, idx) => coneInst.setMatrixAt(idx, m));
      coneInst.instanceMatrix.needsUpdate = true;
      resortRoot.add(coneInst);
    }

    // Light sprinkling of browned fallen pine needles on the ground under the pines
    const texBrownNeedles = makeCanvasTexture(
      128,
      (ctx, s) => {
        ctx.clearRect(0, 0, s, s);
        for (let i = 0; i < 48; i++) {
          const x = 12 + rand() * (s - 24);
          const y = 12 + rand() * (s - 24);
          const ang = rand() * Math.PI * 2;
          const len = 10 + rand() * 14;
          const r = 92 + Math.floor(rand() * 44);
          const g = 60 + Math.floor(rand() * 32);
          const b = 32 + Math.floor(rand() * 18);
          ctx.strokeStyle = `rgba(${r},${g},${b},0.88)`;
          ctx.lineWidth = 1.6 + rand() * 0.9;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
          ctx.stroke();
        }
      },
      1,
      1
    );
    const needleGeo = new THREE.PlaneGeometry(1.1, 1.1);
    needleGeo.rotateX(-Math.PI / 2);
    const needleMat = new THREE.MeshStandardMaterial({
      map: texBrownNeedles,
      alphaTest: 0.14,
      roughness: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const needleTransforms = [];
    pineSpecs.forEach((p) => {
      const nCount = 5 + Math.floor(rand() * 4);
      for (let n = 0; n < nCount; n++) {
        const ang = rand() * Math.PI * 2;
        const dist = (0.4 + rand() * 2.8) * p.sx;
        const nx = p.x + Math.cos(ang) * dist;
        const nz = p.z + Math.sin(ang) * dist;
        if (nz > shorelineZ(nx) - 1.5) continue;
        const ny = getTerrainHeight(nx, nz) + 0.03;
        cDummy.position.set(nx, ny, nz);
        cDummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const ns = 0.8 + rand() * 0.65;
        cDummy.scale.set(ns, 1, ns);
        cDummy.updateMatrix();
        needleTransforms.push(cDummy.matrix.clone());
      }
    });
    if (needleTransforms.length > 0) {
      const needleInst = new THREE.InstancedMesh(needleGeo, needleMat, needleTransforms.length);
      needleInst.receiveShadow = true;
      needleTransforms.forEach((m, idx) => needleInst.setMatrixAt(idx, m));
      needleInst.instanceMatrix.needsUpdate = true;
      resortRoot.add(needleInst);
    }
  }

  // --- Lighting & Painted Sky Environment Updater ---
  let envTexture = null;
  function applyAtmosphere(mode) {
    if (envTexture) envTexture.dispose();
    envTexture = makeSkyTexture(mode);
    scene.background = envTexture;
    scene.environment = envTexture;

    if (mode === "day") {
      scene.fog = new THREE.FogExp2(0xc2dceb, 0.0022);
      sunLight.color.setHex(0xfff5e4);
      sunLight.intensity = 2.4;
      sunLight.position.set(55, 72, 48);
      hemiLight.intensity = 0.85;
      renderer.toneMappingExposure = 0.95;
      water.material.uniforms["waterColor"].value.setHex(0x243322);
      water.material.uniforms["sunColor"].value.setHex(0xfff4d6);
      glowingWindows.forEach((m) => (m.emissiveIntensity = 0));
    } else if (mode === "sunset") {
      scene.fog = new THREE.FogExp2(0xe3a87e, 0.0028);
      sunLight.color.setHex(0xff964f);
      sunLight.intensity = 2.0;
      sunLight.position.set(-70, 20, 42);
      hemiLight.intensity = 0.6;
      renderer.toneMappingExposure = 0.98;
      water.material.uniforms["waterColor"].value.setHex(0x1b3a4f);
      water.material.uniforms["sunColor"].value.setHex(0xffb56b);
      glowingWindows.forEach((m) => (m.emissiveIntensity = 0.55));
    } else {
      scene.fog = new THREE.FogExp2(0x162436, 0.003);
      sunLight.color.setHex(0x7093c7);
      sunLight.intensity = 0.68;
      sunLight.position.set(-40, 40, -35);
      hemiLight.intensity = 0.4;
      renderer.toneMappingExposure = 1.05;
      water.material.uniforms["waterColor"].value.setHex(0x091d2b);
      water.material.uniforms["sunColor"].value.setHex(0x6f94c4);
      glowingWindows.forEach((m) => (m.emissiveIntensity = 1.75));
    }
    water.material.uniforms["sunDirection"].value.copy(sunLight.position).normalize();
  }

  applyAtmosphere("day");

  // Camera Presets calibrated to updated building positions
  const CAM_PRESETS = {
    aerial: { pos: [-18, 44, 78], target: [-2, 2.5, -18] },
    lodge: { pos: [11, 8.8, -5], target: [13, 6.5, -31] },
    dock: { pos: [-44, 10, 56], target: [-25, 1.5, 16] },
    terraces: { pos: [31, 10, 14], target: [39, 2.8, -18] },
    pool: { pos: [-34, 26, -18], target: [-57, 2.5, -52] },
  };

  let camAnim = null;
  function selectCameraPreset(presetName) {
    const btn = document.querySelector(`[data-cam="${presetName}"]`);
    if (btn) {
      document.querySelectorAll("[data-cam]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    }
    const p = CAM_PRESETS[presetName];
    if (p) {
      camAnim = {
        fromPos: camera.position.clone(),
        toPos: new THREE.Vector3(...p.pos),
        fromTarget: controls.target.clone(),
        toTarget: new THREE.Vector3(...p.target),
        t: 0,
      };
    }
  }

  window.pinelandsSetCamera = selectCameraPreset;

  document.querySelectorAll("[data-cam]").forEach((btn) => {
    btn.addEventListener("click", () => selectCameraPreset(btn.dataset.cam));
  });

  window.addEventListener("pinelands:setCamera", (e) => {
    if (e.detail) selectCameraPreset(e.detail);
  });

  let currentLightMode = "day";
  document.querySelectorAll("[data-light]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-light]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentLightMode = btn.dataset.light;
      applyAtmosphere(currentLightMode);
    });
  });

  // Click to inspect
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  renderer.domElement.addEventListener("pointerdown", (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener("pointerup", (e) => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(inspectables, false);
    if (hits.length > 0 && hudBox) {
      const hit = hits[0].object;
      hudBox.textContent = `${hit.userData.title} — ${hit.userData.desc}`;
    }
  });

  // Export .GLB 3D Model
  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const exporter = new GLTFExporter();
      exporter.parse(
        resortRoot,
        (result) => {
          const blob = new Blob([result], { type: "model/gltf-binary" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "pinelands-resort-grounds.glb";
          a.click();
          URL.revokeObjectURL(url);
        },
        (err) => {
          console.error("GLB export failed:", err);
        },
        { binary: true }
      );
    });
  }

  // --- Local RTX 4060 Neural Render (ControlNet Depth + Realistic Vision) ---
  const depthMat = new THREE.ShaderMaterial({
    uniforms: {
      uNear: { value: 10.0 },
      uFar: { value: 250.0 },
    },
    vertexShader: `
      varying float vViewZ;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uNear;
      uniform float uFar;
      varying float vViewZ;
      void main() {
        float d = 1.0 - clamp((vViewZ - uNear) / max(1.0, uFar - uNear), 0.0, 1.0);
        gl_FragColor = vec4(vec3(d), 1.0);
      }
    `,
  });
  function captureColorAndDepth() {
    renderer.render(scene, camera);
    const colorUrl = renderer.domElement.toDataURL("image/png");

    const prevBg = scene.background;
    const prevFog = scene.fog;
    const camDist = camera.position.distanceTo(controls.target);
    depthMat.uniforms.uNear.value = Math.max(2.0, camDist * 0.25);
    depthMat.uniforms.uFar.value = Math.max(80.0, camDist * 2.1);

    const hiddenDepthWalls = [];
    scene.traverse((obj) => {
      if (obj.userData && obj.userData.skipDepthWall && obj.visible) {
        obj.visible = false;
        hiddenDepthWalls.push(obj);
      }
    });

    scene.background = new THREE.Color(0x000000);
    scene.fog = null;
    scene.overrideMaterial = depthMat;

    renderer.render(scene, camera);
    const depthUrl = renderer.domElement.toDataURL("image/png");

    hiddenDepthWalls.forEach((obj) => {
      obj.visible = true;
    });
    scene.overrideMaterial = null;
    scene.background = prevBg;
    scene.fog = prevFog;
    renderer.render(scene, camera);
    return { colorUrl, depthUrl };
  }

  function collectVisibleRegions() {
    camera.updateMatrixWorld();
    const groups = new Map();
    const tmpBox = new THREE.Box3();
    for (const mesh of inspectables) {
      const title = mesh.userData && mesh.userData.title;
      if (!title) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      tmpBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      let entry = groups.get(title);
      if (!entry) {
        entry = tmpBox.clone();
        groups.set(title, entry);
      } else {
        entry.union(tmpBox);
      }
    }
    const corners = Array.from({ length: 8 }, () => new THREE.Vector3());
    const results = [];
    for (const [title, box] of groups.entries()) {
      corners[0].set(box.min.x, box.min.y, box.min.z);
      corners[1].set(box.min.x, box.min.y, box.max.z);
      corners[2].set(box.min.x, box.max.y, box.min.z);
      corners[3].set(box.min.x, box.max.y, box.max.z);
      corners[4].set(box.max.x, box.min.y, box.min.z);
      corners[5].set(box.max.x, box.min.y, box.max.z);
      corners[6].set(box.max.x, box.max.y, box.min.z);
      corners[7].set(box.max.x, box.max.y, box.max.z);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let anyInFront = false;
      for (const c of corners) {
        c.project(camera);
        if (c.z >= -1 && c.z <= 1) anyInFront = true;
        const sx = (c.x + 1) * 0.5;
        const sy = (1 - c.y) * 0.5;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
      if (!anyInFront) continue;
      const x0 = Math.max(0, Math.min(1, minX));
      const y0 = Math.max(0, Math.min(1, minY));
      const x1 = Math.max(0, Math.min(1, maxX));
      const y1 = Math.max(0, Math.min(1, maxY));
      const area = (x1 - x0) * (y1 - y0);
      if (area < 0.002) continue;
      results.push({ title, bbox: [x0, y0, x1, y1], area });
    }
    results.sort((a, b) => b.area - a.area);
    return results.slice(0, 10);
  }

  const neuralOverlay = document.getElementById("neuralOverlay");
  const neuralBefore = document.getElementById("neuralBefore");
  const neuralAfter = document.getElementById("neuralAfter");
  const neuralSlider = document.getElementById("neuralCompareSlider");
  const neuralClose = document.getElementById("neuralClose");
  const neuralBackdrop = document.getElementById("neuralBackdrop");

  if (neuralSlider && neuralAfter) {
    neuralSlider.addEventListener("input", () => {
      const pct = 100 - Number(neuralSlider.value);
      neuralAfter.style.clipPath = `inset(0 0 0 ${pct}%)`;
    });
  }
  const closeNeural = () => {
    if (neuralOverlay) {
      neuralOverlay.classList.remove("open");
      neuralOverlay.setAttribute("aria-hidden", "true");
    }
  };
  if (neuralClose) neuralClose.addEventListener("click", closeNeural);
  if (neuralBackdrop) neuralBackdrop.addEventListener("click", closeNeural);

  const geminiBtn = document.getElementById("geminiRenderBtn");
  const neuralModalTitle = document.getElementById("neuralModalTitle");
  const showRenderResult = (titleText, data, label) => {
    if (neuralModalTitle) neuralModalTitle.textContent = titleText;
    if (neuralAfter) {
      neuralAfter.src = data.image;
      neuralAfter.style.clipPath = "inset(0 0 0 0%)";
    }
    const dl = document.getElementById("neuralDownload");
    if (dl) dl.href = data.image;
    const timing = document.getElementById("neuralTiming");
    if (timing) {
      const extra = data.summary ? ` · ${data.summary}` : "";
      timing.textContent = `Rendered in ${data.elapsed}s (${data.width}×${data.height}) via ${label}${extra}`;
    }
    if (neuralSlider) neuralSlider.value = 100;
    if (neuralOverlay) {
      neuralOverlay.classList.add("open");
      neuralOverlay.setAttribute("aria-hidden", "false");
    }
    if (hudBox) hudBox.textContent = `${label} complete in ${data.elapsed}s`;
  };

  if (neuralBtn || geminiBtn) {
    // Only show when running on local server.py (stays hidden on Firebase Hosting)
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((st) => {
        if (st && st.status && neuralBtn) neuralBtn.style.display = "inline-flex";
        if (st && st.gemini && geminiBtn) geminiBtn.style.display = "inline-flex";
      })
      .catch(() => {});
  }

  if (neuralBtn) {
    neuralBtn.addEventListener("click", async () => {
      neuralBtn.disabled = true;
      neuralBtn.textContent = "Rendering on RTX 4060…";
      if (hudBox) hudBox.textContent = "Capturing 3D color + depth map and running ControlNet Depth + Canny…";
      try {
        const { colorUrl, depthUrl } = captureColorAndDepth();
        const regions = collectVisibleRegions();
        if (neuralBefore) neuralBefore.src = colorUrl;
        const res = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image: colorUrl,
            depth: depthUrl,
            light: currentLightMode,
            strength: 0.56,
            seed: Math.floor(Math.random() * 100000),
            regions,
            is_aerial: camera.position.y > 22,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
        showRenderResult("RTX 4060 Neural Render (Depth + Canny + IP-Adapter)", data, "RTX 4060");
      } catch (err) {
        console.error(err);
        if (hudBox) hudBox.textContent = `Neural Render error: ${err.message}`;
      } finally {
        neuralBtn.disabled = false;
        neuralBtn.textContent = "RTX 4060 Render";
      }
    });
  }

  if (geminiBtn) {
    geminiBtn.addEventListener("click", async () => {
      geminiBtn.disabled = true;
      geminiBtn.textContent = "Rendering with Gemini…";
      if (hudBox) hudBox.textContent = "Sending 3D view + Pinelands reference photos to Gemini Flash Image…";
      try {
        const { colorUrl } = captureColorAndDepth();
        const regions = collectVisibleRegions();
        if (neuralBefore) neuralBefore.src = colorUrl;
        const res = await fetch("/api/gemini-render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image: colorUrl,
            light: currentLightMode,
            regions,
            is_aerial: camera.position.y > 22,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || `HTTP ${res.status}`);
        showRenderResult("Gemini Flash Photorealistic Render (Reference-Guided)", data, "Gemini Flash");
      } catch (err) {
        console.error(err);
        if (hudBox) hudBox.textContent = `Gemini Render error: ${err.message}`;
      } finally {
        geminiBtn.disabled = false;
        geminiBtn.textContent = "Gemini Flash Render";
      }
    });
  }

  window.addEventListener("resize", () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    const t = clock.elapsedTime;

    water.material.uniforms["time"].value += dt * 0.5;
    breezeUniform.value = t;
    sailboat.position.y = Math.sin(t * 1.4) * 0.08;
    sailboat.rotation.z = Math.sin(t * 1.1) * 0.035;
    raft.position.y = -0.1 + Math.cos(t * 1.2) * 0.05;

    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + 0.035);
      const ease = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, ease);
      controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
      if (camAnim.t >= 1) camAnim = null;
    }

    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}
