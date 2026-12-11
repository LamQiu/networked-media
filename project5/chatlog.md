# Chat Log — Project 5 (Sun Serve · Garden)

**Model:** Composer (Cursor Agent)  
**Tool:** Cursor chat / Agent  
**Project folder:** `networked-media/project5`  
**Live:** http://161.35.53.32:6005/

This file summarizes the build chat in English (original messages were mixed Chinese / English). It is for course transparency: what was asked, what was tried, and what landed in the final piece.

---

## Context

Earlier Cursor chats in this workspace also covered **Logophile** (a multiplayer typing game) and a short **face-api.js** experiment. Those were moved / abandoned. The Project 5 piece documented here is the later **Sun Serve · Garden** direction: multi-window popups, plant photos, rain/blur effects, and a single `......` sequencer.

---

## Chronological summary

### Deploy & face-api phase (later removed)

1. **User:** Get Project 5 ready to upload to the droplet, using patterns from other networked-media projects.  
   **Assistant:** Aligned Express / static / port setup with prior projects; gave upload and run steps.

2. **User:** `http://161.35.53.32/project5/` won’t connect; asked how Project 1/2 were set up; asked about Safari camera over HTTP.  
   **Assistant:** Diagnosed proxy / webserver / port `:6005`; explained Safari camera needs HTTPS or localhost; suggested direct `http://IP:6005/`.

3. **User:** Set up from the Face-Detection-JavaScript starter; mirror camera; loading bar; explain `face-api.min`; open feature crops in new windows proportional to boxes; dock main window; Safari sizing issues.  
   **Assistant:** Implemented face-feature popups, then iterated on size / z-order / main-window layout.

4. **User:** Remove the whole camera and face-detection system.

---

### Grid windows & main UI

5. **User:** White button opens windows on an 8×5 grid, random empty cells, until full; last cell reserved for the button.  
   **Assistant:** Built `window.open` grid popups.

6. **User:** Black button; 3 rows × 5 cols; button shouldn’t fill the page; grid = left region based on screen height; don’t reserve a cell for the button; absolute red region on the left; button absolute, center-right; remove main-window min-width; title / layout tweaks.  
   **Assistant:** Reworked layout to screen-pinned grid + free main window.

7. **User:** What default browser dialogs exist? Which work over HTTP? Add keys `1`/`2`/`3` for alert / confirm / prompt on children; reopen closed cells; color picker + rotateY; simultaneous effects; keyboard toggles; does it support GLSL?  
   **Assistant:** Wired dialog keys and visual effect keys; noted GLSL via WebGL canvas in popups.

8. **User:** Replace red area with a sun image at ~25% screen X, ~20% size; width absolute, height relative to the window; fix tiny child windows; pin plant grid to absolute left of the screen.  
   **Assistant:** Implemented `sun-wow.jpg` bounds + larger grid cells.

---

### Plants API & window sizing

9. **User:** Fill windows with https://api.rootfast.org/v1/plants/random ; size windows to the photo.  
   **Assistant:** Fetched plants into `about:blank` documents with `<img>`.

10. **User:** Same photo every time; some windows resize wrong; black bars under images; can main window close children?; center image so dragging crops; keep crop when very small.  
    **Assistant:** Switched off cached `/random` to paged `/v1/plants?offset=`; used `resizeBy` for inner fit; centered photo with overflow crop; tracked closed windows to free cells.

11. **User:** Prefer random window size again (not exact photo size); later: random size slightly larger than the photo.  
    **Assistant:** `randomWindowSizeForPlant` with slight pad over native dimensions.

---

### Rain, blur, and GLSL

12. **User:** Pasted BigWings *Heartfelt* rain shader; press `R` for rain; screen went black; remove zoom-over-time; add `B` for CSS blur (smaller); rain UV shouldn’t rescale the photo — use 1:1 window UV.  
    **Assistant:** Ported Heartfelt to WebGL2 in `rain-effect.js`; fixed black frames (CORS proxy `/plant-image`, no bad `textureLod` / fade path); centered 1:1 UV; CSS blur toggle.

---

### Site popups (Panora, Kalimba, YouTube, Field, lam)

13. **User:** Can a button open https://panora.digital/ and auto-play handpan? Then just open it; add kalimba URL; both as small windows; try local `catacombs.app` (not viable in browser); YouTube https://www.youtube.com/watch?v=dpME5KSA31o loop + fullscreen; config error; rain black again; add https://eyes8.itch.io/open-field ; keep new popups under the main window; why no sound on Panora/Kalimba?  
    **Assistant:** Added site popups; same-origin `youtube-player.html` for embed; best-effort `keepMainOnTop`; explained autoplay/mute policies; skipped `.app` in-browser.

14. **User:** Remove bottom key hints; title **Sun Serve - Garden**; buttons as underlined text; add **lam** blank window with name + https://lamqiugallery.carrd.co/ .

---

### Single `......` sequencer

15. **User:** Main window only one button `.` ; first click → lam; then mostly plants; insert panora, kalimba, youtube, field at fixed spacing; YouTube twice, including https://www.youtube.com/watch?v=9v7BRBT5lk4&t=13s .  
    **Assistant:** Replaced multi-button UI with `#dot`; `SPECIAL_EVERY = 4`; specials list with two YouTube IDs / start time.

16. **User:** Freer resize — still stuck with black edges when shrinking.  
    **Assistant:** Tried `object-fit: cover` fill.

17. **User:** Change `.` to `......` ; when panora / youtube / kalimba / field appear, remove one dot each time until gone.  
    **Assistant:** Dot countdown tied to specials (and continued after all specials until the button hides).

18. **User:** How to start pm2? IP is `161.35.53.32`.  
    **Assistant:** `pm2 start server.js --name project5` / `pm2 restart project5`; URLs `http://161.35.53.32:6005/` and `/project5`.

---

### Resize iteration

19. **User:** Revert scaling logic to the previous (fixed-px, centered crop) version.  
    **Assistant:** Restored centered native-size image + slightly larger window.

20. **User:** Fix “can’t shrink the window small enough.”  
    **Assistant:** Frame = window size + `overflow: hidden` + `min-width/height: 0` so the photo isn’t a content min-size floor.

21. **User:** Horizontal resize still leaves black bars.  
    **Assistant:** On popup `resize`, scale = `max(1, innerWidth/nw, innerHeight/nh)` so the image covers when the window is larger, while staying at least native size when smaller (crop).

---

### Documentation

22. **User:** Write documentation from https://samheckle.github.io/how-to/write-good-documentation .  
    **Assistant:** Drafted `DOCUMENTATION.md` + placeholders.

23. **User:** Match Notion Project 3 / Project 4 format; delete the md docs; give plain text instead. Then: in English.  
    **Assistant:** Deleted documentation markdown; provided Notion-style English prose for paste.

24. **User:** Summarize this chat as `chatlog.md` (all in English).  
    **Assistant:** This file.

---

## Main technical outcomes (from the chat)

| Topic | Outcome |
| --- | --- |
| Server | Express on port `6005`, static `public/`, `/plant-image` CORS proxy for iNaturalist hosts |
| Plants | Paged Rootfast API + recent-URL dedupe + image size prefetch |
| Garden UI | Sun image + `......` + title; 5×3 plant grid |
| Sequence | lam → plants → panora / kalimba / yt / yt / open field on a fixed interval; dots shrink away |
| Effects | Keys for dialogs, spin, breathe, pulse, rain (Heartfelt), blur, shuffle, refresh, reset |
| Video | Same-origin YouTube player with `v` / `t` query params |
| Resize | Free shrink; scale-up cover to avoid black bars when dragging larger |

---

## Note on authorship

Concept choices (garden metaphor, single dot button, which sites, two YouTube links, lam window, keyboard play) were directed by the student. The assistant helped implement, debug (CORS, embeds, popup sizing, sequencer), and draft documentation text.
