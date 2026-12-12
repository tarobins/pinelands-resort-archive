import os
os.environ["HF_HUB_DISABLE_XET"] = "1"
import base64
import io
import json
import threading
import time
import traceback
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import torch
from PIL import Image, ImageFilter
from diffusers import (
    ControlNetModel,
    DPMSolverMultistepScheduler,
    StableDiffusionControlNetImg2ImgPipeline,
)

PORT = 8765
PIPE = None
PIPE_LOCK = threading.Lock()
LOAD_STATUS = "idle"  # idle | loading | ready | error
LOAD_ERROR = ""
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REF_IMAGES = {}


def get_gemini_api_key():
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if key:
        return key
    env_path = os.path.join(BASE_DIR, ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line.startswith("GEMINI_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


GEMINI_API_KEY = get_gemini_api_key()

LANDMARK_PROFILES = [
    {
        "match": ["main lodge", "#18"],
        "label": "Main Lodge",
        "tag": "three-story white wood Main Lodge with red mansard roof, red dormers, white porch, yellow awning",
        "ref": "lodge",
        "hero": True,
        "detail_prompt": "1970s Kodachrome photo of Pinelands Main Lodge, white painted clapboard siding, bright red mansard roof, red dormers with white trim, covered white veranda, yellow entrance awning",
    },
    {
        "match": ["dock", "diving", "#1"],
        "label": "Boat Dock & Tower",
        "tag": "weathered timber boat dock with white X-braced diving tower",
        "ref": "dock",
        "hero": True,
        "detail_prompt": "1970s Kodachrome photo of weathered timber boat dock on Lake Joseph Muskoka, white wooden X-braced diving tower, calm lake water, vintage wooden runabout boats",
    },
    {
        "match": ["barco", "clay tennis", "#15"],
        "label": "Red Clay Tennis Court",
        "tag": "red clay tennis court with white lines and dark green chain-link fence",
        "ref": "aerial",
        "hero": True,
        "detail_prompt": "1970s Kodachrome photo of terracotta red clay tennis court, crisp white court lines, woven tennis net, dark green chain-link fence, surrounding green lawn and white pines",
    },
    {
        "match": ["belmont", "hillside", "cottage", "#11", "#12"],
        "label": "Resort Cottages",
        "tag": "red-roofed white lakeside resort cottages along narrow gravel road",
        "ref": "aerial",
        "hero": True,
        "detail_prompt": "1970s Kodachrome photo of classic Muskoka white wood-siding resort cottages with red shingled roofs, screened porches, narrow gravel path, tall white pine trees",
    },
    {
        "match": ["volleyball", "#16"],
        "label": "Sand Volleyball Court",
        "tag": "sandy volleyball court with white net",
        "ref": "aerial",
        "hero": False,
        "detail_prompt": "",
    },
    {
        "match": ["pool", "#9"],
        "label": "Outdoor Pool",
        "tag": "kidney-shaped blue outdoor swimming pool",
        "ref": "aerial",
        "hero": False,
        "detail_prompt": "",
    },
    {
        "match": ["asphalt tennis", "#8"],
        "label": "Asphalt Tennis Courts",
        "tag": "double green asphalt tennis courts",
        "ref": "aerial",
        "hero": False,
        "detail_prompt": "",
    },
    {
        "match": ["playground", "swings", "#27", "#24"],
        "label": "Playground",
        "tag": "1970s metal playground slide and swings on grass lawn",
        "ref": "aerial",
        "hero": False,
        "detail_prompt": "",
    },
    {
        "match": ["raft", "sailboat", "#25"],
        "label": "Lakefront",
        "tag": "wooden swim raft and sailboat on calm Lake Joseph",
        "ref": "dock",
        "hero": False,
        "detail_prompt": "",
    },
]


def match_landmark(title):
    low = (title or "").lower()
    for prof in LANDMARK_PROFILES:
        if any(m in low for m in prof["match"]):
            return prof
    return None


def load_reference_bank():
    refs = {}
    lodge_p = os.path.join(BASE_DIR, "images", "pinelands-main-lodge.jpg")
    aerial_p = os.path.join(BASE_DIR, "images", "ig-pinelands-aerial.jpg")
    dock_p = os.path.join(BASE_DIR, "images", "fb", "fb-22-dock-motorboats-tower.jpg")
    if os.path.exists(lodge_p):
        refs["lodge"] = Image.open(lodge_p).convert("RGB")
    if os.path.exists(aerial_p):
        refs["aerial"] = Image.open(aerial_p).convert("RGB")
    if os.path.exists(dock_p):
        im = Image.open(dock_p).convert("RGB")
        w, h = im.size
        # Crop upper-center dock planks, diving tower, boats & lake (excluding photo border and foreground people)
        refs["dock"] = im.crop((int(w * 0.22), int(h * 0.19), int(w * 0.78), int(h * 0.50)))
    return refs


def feather_blend(base_img, patch_img, x0, y0, x1, y1, feather_frac=0.18):
    pw = x1 - x0
    ph = y1 - y0
    if pw <= 4 or ph <= 4:
        return base_img
    patch_resized = patch_img.resize((pw, ph), Image.Resampling.LANCZOS)
    fx = max(4, int(pw * feather_frac))
    fy = max(4, int(ph * feather_frac))
    wx = np.ones(pw, dtype=np.float32)
    wy = np.ones(ph, dtype=np.float32)
    rx = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, fx)))
    ry = 0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, fy)))
    wx[:fx] = rx
    wx[-fx:] = rx[::-1]
    wy[:fy] = ry
    wy[-fy:] = ry[::-1]
    alpha = (wy[:, None] * wx[None, :])[:, :, None]
    base_arr = np.asarray(base_img, dtype=np.float32)
    patch_arr = np.asarray(patch_resized, dtype=np.float32)
    blended = base_arr.copy()
    blended[y0:y1, x0:x1] = base_arr[y0:y1, x0:x1] * (1.0 - alpha) + patch_arr * alpha
    return Image.fromarray(np.clip(blended, 0, 255).astype(np.uint8))

LIGHT_PROMPTS = {
    "day": "bright natural summer afternoon Muskoka sunlight, clear blue sky with soft white clouds, crisp reflections on calm Lake Joseph water",
    "sunset": "warm golden-hour Muskoka sunset light over Lake Joseph, long warm shadows across the green lakeside lawn, amber sky reflections",
    "twilight": "Muskoka blue-hour twilight photography, warm amber interior lights glowing through the lodge veranda and cottage windows, calm evening lake reflections",
}


def get_pipeline():
    global PIPE, LOAD_STATUS, LOAD_ERROR, REF_IMAGES
    if PIPE is not None:
        return PIPE
    with PIPE_LOCK:
        if PIPE is not None:
            return PIPE
        LOAD_STATUS = "loading"
        try:
            print("[NeuralRender] Loading Depth + Canny ControlNets + Realistic Vision V5.1 + IP-Adapter on CUDA...", flush=True)
            cn_depth = ControlNetModel.from_pretrained(
                "lllyasviel/control_v11f1p_sd15_depth",
                torch_dtype=torch.float16,
            )
            cn_canny = ControlNetModel.from_pretrained(
                "lllyasviel/control_v11p_sd15_canny",
                torch_dtype=torch.float16,
            )
            pipe = StableDiffusionControlNetImg2ImgPipeline.from_pretrained(
                "SG161222/Realistic_Vision_V5.1_noVAE",
                controlnet=[cn_depth, cn_canny],
                torch_dtype=torch.float16,
                safety_checker=None,
            )
            pipe.scheduler = DPMSolverMultistepScheduler.from_config(
                pipe.scheduler.config,
                use_karras_sigmas=True,
                algorithm_type="dpmsolver++",
            )
            pipe = pipe.to("cuda")
            pipe.load_ip_adapter(
                "h94/IP-Adapter",
                subfolder="models",
                weight_name="ip-adapter_sd15.bin",
            )
            pipe.set_ip_adapter_scale(0.45)
            REF_IMAGES = load_reference_bank()
            pipe.vae.enable_tiling()
            PIPE = pipe
            LOAD_STATUS = "ready"
            print("[NeuralRender] Multi-ControlNet + IP-Adapter READY on RTX 4060!", flush=True)
            return PIPE
        except Exception as e:
            LOAD_STATUS = "error"
            LOAD_ERROR = str(e)
            print("[NeuralRender] Load error:", e, flush=True)
            raise


def make_canny_image(pil_img, low=35, high=95):
    gray = np.asarray(pil_img.convert("L").filter(ImageFilter.GaussianBlur(radius=0.8)), dtype=np.float32)
    gx = np.zeros_like(gray)
    gy = np.zeros_like(gray)
    gx[:, 1:-1] = (gray[:, 2:] - gray[:, :-2]) * 0.5
    gy[1:-1, :] = (gray[2:, :] - gray[:-2, :]) * 0.5
    mag = np.hypot(gx, gy)
    ang = (np.rad2deg(np.arctan2(gy, gx)) + 180.0) % 180.0

    # Non-maximum suppression along gradient direction
    nms = np.zeros_like(mag)
    q = np.zeros_like(mag)
    r = np.zeros_like(mag)
    m0 = (ang < 22.5) | (ang >= 157.5)
    m45 = (ang >= 22.5) & (ang < 67.5)
    m90 = (ang >= 67.5) & (ang < 112.5)
    m135 = (ang >= 112.5) & (ang < 157.5)

    q[:, 1:-1] = np.where(m0[:, 1:-1], mag[:, 2:], q[:, 1:-1])
    r[:, 1:-1] = np.where(m0[:, 1:-1], mag[:, :-2], r[:, 1:-1])
    q[1:-1, 1:-1] = np.where(m45[1:-1, 1:-1], mag[2:, :-2], q[1:-1, 1:-1])
    r[1:-1, 1:-1] = np.where(m45[1:-1, 1:-1], mag[:-2, 2:], r[1:-1, 1:-1])
    q[1:-1, :] = np.where(m90[1:-1, :], mag[2:, :], q[1:-1, :])
    r[1:-1, :] = np.where(m90[1:-1, :], mag[:-2, :], r[1:-1, :])
    q[1:-1, 1:-1] = np.where(m135[1:-1, 1:-1], mag[:-2, :-2], q[1:-1, 1:-1])
    r[1:-1, 1:-1] = np.where(m135[1:-1, 1:-1], mag[2:, 2:], r[1:-1, 1:-1])

    keep = (mag >= q) & (mag >= r)
    nms[keep] = mag[keep]

    strong = nms >= high
    weak = (nms >= low) & (~strong)
    # 1-step hysteresis dilation from strong edges into weak edges
    padded = np.pad(strong, 1, mode="constant")
    neigh = (
        padded[:-2, :-2] | padded[:-2, 1:-1] | padded[:-2, 2:] |
        padded[1:-1, :-2] | padded[1:-1, 2:] |
        padded[2:, :-2] | padded[2:, 1:-1] | padded[2:, 2:]
    )
    edges = (strong | (weak & neigh)).astype(np.uint8) * 255
    return Image.fromarray(edges).convert("RGB")


def decode_b64_image(data_url):
    b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGB")


def call_gemini_image_render(color_img, regions, is_aerial, light):
    api_key = get_gemini_api_key()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not configured")
    if not REF_IMAGES:
        REF_IMAGES.update(load_reference_bank())

    w, h = color_img.size
    scale = min(1.0, 1280.0 / max(w, h))
    rw, rh = max(384, int(round(w * scale))), max(384, int(round(h * scale)))
    send_img = color_img.resize((rw, rh), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    send_img.save(buf, format="JPEG", quality=92)
    scene_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    seen_labels = []
    ref_keys = []
    for reg in regions:
        prof = match_landmark(reg.get("title", ""))
        if not prof:
            continue
        if prof["label"] not in seen_labels:
            seen_labels.append(prof["label"])
        if prof["ref"] not in ref_keys:
            ref_keys.append(prof["ref"])

    if is_aerial and "aerial" not in ref_keys:
        ref_keys.insert(0, "aerial")
    if not ref_keys:
        ref_keys = ["aerial", "lodge"]
    ref_keys = ref_keys[:2]

    light_desc = LIGHT_PROMPTS.get(light, LIGHT_PROMPTS["day"])
    detected_str = ", ".join(seen_labels[:5]) if seen_labels else "Main Lodge, cottages, lakefront, white pines"
    prompt_text = (
        "Photorealize Image 1 (a 3D architectural model of Pinelands Resort on Lake Joseph, Muskoka, Ontario) "
        "into an authentic 1970s-1980s summer photograph. "
        f"Landmarks visible in this view: {detected_str}. Lighting: {light_desc}. "
        "Use the real materials, siding, roof colors, foliage, and water tones shown in the reference photo(s) after Image 1: "
        "white painted wood clapboard lodge with terracotta-red mansard roof, red dormers with white trim, white covered veranda, "
        "tall Eastern White Pines, green lawn, red clay tennis court, soft sand shoreline, weathered timber dock, and calm Lake Joseph water. "
        "STRICT GEOMETRY RULE: Preserve the EXACT position, count, shape, proportions, camera angle, and framing of every building, roof tower, dormer, window, cottage, tree, dock, boat, chair, court, and shoreline from Image 1. "
        "Do NOT add, remove, move, or invent any extra buildings, people, boats, or objects. Replace only the flat 3D shading with natural photographic textures, realistic shadows, and lake reflections."
    )

    ref_parts_inter = []
    ref_parts_gc = []
    for rk in ref_keys:
        rim = REF_IMAGES.get(rk)
        if rim is None:
            continue
        rbuf = io.BytesIO()
        rim.copy().resize((min(1024, rim.width), min(1024, rim.height)), Image.Resampling.LANCZOS).save(rbuf, format="JPEG", quality=88)
        rb64 = base64.b64encode(rbuf.getvalue()).decode("ascii")
        ref_parts_inter.append({"type": "image", "data": rb64, "mime_type": "image/jpeg"})
        ref_parts_gc.append({"inline_data": {"mime_type": "image/jpeg", "data": rb64}})

    # Try Interactions API (gemini-nano-banana-2.1) first, fallback to generateContent (gemini-2.5-flash-image)
    out_bytes = None
    used_model = "gemini-nano-banana-2.1"
    try:
        inter_body = {
            "model": "gemini-nano-banana-2.1",
            "input": [{"type": "text", "text": prompt_text}, {"type": "image", "data": scene_b64, "mime_type": "image/jpeg"}] + ref_parts_inter,
        }
        req = urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/interactions",
            data=json.dumps(inter_body).encode("utf-8"),
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        )
        with urllib.request.urlopen(req, timeout=90) as resp:
            res = json.loads(resp.read().decode("utf-8"))
        out_img_obj = res.get("output_image") or {}
        if out_img_obj.get("data"):
            out_bytes = base64.b64decode(out_img_obj["data"])
    except Exception:
        out_bytes = None

    if out_bytes is None:
        used_model = "gemini-2.5-flash-image"
        gc_body = {
            "contents": [{"parts": [{"text": prompt_text}, {"inline_data": {"mime_type": "image/jpeg", "data": scene_b64}}] + ref_parts_gc}],
            "generationConfig": {"responseModalities": ["IMAGE"]},
        }
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key={api_key}",
            data=json.dumps(gc_body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                res = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as he:
            raise RuntimeError(f"Gemini API HTTP {he.code}: {he.read().decode('utf-8', 'ignore')[:300]}")
        for cand in res.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                idata = part.get("inlineData") or part.get("inline_data")
                if idata and idata.get("data"):
                    out_bytes = base64.b64decode(idata["data"])
                    break
            if out_bytes:
                break
        if out_bytes is None:
            raise RuntimeError("Gemini API did not return an image")

    out_pil = Image.open(io.BytesIO(out_bytes)).convert("RGB")
    obuf = io.BytesIO()
    out_pil.save(obuf, format="JPEG", quality=93)
    return (
        "data:image/jpeg;base64," + base64.b64encode(obuf.getvalue()).decode("ascii"),
        out_pil.width,
        out_pil.height,
        f"{used_model} · Refs: {', '.join(ref_keys)} · Detected: {detected_str}",
    )


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):
            super().log_message(fmt, *args)

    def do_GET(self):
        if self.path == "/api/status":
            body = json.dumps({"status": LOAD_STATUS, "error": LOAD_ERROR, "gemini": bool(GEMINI_API_KEY)}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def do_POST(self):
        if self.path not in ("/api/render", "/api/gemini-render"):
            self.send_error(404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            payload = json.loads(raw.decode("utf-8"))

            if self.path == "/api/gemini-render":
                color_img = decode_b64_image(payload["image"])
                regions = payload.get("regions", [])
                is_aerial = bool(payload.get("is_aerial", False))
                light = payload.get("light", "day")
                t0 = time.time()
                out_b64, ow, oh, summary = call_gemini_image_render(color_img, regions, is_aerial, light)
                elapsed = round(time.time() - t0, 2)
                body = json.dumps({
                    "image": out_b64,
                    "elapsed": elapsed,
                    "width": ow,
                    "height": oh,
                    "summary": summary,
                }).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            color_img = decode_b64_image(payload["image"])
            depth_img = decode_b64_image(payload["depth"])
            light = payload.get("light", "day")
            strength = float(payload.get("strength", 0.56))
            seed = int(payload.get("seed", 42))
            regions = payload.get("regions", [])
            is_aerial = bool(payload.get("is_aerial", False))

            w, h = color_img.size
            scale = 1216.0 / max(w, h)
            tw = max(384, int(round(w * scale / 64.0)) * 64)
            th = max(384, int(round(h * scale / 64.0)) * 64)
            color_img = color_img.resize((tw, th), Image.Resampling.LANCZOS)
            depth_img = depth_img.resize((tw, th), Image.Resampling.LANCZOS)
            canny_img = make_canny_image(color_img)

            pipe = get_pipeline()
            light_desc = LIGHT_PROMPTS.get(light, LIGHT_PROMPTS["day"])

            # Assemble view-aware prompt from known 3D landmarks in the frame
            seen_labels = []
            landmark_tags = []
            matched_regions = []
            for reg in regions:
                prof = match_landmark(reg.get("title", ""))
                if not prof:
                    continue
                matched_regions.append((reg, prof))
                if prof["label"] not in seen_labels:
                    seen_labels.append(prof["label"])
                    if len(landmark_tags) < 3:
                        landmark_tags.append(prof["tag"])

            if not landmark_tags:
                landmark_tags = [
                    "three-story white wood Main Lodge with red mansard roof",
                    "sandy beach, wooden boat dock, tall white pines",
                ]

            prompt = (
                "1970s Kodachrome photo of Pinelands Resort on Lake Joseph Muskoka, "
                + ", ".join(landmark_tags)
                + f", tall white pines, {light_desc}, sharp architectural photography"
            )
            neg_prompt = (
                "cartoon, 3d render, cgi, plastic, low poly, blurry, distorted architecture, floating objects, "
                "grey roof, slate roof, Victorian stone mansion, chateau, castle, driftwood, rocky shore, "
                "oversaturated, painting, illustration, watermark, text, ui overlay"
            )

            # Pick best Pass 1 IP-Adapter reference photo for the camera view
            pass1_ref_key = "aerial" if (is_aerial or len(seen_labels) >= 4 or not matched_regions) else matched_regions[0][1]["ref"]
            pass1_ref = REF_IMAGES.get(pass1_ref_key) or REF_IMAGES.get("lodge") or REF_IMAGES.get("aerial")

            t0 = time.time()
            gen = torch.Generator(device="cuda").manual_seed(seed)
            p1_strength = min(strength, 0.44) if (is_aerial or len(seen_labels) >= 4) else min(strength, 0.48)
            pipe_kwargs = dict(
                prompt=prompt,
                negative_prompt=neg_prompt,
                image=color_img,
                control_image=[depth_img, canny_img],
                strength=p1_strength,
                controlnet_conditioning_scale=[0.72, 0.94],
                num_inference_steps=32,
                guidance_scale=7.5,
                generator=gen,
            )
            if pass1_ref is not None:
                pipe_kwargs["ip_adapter_image"] = pass1_ref
            with torch.inference_mode():
                out = pipe(**pipe_kwargs).images[0]

            # Pass 2: Focused per-landmark detail refinement for mid-sized hero items in wide views
            refined_labels = []
            for reg, prof in matched_regions:
                if len(refined_labels) >= 2:
                    break
                area = float(reg.get("area", 0.0))
                if not prof["hero"] or prof["label"] in refined_labels:
                    continue
                if area < 0.015 or area > 0.38:
                    continue
                bx0, by0, bx1, by1 = reg.get("bbox", [0, 0, 0, 0])
                pad = 0.05
                x0 = max(0, int((bx0 - pad) * tw))
                y0 = max(0, int((by0 - pad) * th))
                x1 = min(tw, int((bx1 + pad) * tw))
                y1 = min(th, int((by1 + pad) * th))
                cw, ch = x1 - x0, y1 - y0
                if cw < 64 or ch < 64:
                    continue

                cscale = 640.0 / max(cw, ch)
                rw = max(320, int(round(cw * cscale / 64.0)) * 64)
                rh = max(320, int(round(ch * cscale / 64.0)) * 64)
                crop_p1 = out.crop((x0, y0, x1, y1)).resize((rw, rh), Image.Resampling.LANCZOS)
                crop_3d = color_img.crop((x0, y0, x1, y1)).resize((rw, rh), Image.Resampling.LANCZOS)
                crop_col = Image.blend(crop_p1, crop_3d, 0.45)
                crop_dep = depth_img.crop((x0, y0, x1, y1)).resize((rw, rh), Image.Resampling.LANCZOS)
                crop_can = canny_img.crop((x0, y0, x1, y1)).resize((rw, rh), Image.Resampling.LANCZOS)
                hero_ref = REF_IMAGES.get(prof["ref"]) or pass1_ref

                r_kwargs = dict(
                    prompt=f"{prof['detail_prompt']}, {light_desc}",
                    negative_prompt=neg_prompt,
                    image=crop_col,
                    control_image=[crop_dep, crop_can],
                    strength=0.32,
                    controlnet_conditioning_scale=[0.76, 0.98],
                    num_inference_steps=24,
                    guidance_scale=7.5,
                    generator=torch.Generator(device="cuda").manual_seed(seed + len(refined_labels) + 1),
                )
                if hero_ref is not None:
                    r_kwargs["ip_adapter_image"] = hero_ref
                with torch.inference_mode():
                    refined_crop = pipe(**r_kwargs).images[0]
                out = feather_blend(out, refined_crop, x0, y0, x1, y1)
                refined_labels.append(prof["label"])

            elapsed = round(time.time() - t0, 2)
            summary = f"Ref: {pass1_ref_key}"
            if seen_labels:
                summary += f" · Detected: {', '.join(seen_labels[:4])}"
            if refined_labels:
                summary += f" · Hero pass: {', '.join(refined_labels)}"

            buf = io.BytesIO()
            out.save(buf, format="JPEG", quality=93)
            out_b64 = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

            body = json.dumps({
                "image": out_b64,
                "elapsed": elapsed,
                "width": tw,
                "height": th,
                "summary": summary,
            }).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            traceback.print_exc()
            err = json.dumps({"error": str(e)}).encode()
            self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(err)))
            self.end_headers()
            self.wfile.write(err)


if __name__ == "__main__":
    # Preload CUDA models in background thread so first click is instant
    threading.Thread(target=get_pipeline, daemon=True).start()
    print(f"Serving Pinelands Resort 3D + Neural Render API on http://127.0.0.1:{PORT}/", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
