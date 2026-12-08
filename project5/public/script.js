const video = document.getElementById("video");
const app = document.getElementById("app");
const stage = document.getElementById("stage");
const loading = document.getElementById("loading");
const progressEl = document.getElementById("model-progress");
const progressLabel = document.getElementById("model-progress-label");
const startSessionBtn = document.getElementById("start-session");
const openWindowsBtn = document.getElementById("open-windows");
const windowHint = document.getElementById("window-hint");

/**
 * Scale cropped feature windows up while keeping the box aspect ratio.
 * Longer side targets at least TARGET_LONG_SIDE css pixels.
 */
const WINDOW_SCALE = 3;
const TARGET_LONG_SIDE = 240;
const MIN_SIDE = 48;
const RESIZE_THRESHOLD_PX = 12;
const RESIZE_MIN_INTERVAL_MS = 400;

/** Main browser window → right third of the screen */
const MAIN_WIDTH_RATIO = 1 / 3;

const FEATURES = {
  leftEye: {
    label: "Left eye",
    indices: [36, 37, 38, 39, 40, 41],
    pad: 12,
    left: 40,
    top: 80,
  },
  rightEye: {
    label: "Right eye",
    indices: [42, 43, 44, 45, 46, 47],
    pad: 12,
    left: 280,
    top: 80,
  },
  nose: {
    label: "Nose",
    indices: [27, 28, 29, 30, 31, 32, 33, 34, 35],
    pad: 10,
    left: 40,
    top: 260,
  },
  mouth: {
    label: "Mouth",
    indices: [
      48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66,
      67,
    ],
    pad: 10,
    left: 280,
    top: 260,
  },
};

/** @type {Record<string, { win: Window, canvas: HTMLCanvasElement, lastResizeAt: number, lastW: number, lastH: number } | null>} */
const featureWindows = {
  leftEye: null,
  rightEye: null,
  nose: null,
  mouth: null,
};

const latestBoxes = {
  leftEye: null,
  rightEye: null,
  nose: null,
  mouth: null,
};

const MODEL_LOADERS = [
  () => faceapi.nets.tinyFaceDetector.loadFromUri("./models"),
  () => faceapi.nets.faceLandmark68Net.loadFromUri("./models"),
  () => faceapi.nets.faceRecognitionNet.loadFromUri("./models"),
  () => faceapi.nets.faceExpressionNet.loadFromUri("./models"),
];

let detectionStarted = false;
let sessionStarted = false;

function setProgress(done, total) {
  const pct = Math.round((done / total) * 100);
  progressEl.value = pct;
  progressLabel.textContent = `${pct}%`;
}

async function loadModels() {
  const total = MODEL_LOADERS.length;
  setProgress(0, total);
  for (let i = 0; i < total; i++) {
    await MODEL_LOADERS[i]();
    setProgress(i + 1, total);
  }
}

async function startVideo() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: {} });
    video.srcObject = stream;
  } catch (err) {
    console.error(err);
    windowHint.textContent =
      "Camera permission failed. Allow the camera and reload.";
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function boxFromPoints(points, pad, frameW, frameH) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const x = clamp(Math.floor(minX - pad), 0, frameW - 1);
  const y = clamp(Math.floor(minY - pad), 0, frameH - 1);
  const right = clamp(Math.ceil(maxX + pad), 0, frameW);
  const bottom = clamp(Math.ceil(maxY + pad), 0, frameH);
  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

/** Keep aspect ratio of the feature box; never force a square min size. */
function contentSizeFromBox(box) {
  const srcW = Math.max(1, box.width);
  const srcH = Math.max(1, box.height);
  const longSide = Math.max(srcW, srcH);
  const scale = Math.max(WINDOW_SCALE, TARGET_LONG_SIDE / longSide);
  let width = Math.round(srcW * scale);
  let height = Math.round(srcH * scale);

  const minDim = Math.min(width, height);
  if (minDim < MIN_SIDE) {
    const bump = MIN_SIDE / minDim;
    width = Math.round(width * bump);
    height = Math.round(height * bump);
  }

  return { width, height };
}

function chromeSize(win) {
  const w = win.outerWidth - win.innerWidth;
  const h = win.outerHeight - win.innerHeight;
  return {
    w: Number.isFinite(w) && w >= 0 ? w : 0,
    h: Number.isFinite(h) && h > 0 ? h : 28,
  };
}

function applyCanvasSize(canvas, width, height) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

/**
 * Shrink/dock the main browser window to the right 1/3 of the screen.
 * Must run from a user gesture. True OS minimize is not allowed by browsers.
 */
function dockMainWindow() {
  const availLeft = window.screen.availLeft || 0;
  const availTop = window.screen.availTop || 0;
  const availW = window.screen.availWidth || window.screen.width;
  const availH = window.screen.availHeight || window.screen.height;
  const width = Math.max(320, Math.round(availW * MAIN_WIDTH_RATIO));
  const height = availH;
  const left = availLeft + availW - width;
  const top = availTop;

  try {
    window.resizeTo(width, height);
    window.moveTo(left, top);
    // Safari sometimes applies only one of the two on first call
    setTimeout(() => {
      try {
        window.resizeTo(width, height);
        window.moveTo(left, top);
      } catch {
        /* ignore */
      }
    }, 50);
    return true;
  } catch (err) {
    console.warn("Could not dock main window:", err);
    return false;
  }
}

function resizeFeatureWindow(entry, width, height, { force = false } = {}) {
  const { win } = entry;
  if (win.closed) return;

  const now = performance.now();
  const sizeChanged =
    Math.abs(entry.lastW - width) > RESIZE_THRESHOLD_PX ||
    Math.abs(entry.lastH - height) > RESIZE_THRESHOLD_PX;
  const due = force || now - entry.lastResizeAt >= RESIZE_MIN_INTERVAL_MS;

  applyCanvasSize(entry.canvas, width, height);

  if (!force && !sizeChanged) return;
  if (!force && !due) return;

  const chrome = chromeSize(win);
  try {
    win.resizeTo(width + chrome.w, height + chrome.h);
    entry.lastResizeAt = now;
    entry.lastW = width;
    entry.lastH = height;
  } catch (err) {
    console.warn("resizeTo blocked:", err);
  }
}

function openFeatureWindow(key, feature) {
  const existing = featureWindows[key];
  if (existing && !existing.win.closed) return existing;

  const box = latestBoxes[key];
  const size = box
    ? contentSizeFromBox(box)
    : { width: TARGET_LONG_SIDE, height: Math.round(TARGET_LONG_SIDE * 0.6) };

  const win = window.open(
    "",
    `face-feature-${key}`,
    `popup=yes,width=${size.width},height=${size.height + 28},left=${feature.left},top=${feature.top}`,
  );
  if (!win) return null;

  win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${feature.label}</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #000;
      overflow: hidden;
      width: fit-content;
      height: fit-content;
    }
    canvas {
      display: block;
      background: #000;
      transform: scaleX(-1);
    }
  </style>
</head>
<body>
  <canvas id="view" width="${size.width}" height="${size.height}"></canvas>
</body>
</html>`);
  win.document.close();

  const canvas = win.document.getElementById("view");
  applyCanvasSize(canvas, size.width, size.height);

  const entry = {
    win,
    canvas,
    lastResizeAt: 0,
    lastW: size.width,
    lastH: size.height,
  };
  featureWindows[key] = entry;

  const refine = () =>
    resizeFeatureWindow(entry, size.width, size.height, { force: true });
  setTimeout(refine, 50);
  setTimeout(refine, 200);

  win.addEventListener("beforeunload", () => {
    if (featureWindows[key]?.win === win) featureWindows[key] = null;
  });

  return entry;
}

function focusFeatureWindows() {
  for (const key of ["leftEye", "rightEye", "nose", "mouth"]) {
    const entry = featureWindows[key];
    if (entry && !entry.win.closed) {
      try {
        entry.win.focus();
      } catch {
        /* ignore */
      }
    }
  }
}

function openAllFeatureWindows() {
  let opened = 0;
  let blocked = 0;
  for (const [key, feature] of Object.entries(FEATURES)) {
    const entry = openFeatureWindow(key, feature);
    if (entry) {
      opened += 1;
      const box = latestBoxes[key];
      if (box) {
        const size = contentSizeFromBox(box);
        resizeFeatureWindow(entry, size.width, size.height, { force: true });
      }
    } else {
      blocked += 1;
    }
  }

  setTimeout(focusFeatureWindows, 0);
  setTimeout(focusFeatureWindows, 100);
  setTimeout(focusFeatureWindows, 300);

  if (blocked) {
    windowHint.textContent =
      "Some windows were blocked. Allow pop-ups for this site, then click again.";
  } else if (!latestBoxes.leftEye) {
    windowHint.textContent =
      "Main window docked. Face the camera so feature windows can size to each part.";
  } else {
    windowHint.textContent =
      "Main window is on the right 1/3. Feature windows follow each part’s aspect ratio.";
  }
  return opened;
}

function clearCanvas(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawCropToWindow(key, videoEl, box, srcScaleX, srcScaleY) {
  const entry = featureWindows[key];
  if (!entry || entry.win.closed) {
    featureWindows[key] = null;
    return;
  }

  const size = contentSizeFromBox(box);
  resizeFeatureWindow(entry, size.width, size.height);

  const { canvas } = entry;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(
    videoEl,
    box.x * srcScaleX,
    box.y * srcScaleY,
    box.width * srcScaleX,
    box.height * srcScaleY,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}

function startDetectionLoop() {
  if (detectionStarted) return;
  detectionStarted = true;

  const canvas = faceapi.createCanvasFromMedia(video);
  stage.append(canvas);
  const ctx = canvas.getContext("2d");

  const displaySize = {
    width: video.videoWidth || video.width,
    height: video.videoHeight || video.height,
  };
  faceapi.matchDimensions(canvas, displaySize);

  setInterval(async () => {
    const detections = await faceapi
      .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks();

    const resized = faceapi.resizeResults(detections, displaySize);

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const srcScaleX =
      (video.videoWidth || displaySize.width) / displaySize.width;
    const srcScaleY =
      (video.videoHeight || displaySize.height) / displaySize.height;

    if (!resized.length) {
      for (const key of Object.keys(FEATURES)) {
        latestBoxes[key] = null;
        const entry = featureWindows[key];
        if (entry && !entry.win.closed) clearCanvas(entry.canvas);
      }
      return;
    }

    const face = resized[0];
    const positions = face.landmarks.positions;

    for (const [key, feature] of Object.entries(FEATURES)) {
      const points = feature.indices.map((i) => positions[i]);
      const box = boxFromPoints(
        points,
        feature.pad,
        displaySize.width,
        displaySize.height,
      );
      latestBoxes[key] = box;

      ctx.drawImage(
        video,
        box.x * srcScaleX,
        box.y * srcScaleY,
        box.width * srcScaleX,
        box.height * srcScaleY,
        box.x,
        box.y,
        box.width,
        box.height,
      );

      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.width, box.height);

      drawCropToWindow(key, video, box, srcScaleX, srcScaleY);
    }
  }, 100);
}

loadModels()
  .then(() => {
    loading.hidden = true;
    app.hidden = false;
    return startVideo();
  })
  .catch((err) => {
    console.error(err);
    progressLabel.textContent = "Failed to load models";
  });

startSessionBtn.addEventListener("click", (event) => {
  event.preventDefault();
  sessionStarted = true;

  const docked = dockMainWindow();
  openAllFeatureWindows();

  startSessionBtn.hidden = true;
  openWindowsBtn.hidden = false;

  if (!docked) {
    windowHint.textContent =
      "This browser blocked resizing the main tab. Feature windows still opened — drag/resize the main window to the right if needed.";
  }
});

openWindowsBtn.addEventListener("click", (event) => {
  event.preventDefault();
  openAllFeatureWindows();
});

// Only start detection once video has data (avoid duplicate loops / errors)
video.addEventListener(
  "playing",
  () => {
    startDetectionLoop();
  },
  { once: true },
);
