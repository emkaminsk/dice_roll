# Plan — Group Draw: draw name, people order, text areas

- [x] Optional name for the whole draw in the top card; in export/import/autosave, not required on import
- [x] Reorder people by handle (drag or ↑/↓), sharing one helper with attribute reordering
- [x] "Text area" attribute: edited in the cell or in a dialog opened by click / F2; kept out of rules
- [x] Tests, spec, README, ROADMAP; checked at 1100px light and 375px dark

---

# Plan — Group Draw: save-as export + one setup per browser tab

- [x] Export JSON asks for name and folder (`save_file.js`); in-page name dialog where the browser has no system one
- [x] Each browser tab keeps its own setup (`sessionStorage`); a new tab offers the last one used
- [x] Tests, spec, README; checked at 1100px light and 375px dark

---

# Plan — Quick Tools: full-screen cards + name-chip lists

## Findings (review of current Quick Tools tab)
- 8 cards in `.tools-grid` (2 cols, 1 col ≤720px): dice, wheel, coin, 8-ball, straws,
  teams, lotto, cookie, plus the `.pickers` section (N "Picker" cards, already input fields).
- Name lists are `<textarea>` in **two** tools: wheel (`#wheel-names`) and team splitter
  (`#team-names`). Wheel already persists to `localStorage['wheel-names']` (guarded);
  team splitter does not persist.
- Tagline says "nothing stored" — already untrue (wheel, theme, Group Draw, Assign Options use localStorage).
- Wheel canvas is a fixed 320×320 bitmap (`SIZE` const) scaled by CSS → would be blurry
  when enlarged; needs DPR-aware resizing.
- Celebration overlay is appended to `document.body` → it would be **invisible** inside a
  native `element.requestFullscreen()` (only the fullscreen element's subtree renders).
  iPhone Safari also lacks element fullscreen. ⇒ use a CSS "focus mode" overlay, not the Fullscreen API.
- Assign Options already has a "Here" toggle pattern (people stay listed but skip the draw) —
  same concept as the requested click-to-exclude; reuse the idea/visual language.
- Tests: 24 places in `tests/test_app.py` drive `#wheel-names` / `#team-names` with `page.fill` → must be rewritten.

## Design

### A. Expand to full screen (every Quick Tools card + each Picker card)
- Small icon button top-right of each card header (`fa-expand` / `fa-compress`, two arrows),
  `aria-label="Expand <tool> to full screen"`, `aria-pressed`, ≥44px touch target.
- One shared module `appFE/card_expand.js` (no per-tool code): toggles `.is-expanded` on the
  card; card becomes `position: fixed; inset: 0` overlay with a backdrop; body scroll locked.
- Close: same icon, `Esc`, browser Back (push a `#full-<tool>` hash? → optional, see Q).
  Focus moves into the card on open and back to the button on close.
- Celebration overlay z-index raised above the expanded card.
- Animated open/close (scale+fade from the card's spot), instant under reduced motion.
- Independence: expanding is purely presentational; no tool state changes.

### B. Full-screen layouts — "everything readable, no scrolling"
Card in focus mode uses a CSS grid with a **stage** area (the visual: wheel, dice, coin…)
and a **controls** area. Landscape/desktop: side-by-side; portrait phone: stacked, stage
sized with `min(…vw, …vh)` so it all fits `100dvh`.
| Tool | Full-screen layout |
|---|---|
| Wheel | wheel (as large as fits) left · name list + Spin + result right; list scrolls internally only if very long |
| Teams | name list left · team count + Split + team cards right (cards in a grid) |
| Dice | big dice centre, inputs + Roll beside/below |
| Coin / 8-ball / Cookie | enlarged stage centred, button + result under it |
| Straws | bigger straws + cup, count + New round beside |
| Lotto | big balls row, preset/fields beside |
| Picker | option fields left · big result right |
- Wheel: make canvas size dynamic (`ResizeObserver` + `devicePixelRatio`), redraw on resize.
  Fairness logic untouched (winner still chosen first with `randomIndex`).

### C. Name lists → clickable row list (wheel, team splitter AND picker cards; default + full-screen views)
- Shared component `appFE/name_list.js` (`NameList.create(container, {storageKey, seed, onChange})`)
  used by wheel, teams and every Picker card; each keeps its **own** list + storage key
  (pickers keyed by picker number; removing a picker deletes its key). Tools stay independent.
- Picker: replaces the current `Option N` fields and the "Add field" button.
- Rows top-down; **click/Enter/Space on a row toggles "out"** (struck-through, dimmed, `aria-pressed`);
  click again restores. Excluded names are skipped by the draw / wheel segments.
- Each row also has a small × (delete permanently) — otherwise a typo can never be removed.
- Below the list: an "Add name" input — Enter adds and keeps focus for rapid entry;
  pasting multi-line text into it adds one row per line (keeps the bulk-entry convenience the textarea had).
- Footer helpers: "n of m in" count, "Everyone back in", "Clear all".
- Persistence: names only in `localStorage` (guarded try/catch, tool works without it);
  the "out" state is session-only — a reload brings everyone back in. Migrate the existing
  `wheel-names` string value into the new format on first load.
- Tagline: "no login, nothing stored" → "no login, nothing uploaded — your lists stay in this browser."

## Steps
- [x] 1. `name_list.js` component + CSS; wire into wheel (replace textarea, migrate storage).
- [x] 2. Wire into team splitter and picker cards (+ new persistence; extra pickers restored on reload).
- [x] 3. `card_expand.js` + expand button markup on all Quick Tools cards and pickers; focus mode CSS, Esc, focus mgmt, scroll lock.
- [x] 4. Per-tool full-screen layouts (table above); DPR-aware resizable wheel canvas.
- [x] 5. Tests: rewrite wheel/team tests to use the list (add, toggle out/in, delete, paste multi-line,
        persistence across reload, excluded names never win / never placed in teams); expand/collapse
        for every card (button, Esc, no page scroll at 1280×800 and 375×667, celebration visible
        over expanded wheel); independence tests updated.
- [x] 6. Fairness self-check (no auditor agent run) (excluded names really excluded; still `randomIndex`).
- [x] 7. Manual polish pass via screenshots (no ux-polisher agent run): both themes, 375px portrait + landscape, reduced motion, keyboard.
- [x] 8. Docs: README structure (2 new JS files), ROADMAP, PRD note on persistence; tagline.
- [x] 9. `verify-app` (full suite + screenshots), commit on a feature branch, push, PR.

## Decisions (2026-12-14)
- Lists: wheel + teams + pickers. Persist names only, not the out-state.
- Full screen: in-page CSS overlay (no Fullscreen API). Back button doesn't close it (Esc / icon only).

## Review (2026-12-14)
- New: `appFE/name_list.js` (shared list editor), `appFE/card_expand.js` (focus mode).
- Draws still use `randomIndex()` over the *active* entries only; winner picked before animating.
- Verified expanded cards fit without scrolling at 1280×800, 375×667 and 740×360 (phone landscape),
  except phone-portrait Team Splitter results with many people (card scrolls; results auto-scroll into view).
- Side fixes: wheel label missing with a single name; Bootstrap-blue disabled primary button.
- Suite: 166 passed.
