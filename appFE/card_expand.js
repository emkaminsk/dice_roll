// Full-screen "focus mode" for Quick Tools cards (window.CardExpand).
// Purely presentational: a two-arrows button in each card's top-right corner
// makes the card fill the window (an in-page overlay rather than the browser
// Fullscreen API, so it works on iPhone and the body-level winner celebration
// stays visible on top). Esc or the same button restores it. Owns no tool state.
(function () {
  let current = null; // { card, button, placeholder, inerted }

  function titleOf(card) {
    const h = card.querySelector('h2, h3');
    return h ? h.textContent.replace(/^[^\p{L}\p{N}]+/u, '').trim() : 'tool';
  }

  function setButton(button, expanded, title) {
    button.setAttribute('aria-pressed', String(expanded));
    const label = expanded ? `Exit full screen` : `Expand ${title} to full screen`;
    button.setAttribute('aria-label', label);
    button.title = expanded ? 'Exit full screen (Esc)' : 'Full screen';
    button.innerHTML = expanded
      ? '<i class="fas fa-compress" aria-hidden="true"></i>'
      : '<i class="fas fa-expand" aria-hidden="true"></i>';
  }

  // Everything outside the card (bar the celebration overlay) becomes inert,
  // so Tab and screen readers stay inside the expanded card.
  function inertOutside(card) {
    const changed = [];
    let node = card;
    while (node && node !== document.body) {
      const parent = node.parentElement;
      if (!parent) break;
      Array.from(parent.children).forEach((sib) => {
        if (sib === node || sib.inert || sib.tagName === 'SCRIPT') return;
        if (sib.classList.contains('celebration-overlay') || sib.classList.contains('card-expand-backdrop')) return;
        sib.inert = true;
        changed.push(sib);
      });
      node = parent;
    }
    return changed;
  }

  function expand(card) {
    if (current) collapse(current.card);
    const button = card.querySelector(':scope > .card-expand-btn');
    const placeholder = document.createElement('div');
    placeholder.className = 'card-expand-placeholder';
    placeholder.style.height = card.offsetHeight + 'px';
    placeholder.setAttribute('aria-hidden', 'true');
    card.parentNode.insertBefore(placeholder, card);

    card.classList.add('is-expanded');
    document.body.classList.add('has-expanded-card');
    backdrop.hidden = false;
    // Next frame so the backdrop's fade-in transition runs.
    requestAnimationFrame(() => backdrop.classList.add('is-visible'));

    current = { card, button, placeholder, inerted: inertOutside(card) };
    setButton(button, true, titleOf(card));
    button.focus({ preventScroll: true });
    card.scrollTop = 0;
  }

  function collapse(card) {
    if (!current || (card && current.card !== card)) return;
    const { card: c, button, placeholder, inerted } = current;
    current = null;
    inerted.forEach((n) => { n.inert = false; });
    c.classList.remove('is-expanded');
    placeholder.remove();
    document.body.classList.remove('has-expanded-card');
    backdrop.classList.remove('is-visible');
    backdrop.hidden = true;
    setButton(button, false, titleOf(c));
    button.focus({ preventScroll: true });
    if (c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
  }

  function attach(card) {
    if (card.querySelector(':scope > .card-expand-btn')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card-expand-btn';
    setButton(button, false, titleOf(card));
    button.addEventListener('click', () => {
      if (card.classList.contains('is-expanded')) collapse(card);
      else expand(card);
    });
    card.classList.add('is-expandable');
    card.insertBefore(button, card.firstChild);
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'card-expand-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.addEventListener('click', () => { if (current) collapse(current.card); });
  document.body.appendChild(backdrop);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !current) return;
    // Esc first dismisses a visible winner celebration; the card stays open.
    const celebration = document.querySelector('.celebration-overlay');
    if (celebration && !celebration.hidden) {
      if (window.Celebration) window.Celebration.hide();
      return;
    }
    collapse(current.card);
  });

  document.querySelectorAll('#quick-tools-view .tools-grid > .tool-card').forEach(attach);

  window.CardExpand = {
    attach,
    collapse,
    isExpanded: () => !!current,
  };
})();
