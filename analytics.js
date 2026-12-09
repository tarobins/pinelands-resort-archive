// Firebase Analytics — Auto-configures from Firebase Hosting /__/firebase/init.json
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAnalytics, isSupported, logEvent } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics.js";

const FALLBACK_CONFIG = {
  projectId: "pinelands-resort-archive",
  appId: "1:325797836196:web:f30a02958ff797380dbd31",
  storageBucket: "pinelands-resort-archive.firebasestorage.app",
  apiKey: "AIzaSyB0U0VfaI5i1xeT61uAO3XHfP6UsM11nqk",
  authDomain: "pinelands-resort-archive.firebaseapp.com",
  messagingSenderId: "325797836196",
  measurementId: "G-86SNVTR7BM",
};

async function initPinelandsAnalytics() {
  try {
    let config = { ...FALLBACK_CONFIG };
    if (location.hostname.endsWith(".web.app") || location.hostname.endsWith(".firebaseapp.com")) {
      const resp = await fetch("/__/firebase/init.json");
      if (resp.ok) {
        const hostConfig = await resp.json();
        config = { ...FALLBACK_CONFIG, ...hostConfig };
      }
    }

    const app = initializeApp(config);
    if (!config.measurementId) {
      // Google Analytics not yet linked in Firebase Console; silently skip until enabled
      return;
    }

    const supported = await isSupported();
    if (!supported) return;

    const analytics = getAnalytics(app);

    // Track key interactions on the 3D model and source evidence
    document.addEventListener("click", (e) => {
      const camBtn = e.target.closest("[data-cam]");
      if (camBtn) {
        logEvent(analytics, "select_3d_camera", { preset: camBtn.dataset.cam });
      }

      const lightBtn = e.target.closest("[data-light]");
      if (lightBtn) {
        logEvent(analytics, "select_3d_lighting", { mode: lightBtn.dataset.light });
      }

      const focusBtn = e.target.closest("[data-focus-3d]");
      if (focusBtn) {
        logEvent(analytics, "focus_evidence_in_3d", { preset: focusBtn.getAttribute("data-focus-3d") });
      }

      const lbBtn = e.target.closest("[data-lightbox-src]");
      if (lbBtn) {
        logEvent(analytics, "inspect_source_photo", { title: lbBtn.dataset.lightboxTitle || "artifact" });
      }

      if (e.target.closest("#exportGlbBtn")) {
        logEvent(analytics, "download_3d_glb");
      }
    });
  } catch {
    // Non-blocking: never interfere with 3D model or archive UI
  }
}

initPinelandsAnalytics();
