const COLS = 5;
const ROWS = 3;
/** /random is edge-cached and often returns the same plant; use paged list + random offset. */
const PLANTS_LIST_API = "https://api.rootfast.org/v1/plants";
const PLANT_POOL_TARGET = 6;
const PLANT_TOTAL_ESTIMATE = 27000;

const dotBtn = document.getElementById("dot");
const gridZone = document.getElementById("grid-zone");
const PANORA_URL = "https://panora.digital/";
const KALIMBA_URL =
  "https://iplaymusic.com/percussion/online-virtual-kalimba/";
const YOUTUBE_PLAYER_URL = `${window.location.origin}/youtube-player.html`;
const OPENFIELD_URL = "https://eyes8.itch.io/open-field";
const LAM_GALLERY_URL = "https://lamqiugallery.carrd.co/";

/** First click = lam; then plants, with these specials at a fixed spacing. */
const SPECIAL_EVERY = 4;
const SPECIALS = [
  { type: "panora" },
  { type: "kalimba" },
  { type: "youtube", videoId: "dpME5KSA31o" },
  { type: "youtube", videoId: "9v7BRBT5lk4", start: 13 },
  { type: "openfield" },
];
const DOT_LABEL_START = "......";

let clickCount = 0;
let specialsOpened = 0;
let dotsLeft = DOT_LABEL_START.length;
let allSpecialsDone = false;

/** @type {{ col: number, row: number }[]} */
let remaining = [];

/** @type {{ win: Window, col: number, row: number, winW: number, winH: number }[]} */
const childWindows = [];

/** @type {{ photoUrl: string, title: string, width: number, height: number }[]} */
const plantPool = [];

/** @type {Set<string>} */
const recentPhotoUrls = new Set();

let spinOn = false;
let breatheOn = false;
let pulseOn = false;
let rainOn = false;
let blurOn = false;
let opening = false;
let fillingPool = false;

/**
 * Image in the main window:
 * - width / left: absolute to the screen
 * - height / top: relative to this browser window
 */
function imageBounds() {
  const width = screen.width * 0.2;
  const height = window.innerHeight * 0.2;
  const left = screen.width * 0.25;
  const topInWindow = (window.innerHeight - height) / 2;
  return { left, topInWindow, width, height };
}

/**
 * Popup grid pinned to the absolute left of the screen.
 * Used for position anchors; each window sizes to its plant photo.
 */
function gridBounds() {
  const width = screen.width * 0.5;
  const height = screen.height * 0.55;
  const left = 0;
  const top = (screen.height - height) / 2;
  return { left, top, width, height };
}

const BUTTON_MARGIN = 24;

/**
 * Image: screen-pinned X, window-relative Y/height.
 * Button: screen-pinned.
 */
function syncPinnedToScreen() {
  const image = imageBounds();
  const gridX = image.left - window.screenX;
  gridZone.style.width = `${image.width}px`;
  gridZone.style.height = `${image.height}px`;
  gridZone.style.transform = `translate(${gridX}px, ${image.topInWindow}px)`;

  const w = dotBtn.offsetWidth || 12;
  const h = dotBtn.offsetHeight || 18;
  const left = screen.width - BUTTON_MARGIN - w;
  const top = Math.round((screen.height - h) / 2);
  dotBtn.style.transform = `translate(${left - window.screenX}px, ${
    top - window.screenY
  }px)`;
}

function cellOrigin(col, row) {
  const grid = gridBounds();
  const cellW = Math.floor(grid.width / COLS);
  const cellH = Math.floor(grid.height / ROWS);
  return {
    left: Math.round(grid.left + col * cellW),
    top: Math.round(grid.top + row * cellH),
  };
}

/** Random popup size: a bit larger than the plant photo. */
function randomWindowSizeForPlant(plantW, plantH) {
  const baseW = Math.max(120, plantW || 320);
  const baseH = Math.max(120, plantH || 320);
  const scale = 1.06 + Math.random() * 0.14;
  const padW = 16 + Math.random() * 48;
  const padH = 16 + Math.random() * 48;
  return {
    width: Math.round(baseW * scale + padW),
    height: Math.round(baseH * scale + padH),
  };
}

function rebuildRemaining() {
  remaining = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      remaining.push({ col, row });
    }
  }
}

function updateDotLabel() {
  if (dotsLeft <= 0) {
    dotBtn.textContent = "";
    dotBtn.hidden = true;
    dotBtn.disabled = true;
  } else {
    dotBtn.hidden = false;
    dotBtn.textContent = ".".repeat(dotsLeft);
  }
  syncPinnedToScreen();
}

function consumeDot() {
  if (dotsLeft <= 0) return;
  dotsLeft -= 1;
  updateDotLabel();
}

function updateOpenButton() {
  if (dotsLeft <= 0) {
    dotBtn.disabled = true;
    return;
  }
  dotBtn.disabled = opening;
}

function releaseCell(col, row) {
  const already = remaining.some((cell) => cell.col === col && cell.row === row);
  if (!already) {
    remaining.push({ col, row });
  }
  updateOpenButton();
}

/** Detect closed popups and free their grid cells for reopen. */
function pruneClosedChildren() {
  for (let i = childWindows.length - 1; i >= 0; i--) {
    const entry = childWindows[i];
    if (entry.win.closed) {
      childWindows.splice(i, 1);
      releaseCell(entry.col, entry.row);
    }
  }
}

function forEachOpenChild(fn) {
  pruneClosedChildren();
  for (const entry of childWindows) {
    try {
      fn(entry);
    } catch (err) {
      console.warn(err);
    }
  }
}

function plantImg(win) {
  return win.document.getElementById("plant");
}

function applySpin(win, on) {
  const img = plantImg(win);
  if (!img) return;
  img.classList.toggle("spin", on);
}

function applyBreathe(win, on) {
  win.document.body.classList.toggle("breathe", on);
}

function applyPulse(win, on) {
  const img = plantImg(win);
  if (!img) return;
  img.classList.toggle("pulse", on);
}

function resetChildVisuals(win) {
  win.document.body.classList.remove("breathe");
  const img = plantImg(win);
  if (img) {
    img.classList.remove("spin", "pulse");
  }
}

function toProxiedPlantUrl(photoUrl) {
  return `${window.location.origin}/plant-image?url=${encodeURIComponent(photoUrl)}`;
}

function applyRain(win, on) {
  if (win.PlantRainControl) {
    win.PlantRainControl.setEnabled(on);
    return;
  }
  initRainForWindow(win, () => {
    if (win.PlantRainControl) {
      win.PlantRainControl.setEnabled(on);
    }
  });
}

function applyBlur(win, on) {
  if (win.closed || !win.document || !win.document.body) return;
  win.document.body.classList.toggle("blur-on", on);
}

function injectRainScript(win) {
  return new Promise((resolve, reject) => {
    if (win.PlantRain) {
      resolve();
      return;
    }
    const existing = win.document.querySelector("script[data-rain-effect]");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("rain script failed")), {
        once: true,
      });
      return;
    }
    const script = win.document.createElement("script");
    script.src = `${window.location.origin}/rain-effect.js?v=3`;
    script.async = false;
    script.dataset.rainEffect = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("rain script failed"));
    win.document.head.appendChild(script);
  });
}

function initRainForWindow(win, onReady) {
  async function setup() {
    if (win.closed) return;
    try {
      await injectRainScript(win);
      if (win.closed || win.PlantRainControl) {
        if (onReady) onReady();
        return;
      }
      const img = plantImg(win);
      const canvas = win.document.getElementById("rain");
      if (!img || !canvas || !win.PlantRain) {
        if (onReady) onReady();
        return;
      }
      const start = () => {
        if (win.closed || win.PlantRainControl) {
          if (onReady) onReady();
          return;
        }
        try {
          win.PlantRainControl = win.PlantRain.attach(canvas, img);
          win.PlantRainControl.setEnabled(rainOn);
        } catch (err) {
          console.warn("rain init failed", err);
        }
        if (onReady) onReady();
      };
      if (img.complete && img.naturalWidth) start();
      else img.addEventListener("load", start, { once: true });
    } catch (err) {
      console.warn(err);
      if (onReady) onReady();
    }
  }
  setup();
}

/**
 * Fit the popup's content area to the image.
 * Use resizeBy(inner delta) instead of outer+chrome math — Safari/macOS
 * chrome compensation was leaving a black bar under each photo.
 */
function fitWindowToImage(win, photoW, photoH) {
  if (!win || win.closed) return;

  const img = plantImg(win);
  const needW = Math.round(
    (img && (img.naturalWidth || img.offsetWidth)) || photoW || 0
  );
  const needH = Math.round(
    (img && (img.naturalHeight || img.offsetHeight)) || photoH || 0
  );
  if (!needW || !needH) return;

  const dW = needW - win.innerWidth;
  const dH = needH - win.innerHeight;
  if (dW === 0 && dH === 0) return;

  try {
    win.resizeBy(dW, dH);
  } catch (_) {
    try {
      win.resizeTo(
        win.outerWidth + dW,
        win.outerHeight + dH
      );
    } catch (__) {
      /* ignore */
    }
  }
}

/** Retry fit — first passes often run before layout settles. */
function resizeWindowToPhotoReliable(win, photoW, photoH) {
  const delays = [0, 40, 100, 200, 400, 700];
  for (const delay of delays) {
    setTimeout(() => fitWindowToImage(win, photoW, photoH), delay);
  }
}

function loadImageSize(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        reject(new Error("image has no dimensions"));
        return;
      }
      resolve({ width, height });
    };
    img.onerror = () => reject(new Error("image load failed"));
    img.src = url;
  });
}

async function fetchPlantCandidates() {
  const offset = Math.floor(Math.random() * PLANT_TOTAL_ESTIMATE);
  const url = `${PLANTS_LIST_API}?limit=40&offset=${offset}&_=${Date.now()}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`plant list ${res.status}`);
  }
  const data = await res.json();
  const plants = Array.isArray(data.plants) ? data.plants : [];
  return plants
    .filter((plant) => plant && (plant.photo_url || plant.photo_thumb_url))
    .map((plant) => ({
      photoUrl: plant.photo_url || plant.photo_thumb_url,
      title: plant.common_name || plant.scientific_name || "plant",
    }));
}

async function fetchOneFreshPlant() {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidates = await fetchPlantCandidates();
    const shuffled = candidates.sort(() => Math.random() - 0.5);
    for (const candidate of shuffled) {
      if (recentPhotoUrls.has(candidate.photoUrl)) continue;
      try {
        const size = await loadImageSize(candidate.photoUrl);
        recentPhotoUrls.add(candidate.photoUrl);
        if (recentPhotoUrls.size > 40) {
          const first = recentPhotoUrls.values().next().value;
          recentPhotoUrls.delete(first);
        }
        return {
          photoUrl: candidate.photoUrl,
          title: candidate.title,
          width: size.width,
          height: size.height,
        };
      } catch (_) {
        /* try next candidate */
      }
    }
  }
  throw new Error("could not fetch a fresh plant photo");
}

async function ensurePlantPool() {
  if (fillingPool) return;
  fillingPool = true;
  try {
    while (plantPool.length < PLANT_POOL_TARGET) {
      const plant = await fetchOneFreshPlant();
      plantPool.push(plant);
    }
  } catch (err) {
    console.warn(err);
  } finally {
    fillingPool = false;
  }
}

async function takePlant() {
  if (plantPool.length === 0) {
    await ensurePlantPool();
  }
  const plant = plantPool.shift();
  ensurePlantPool();
  if (!plant) {
    return fetchOneFreshPlant();
  }
  return plant;
}

function writePlantDocument(win, { photoUrl, title, width, height }) {
  const safeTitle = String(title).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const displayUrl = toProxiedPlantUrl(photoUrl);
  const safeUrl = String(displayUrl).replace(/"/g, "&quot;");
  const w = Math.round(width) || 0;
  const h = Math.round(height) || 0;
  const sizeAttr = w && h ? ` width="${w}" height="${h}"` : "";
  const sizeStyle =
    w && h ? `width:${w}px;height:${h}px;` : "width:auto;height:auto;";
  const rainScriptUrl = `${window.location.origin}/rain-effect.js?v=3`;

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <base href="${window.location.origin}/" />
    <title>${safeTitle}</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        background: #111;
        position: relative;
      }

      body.breathe {
        animation: breathe 1.4s ease-in-out infinite;
      }

      /*
        Frame = window (free shrink). Photo stays native-sized when smaller
        (crop); scales up uniformly when the window is larger so no black bars.
      */
      #frame {
        position: absolute;
        inset: 0;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        line-height: 0;
      }

      #plant {
        display: block;
        flex: 0 0 auto;
        max-width: none !important;
        max-height: none !important;
        object-fit: fill;
        transform-origin: center center;
        ${sizeStyle}
      }

      #rain {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: none;
        z-index: 2;
        pointer-events: none;
      }

      body.rain-on #rain {
        display: block;
      }

      body.rain-on #frame {
        visibility: hidden;
      }

      body.blur-on #frame,
      body.blur-on #rain {
        filter: blur(2px);
      }

      #plant.spin {
        animation: spinY 6s linear infinite;
      }

      #plant.pulse {
        animation: pulse 0.9s ease-in-out infinite;
      }

      #plant.spin.pulse {
        animation:
          spinY 6s linear infinite,
          pulse 0.9s ease-in-out infinite;
      }

      @keyframes spinY {
        from { transform: rotateY(0deg); }
        to { transform: rotateY(360deg); }
      }

      @keyframes breathe {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.25; }
      }

      @keyframes pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.08); }
      }
    </style>
  </head>
  <body>
    <div id="frame">
      <img id="plant" src="${safeUrl}" alt="${safeTitle}"${sizeAttr} />
    </div>
    <canvas id="rain"></canvas>
    <script src="${rainScriptUrl}" data-rain-effect="1"></script>
    <script>
      (function () {
        var img = document.getElementById("plant");
        var baseW = ${w || 0};
        var baseH = ${h || 0};
        function layout() {
          if (!img) return;
          var nw = img.naturalWidth || baseW || 1;
          var nh = img.naturalHeight || baseH || 1;
          // Never smaller than native (crop); scale up to cover so no black bars.
          var scale = Math.max(
            1,
            window.innerWidth / nw,
            window.innerHeight / nh
          );
          img.style.width = Math.round(nw * scale) + "px";
          img.style.height = Math.round(nh * scale) + "px";
        }
        window.addEventListener("resize", layout);
        if (img.complete && img.naturalWidth) layout();
        else img.addEventListener("load", layout);
        layout();
      })();
    </script>
  </body>
</html>`);
  win.document.close();
}

function bindPlantLoadResize(win, photoW, photoH) {
  const img = plantImg(win);
  if (!img) {
    resizeWindowToPhotoReliable(win, photoW, photoH);
    return;
  }

  const run = () => resizeWindowToPhotoReliable(win, photoW, photoH);
  if (img.complete && img.naturalWidth) {
    run();
  } else {
    img.addEventListener("load", run, { once: true });
  }
  run();
}

/** Keep the opener above newly created popups (best-effort; browsers vary). */
function keepMainOnTop(childWin) {
  try {
    if (childWin && !childWin.closed) childWin.blur();
  } catch (_) {
    /* ignore */
  }
  try {
    window.focus();
  } catch (_) {
    /* ignore */
  }
  // Re-assert after the popup finishes coming to front.
  setTimeout(() => {
    try {
      window.focus();
    } catch (_) {
      /* ignore */
    }
  }, 0);
  setTimeout(() => {
    try {
      window.focus();
    } catch (_) {
      /* ignore */
    }
  }, 50);
}

function openBlankCellWindow(col, row, width, height) {
  const origin = cellOrigin(col, row);
  const features = [
    `popup=yes`,
    `width=${Math.max(100, Math.round(width))}`,
    `height=${Math.max(100, Math.round(height))}`,
    `left=${origin.left}`,
    `top=${origin.top}`,
  ].join(",");

  const win = window.open(
    "about:blank",
    `cell-${col}-${row}-${Date.now()}`,
    features
  );
  if (!win) return null;

  try {
    win.moveTo(origin.left, origin.top);
  } catch (_) {
    /* ignore */
  }
  keepMainOnTop(win);
  return win;
}

function finalizePlantWindow(win, col, row, plant, winSize) {
  writePlantDocument(win, plant);

  const origin = cellOrigin(col, row);
  try {
    win.moveTo(origin.left, origin.top);
    win.resizeTo(winSize.width, winSize.height);
  } catch (_) {
    /* ignore */
  }

  initRainForWindow(win);
  applySpin(win, spinOn);
  applyBreathe(win, breatheOn);
  applyPulse(win, pulseOn);
  applyRain(win, rainOn);
  applyBlur(win, blurOn);
  keepMainOnTop(win);

  childWindows.push({
    win,
    col,
    row,
    winW: winSize.width,
    winH: winSize.height,
  });
}

async function openCellWindow(col, row) {
  // Prefer a prefetched plant so content is ready in the same gesture turn.
  let plant = plantPool.shift();
  ensurePlantPool();

  if (plant) {
    const winSize = randomWindowSizeForPlant(plant.width, plant.height);
    const win = openBlankCellWindow(col, row, winSize.width, winSize.height);
    if (!win) {
      plantPool.unshift(plant);
      return false;
    }
    try {
      finalizePlantWindow(win, col, row, plant, winSize);
      return true;
    } catch (err) {
      console.warn(err);
      return false;
    }
  }

  // Pool empty: open immediately (keeps popup permission), then fill.
  const provisional = randomWindowSizeForPlant(320, 320);
  const win = openBlankCellWindow(col, row, provisional.width, provisional.height);
  if (!win) return false;

  try {
    win.document.title = "loading…";
    win.document.body.style.cssText =
      "margin:0;background:#111;color:#eee;font:14px sans-serif;display:grid;place-items:center;height:100vh;";
    win.document.body.textContent = "loading plant…";

    plant = await fetchOneFreshPlant();
    if (win.closed) return false;

    const winSize = randomWindowSizeForPlant(plant.width, plant.height);
    finalizePlantWindow(win, col, row, plant, winSize);
    return true;
  } catch (err) {
    console.warn(err);
    if (!win.closed) {
      try {
        win.document.body.textContent = "failed to load plant";
      } catch (_) {
        /* ignore */
      }
    }
    return false;
  }
}

function pickRandomRemaining() {
  const index = Math.floor(Math.random() * remaining.length);
  const [cell] = remaining.splice(index, 1);
  return cell;
}

async function onOpenClick() {
  pruneClosedChildren();

  if (remaining.length === 0 || opening) {
    updateOpenButton();
    return;
  }

  const cell = pickRandomRemaining();
  opening = true;
  updateOpenButton();

  const ok = await openCellWindow(cell.col, cell.row);
  if (!ok) {
    remaining.push(cell);
  }

  opening = false;
  updateOpenButton();
}

function placeEntry(entry) {
  const origin = cellOrigin(entry.col, entry.row);
  try {
    entry.win.moveTo(origin.left, origin.top);
    if (entry.winW && entry.winH) {
      entry.win.resizeTo(entry.winW, entry.winH);
    }
  } catch (_) {
    /* ignore */
  }
}

function shuffleChildPositions() {
  pruneClosedChildren();
  const entries = [...childWindows];
  if (entries.length < 2) return;

  const cells = entries.map((entry) => ({ col: entry.col, row: entry.row }));
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  entries.forEach((entry, i) => {
    entry.col = cells[i].col;
    entry.row = cells[i].row;
    placeEntry(entry);
  });
}

function snapChildrenToGrid() {
  forEachOpenChild((entry) => {
    placeEntry(entry);
  });
}

async function refreshAllPlantPhotos() {
  const entries = [];
  forEachOpenChild((entry) => entries.push(entry));

  await Promise.all(
    entries.map(async (entry) => {
      try {
        const plant = await takePlant();
        if (entry.win.closed) return;
        writePlantDocument(entry.win, plant);
        placeEntry(entry);
        initRainForWindow(entry.win);
        applySpin(entry.win, spinOn);
        applyBreathe(entry.win, breatheOn);
        applyPulse(entry.win, pulseOn);
        applyRain(entry.win, rainOn);
        applyBlur(entry.win, blurOn);
      } catch (err) {
        console.warn(err);
      }
    })
  );
}

function onKeyDown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }

  const key = event.key;

  if (key === "1") {
    event.preventDefault();
    forEachOpenChild((entry) => {
      entry.win.alert("alert");
    });
  } else if (key === "2") {
    event.preventDefault();
    forEachOpenChild((entry) => {
      entry.win.confirm("confirm?");
    });
  } else if (key === "3") {
    event.preventDefault();
    forEachOpenChild((entry) => {
      entry.win.prompt("prompt:");
    });
  } else if (key === "4") {
    event.preventDefault();
    refreshAllPlantPhotos();
  } else if (key === "5") {
    event.preventDefault();
    spinOn = !spinOn;
    forEachOpenChild((entry) => applySpin(entry.win, spinOn));
  } else if (key === "6") {
    event.preventDefault();
    breatheOn = !breatheOn;
    forEachOpenChild((entry) => applyBreathe(entry.win, breatheOn));
  } else if (key === "7") {
    event.preventDefault();
    pulseOn = !pulseOn;
    forEachOpenChild((entry) => applyPulse(entry.win, pulseOn));
  } else if (key === "8") {
    event.preventDefault();
    shuffleChildPositions();
  } else if (key === "9") {
    event.preventDefault();
    spinOn = false;
    breatheOn = false;
    pulseOn = false;
    rainOn = false;
    blurOn = false;
    forEachOpenChild((entry) => {
      resetChildVisuals(entry.win);
      applyRain(entry.win, false);
      applyBlur(entry.win, false);
    });
  } else if (key === "0") {
    event.preventDefault();
    snapChildrenToGrid();
  } else if (key === "r" || key === "R") {
    event.preventDefault();
    rainOn = !rainOn;
    forEachOpenChild((entry) => applyRain(entry.win, rainOn));
  } else if (key === "b" || key === "B") {
    event.preventDefault();
    blurOn = !blurOn;
    forEachOpenChild((entry) => applyBlur(entry.win, blurOn));
  }
}

rebuildRemaining();
syncPinnedToScreen();
updateOpenButton();
ensurePlantPool();
window.addEventListener("resize", syncPinnedToScreen);
setInterval(() => {
  syncPinnedToScreen();
  pruneClosedChildren();
}, 200);
function openSitePopup(url, name, slot) {
  const grid = gridBounds();
  const width = Math.max(280, Math.floor(grid.width / 2.2));
  const height = Math.max(360, Math.floor(grid.height * 0.85));
  const gap = 16;
  const left = Math.round(grid.left + 12 + slot * (width + gap));
  const top = Math.round(grid.top + (grid.height - height) / 2);
  const features = [
    "popup=yes",
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
  ].join(",");

  const win = window.open(url, name, features);
  if (!win) return null;
  try {
    win.moveTo(left, top);
    win.resizeTo(width, height);
  } catch (_) {
    /* ignore */
  }
  keepMainOnTop(win);
  return win;
}

function openYoutubePopup(videoId, start) {
  const id = videoId || "dpME5KSA31o";
  const t = start || 0;
  const url =
    `${YOUTUBE_PLAYER_URL}?v=${encodeURIComponent(id)}` +
    (t > 0 ? `&t=${t}` : "");
  return openSitePopup(url, `youtube-${id}`, 2);
}

function openLamPopup() {
  const grid = gridBounds();
  const width = Math.max(280, Math.floor(grid.width * 0.35));
  const height = Math.max(200, Math.floor(grid.height * 0.35));
  const left = Math.round(grid.left + 24);
  const top = Math.round(grid.top + grid.height - height - 24);
  const features = [
    "popup=yes",
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
  ].join(",");

  const win = window.open("about:blank", `lam-${Date.now()}`, features);
  if (!win) return null;

  try {
    win.moveTo(left, top);
    win.resizeTo(width, height);
  } catch (_) {
    /* ignore */
  }

  const galleryUrl = LAM_GALLERY_URL.replace(/"/g, "&quot;");
  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>lam</title>
    <style>
      html, body {
        margin: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #fff;
      }
      .corner {
        position: fixed;
        right: 14px;
        bottom: 14px;
        text-align: right;
        font: 400 14px/1.35 "Times New Roman", Times, serif;
        color: #111;
      }
      .corner .name {
        margin: 0 0 0.25em;
      }
      .corner a {
        color: #111;
        text-decoration: underline;
        text-underline-offset: 0.18em;
        word-break: break-all;
      }
    </style>
  </head>
  <body>
    <div class="corner">
      <p class="name">lam</p>
      <a href="${galleryUrl}" target="_blank" rel="noopener noreferrer">${galleryUrl}</a>
    </div>
  </body>
</html>`);
  win.document.close();
  keepMainOnTop(win);
  return win;
}

function openSpecial(special) {
  if (special.type === "panora") {
    openSitePopup(PANORA_URL, "panora", 0);
  } else if (special.type === "kalimba") {
    openSitePopup(KALIMBA_URL, "kalimba", 1);
  } else if (special.type === "youtube") {
    openYoutubePopup(special.videoId, special.start || 0);
  } else if (special.type === "openfield") {
    openSitePopup(OPENFIELD_URL, "openfield", 3);
  }
}

/**
 * "......" sequence:
 * 1 → lam
 * then mostly plants; every SPECIAL_EVERY clicks after the first,
 * insert panora → kalimba → youtube#1 → youtube#2 → open field (once each).
 * Each special removes one "."; after all specials, each further click
 * removes one more until the button disappears.
 */
async function onDotClick() {
  if (opening || dotsLeft <= 0 || dotBtn.hidden) return;

  if (allSpecialsDone) {
    consumeDot();
    if (dotsLeft <= 0) return;
  }

  clickCount += 1;

  if (clickCount === 1) {
    openLamPopup();
    return;
  }

  const afterFirst = clickCount - 1;
  if (afterFirst % SPECIAL_EVERY === 0) {
    const specialIndex = afterFirst / SPECIAL_EVERY - 1;
    if (specialIndex >= 0 && specialIndex < SPECIALS.length) {
      openSpecial(SPECIALS[specialIndex]);
      specialsOpened += 1;
      consumeDot();
      if (specialsOpened >= SPECIALS.length) {
        allSpecialsDone = true;
      }
      return;
    }
  }

  await onOpenClick();
}

dotBtn.textContent = DOT_LABEL_START;
dotBtn.addEventListener("click", () => {
  onDotClick();
});
window.addEventListener("keydown", onKeyDown);
