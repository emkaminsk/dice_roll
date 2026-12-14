// Wheel of Fortune — canvas + requestAnimationFrame, client-side selection (FR-014..022).
(function () {
  const canvas = document.querySelector('#wheel-canvas');
  const ctx = canvas.getContext('2d');
  const namesHost = document.querySelector('#wheel-names');
  const stageEl = document.querySelector('.wheel-stage');
  const spinBtn = document.querySelector('#wheel-spin');
  const resultEl = document.querySelector('#wheel-result');
  const pointerEl = document.querySelector('.wheel-pointer');

  // Clean, modern segment palette (cycled).
  const PALETTE = [
    '#4f46e5', '#0ea5e9', '#10b981', '#f59e0b',
    '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6',
  ];

  // All drawing happens in a fixed 320-unit coordinate space; the bitmap is
  // scaled to the on-screen size × devicePixelRatio so it stays crisp when the
  // card is expanded to full screen.
  const SIZE = 320;
  const CENTER = SIZE / 2;
  const RADIUS = CENTER - 8;

  // Label sizing. Each label starts at LABEL_BASE_PX and shrinks (per entry,
  // independently) toward LABEL_MIN_PX when it doesn't fit its segment.
  const LABEL_BASE_PX = 28;
  const LABEL_MIN_PX = 12;
  const HUB_RADIUS = 18;
  const LABEL_PAD = 6;        // gap kept between text and hub
  const LABEL_ANCHOR = 14;    // right-align offset from the rim
  const ANGLE_FILL = 0.8;     // fraction of a wedge's height a label may use

  function setLabelFont(size) {
    ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
  }

  // Choose a font size for `text` that fits within `maxWidth` (radial length)
  // and `maxHeight` (the wedge's angular thickness). Returns the chosen size;
  // leaves ctx.font set to it.
  function fitLabelFont(text, maxWidth, maxHeight) {
    let size = Math.min(LABEL_BASE_PX, maxHeight);
    setLabelFont(size);
    const w = ctx.measureText(text).width;
    if (w > maxWidth) {
      size = Math.max(LABEL_MIN_PX, Math.floor(size * (maxWidth / w)));
      size = Math.min(size, maxHeight); // never exceed the angular clamp
      setLabelFont(size);
    }
    return size;
  }

  // Trim with an ellipsis only when the text still overflows at its smallest
  // allowed font — a last resort after shrinking.
  function ellipsize(text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s + '…';
  }

  const TWO_PI = Math.PI * 2;
  let angle = 0;          // current rotation, radians
  let spinning = false;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Gentle ambient counter-clockwise drift so the wheel is always turning at
  // rest (an "attract" motion). Purely cosmetic; paused while a real spin runs
  // and briefly after one lands so the winner stays under the pointer. Disabled
  // entirely for reduced-motion and while the tab is hidden.
  const IDLE_SPEED = 0.22;   // radians per second, counter-clockwise
  let idlePausedUntil = 0;
  let lastIdle = 0;

  // localStorage persistence (via NameList) — a convenience only; the wheel
  // works fully when storage is unavailable. Earlier versions stored the roster
  // as newline-separated text under 'wheel-names'; migrate it once.
  const STORAGE_KEY = 'wheel-name-list';
  const LEGACY_KEY = 'wheel-names';

  function migrateLegacy() {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== null) return;
      const legacy = window.localStorage.getItem(LEGACY_KEY);
      if (legacy && legacy.trim() !== '') {
        const list = legacy.split('\n').map((v) => v.trim()).filter((v) => v !== '');
        window.NameList.writeStored(STORAGE_KEY, list);
      }
      window.localStorage.removeItem(LEGACY_KEY);
    } catch (e) { /* storage unavailable — ignore */ }
  }

  migrateLegacy();
  const nameList = window.NameList.create(namesHost, {
    storageKey: STORAGE_KEY,
    initial: ['Alice', 'Bob'],
    label: 'Wheel names',
    onChange: () => {
      if (!spinning) nameList.clearHighlight();
      draw();
    },
  });

  function names() {
    return nameList.active();
  }

  // Match the canvas bitmap to its displayed size. In the normal card the
  // wheel is at most 320px wide; expanded, it grows to fill the stage.
  let cssSize = 0;
  function resize() {
    const expanded = !!stageEl.closest('.is-expanded');
    const w = stageEl.clientWidth;
    let size = Math.min(w, SIZE);
    if (expanded) {
      // Leave room for the pointer and the rim's drop shadow under the tilt.
      size = Math.min(w, stageEl.clientHeight - 48);
    }
    size = Math.max(160, Math.floor(size));
    const dpr = window.devicePixelRatio || 1;
    if (size === cssSize && canvas.width === Math.round(size * dpr)) return;
    cssSize = size;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    draw();
  }

  function draw() {
    const list = names();
    const scale = canvas.width / SIZE;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);

    if (list.length === 0) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Add names to spin', CENTER, CENTER);
    } else {
      const seg = (Math.PI * 2) / list.length;
      list.forEach((name, i) => {
        const start = angle + i * seg;
        ctx.beginPath();
        ctx.moveTo(CENTER, CENTER);
        ctx.arc(CENTER, CENTER, RADIUS, start, start + seg);
        ctx.closePath();
        ctx.fillStyle = PALETTE[i % PALETTE.length];
        ctx.fill();

        // Label — auto-fit this entry's font to its own segment.
        ctx.save();
        ctx.translate(CENTER, CENTER);
        ctx.rotate(start + seg / 2);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        const maxWidth = (RADIUS - LABEL_ANCHOR) - HUB_RADIUS - LABEL_PAD;
        // Wedge thickness (chord) at the text band's mid radius, padded.
        const midRadius = (HUB_RADIUS + LABEL_PAD + (RADIUS - LABEL_ANCHOR)) / 2;
        // A lone entry fills the whole wheel (sin(π) = 0 would hide its label).
        const maxHeight = list.length === 1
          ? LABEL_BASE_PX
          : ANGLE_FILL * 2 * midRadius * Math.sin(seg / 2);

        fitLabelFont(name, maxWidth, maxHeight);
        const label = ellipsize(name, maxWidth);
        ctx.fillText(label, RADIUS - LABEL_ANCHOR, 0);
        ctx.restore();
      });
    }

    // Hub
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, HUB_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    updateSpinState(list);
  }

  function updateSpinState(list) {
    const enough = list.length >= 2;
    spinBtn.disabled = spinning || !enough;
    if (!spinning) {
      spinBtn.textContent = enough ? 'Spin'
        : nameList.all().length >= 2 ? 'Bring at least 2 names back in' : 'Add at least 2 names';
    }
  }

  function spin() {
    const list = names();
    if (list.length < 2 || spinning) return; // FR-021

    spinning = true;
    nameList.setLocked(true);
    nameList.clearHighlight();
    resultEl.textContent = '';
    if (window.Celebration) window.Celebration.hide();
    updateSpinState(list);

    const seg = (Math.PI * 2) / list.length;
    // Pick the winner uniformly first, independent of visual start (FR-022).
    const winner = randomIndex(list.length);

    // The pointer sits at the top (-PI/2). Resting angle (mod 2π) that puts the
    // winner's segment center under the pointer.
    const pointer = -Math.PI / 2;
    const segCenter = winner * seg + seg / 2;
    const restMod = pointer - segCenter;
    // Spin counter-clockwise (decreasing angle) at least three full turns, then
    // land exactly on the fairly-chosen winner. Direction/turns are cosmetic —
    // the winner is already decided above.
    const minTurns = 3 + randomIndex(3); // always >= 3 full rotations
    let target = restMod;
    while (target > angle - minTurns * TWO_PI) target -= TWO_PI;

    if (reduceMotion) {
      // Still land on the same fairly-chosen winner — just skip the tumble.
      angle = target;
      draw();
      spinning = false;
      nameList.setLocked(false);
      nameList.highlight(winner);
      updateSpinState(names());
      resultEl.innerHTML = `Winner: <span class="highlight">${escapeHtml(list[winner])}</span>`;
      if (window.Celebration) window.Celebration.show(list[winner]);
      return;
    }

    const start = angle;
    const delta = target - start;
    const duration = 4000; // within the 3-6 s target (SM-005)
    const t0 = performance.now();

    function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

    if (pointerEl) pointerEl.classList.add('is-spinning');

    function frame(now) {
      const t = Math.min((now - t0) / duration, 1);
      angle = start + delta * easeOutCubic(t);
      draw();
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        spinning = false;
        nameList.setLocked(false);
        nameList.highlight(winner);
        if (pointerEl) pointerEl.classList.remove('is-spinning');
        // Hold the winner under the pointer before the idle drift resumes.
        idlePausedUntil = performance.now() + 2500;
        updateSpinState(names());
        resultEl.innerHTML = `Winner: <span class="highlight">${escapeHtml(list[winner])}</span>`;
        if (window.Celebration) window.Celebration.show(list[winner]);
      }
    }
    requestAnimationFrame(frame);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  spinBtn.addEventListener('click', spin);
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stageEl);
  else window.addEventListener('resize', resize);

  // Ambient counter-clockwise idle drift (attract motion).
  function idleTick(now) {
    requestAnimationFrame(idleTick);
    if (spinning || now < idlePausedUntil || document.hidden) {
      lastIdle = now;
      return;
    }
    if (!lastIdle) { lastIdle = now; return; }
    const dt = (now - lastIdle) / 1000;
    lastIdle = now;
    angle -= IDLE_SPEED * dt;            // counter-clockwise
    if (angle <= -TWO_PI) angle += TWO_PI; // keep bounded
    draw();
  }
  if (!reduceMotion) requestAnimationFrame(idleTick);
})();
