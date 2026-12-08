# Project 5 — Face Detection

Based on [WebDevSimplified/Face-Detection-JavaScript](https://github.com/WebDevSimplified/Face-Detection-JavaScript).

Uses [face-api.js](https://github.com/justadudewhohacks/face-api.js) with the webcam to draw face boxes, landmarks, and expressions, plus feature popup windows.

## Local run

```bash
cd project5
npm install
npm start
```

Open [http://localhost:6005](http://localhost:6005) and allow camera access.

## Droplet (same pattern as project3 / project4)

1. Upload this folder to the droplet (scp / Cyberduck / rsync). Do **not** upload `node_modules`.
2. SSH in, then:

```bash
cd /path/to/project5
npm install --omit=dev --no-audit --no-fund
pm2 delete project5 2>/dev/null || true
pm2 start server.js --name project5
pm2 save
pm2 status
```

3. Open either:
   - `http://YOUR_IP:6005/`
   - `http://YOUR_IP/project5/` (if the webserver proxy is running on port 80)

Camera needs a secure context. On a plain `http://IP` droplet it may be blocked; localhost and HTTPS are fine.

## Layout (matches class projects)

- `server.js` — Express static server on port **6005**
- `public/` — front-end (`index.html`, `script.js`, `face-api.min.js`, `models/`)

## Bug fixes applied

From the upstream README:

1. **`navigator.getUserMedia`** → `navigator.mediaDevices.getUserMedia`
2. Video listener **`play`** → **`playing`**
3. Model path → `./models`
