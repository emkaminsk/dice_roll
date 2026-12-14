// Randomly choose an option! — multiple independent picker sections (FR-011/012).
// Each section has its own option list (NameList: click an option to take it
// out of the draw), Draw action, and result; all in-browser. The options of every
// picker are remembered in localStorage (guarded — works without it).
(function () {
  const container = document.querySelector('#picker-sections');
  const addSectionBtn = document.querySelector('#add-section');
  const STORAGE_KEY = 'picker-lists';
  const pickers = []; // { section, list } in display order
  let sectionSeq = 0;

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pickers.map((p) => p.list.all())));
    } catch (e) { /* storage unavailable — ignore */ }
  }

  function loadStored() {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(Array.isArray)) {
        return parsed.map((opts) => opts.filter((v) => typeof v === 'string'));
      }
    } catch (e) { /* storage unavailable or corrupt — start fresh */ }
    return null;
  }

  function createSection(removable, initial) {
    sectionSeq += 1;
    const id = sectionSeq;

    const section = document.createElement('div');
    section.className = 'tool-card picker-section';
    section.setAttribute('role', 'region');
    section.setAttribute('aria-label', `Picker ${id}`);

    const head = document.createElement('div');
    head.className = 'picker-head';
    const title = document.createElement('h3');
    title.textContent = `🎯 Picker ${id}`;
    head.appendChild(title);

    if (removable) {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-link btn-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => {
        if (window.CardExpand) window.CardExpand.collapse(section);
        const i = pickers.findIndex((p) => p.section === section);
        if (i !== -1) pickers.splice(i, 1);
        section.remove();
        persist();
      });
      head.appendChild(removeBtn);
    }
    section.appendChild(head);

    const listHost = document.createElement('div');
    listHost.className = 'option-list';
    section.appendChild(listHost);

    const resultEl = document.createElement('p');
    resultEl.className = 'result-line picker-result fs-stage fs-text';
    resultEl.setAttribute('aria-live', 'polite');
    resultEl.dataset.empty = 'Press Draw to pick one';

    const list = window.NameList.create(listHost, {
      initial: initial || [],
      noun: 'option',
      label: `Picker ${id} options`,
      onChange: () => {
        persist();
        list.clearHighlight();
      },
    });

    const actions = document.createElement('div');
    actions.className = 'btn-row';

    const drawBtn = document.createElement('button');
    drawBtn.type = 'button';
    drawBtn.className = 'btn btn-primary btn-sm picker-draw';
    drawBtn.textContent = 'Draw';

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn-outline-secondary btn-sm picker-clear';
    clearBtn.textContent = 'Clear result';

    actions.appendChild(drawBtn);
    actions.appendChild(clearBtn);
    section.appendChild(actions);
    section.appendChild(resultEl);

    clearBtn.addEventListener('click', () => {
      resultEl.innerHTML = '';
      list.clearHighlight();
    });

    drawBtn.addEventListener('click', () => {
      const values = list.active();
      if (values.length === 0) {
        list.clearHighlight();
        resultEl.innerHTML = list.all().length === 0
          ? '<span class="muted">No options entered yet — add some to draw.</span>'
          : '<span class="muted">Every option is out — click one to bring it back.</span>';
        return;
      }
      const i = randomIndex(values.length);
      resultEl.innerHTML = `<span>Picked: <span class="highlight">${escapeHtml(values[i])}</span></span>`;
      list.highlight(i);
    });

    container.appendChild(section);
    pickers.push({ section, list });
    if (window.CardExpand) window.CardExpand.attach(section);
    return section;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // First section is permanent; added sections are removable (US-007/008).
  const stored = loadStored();
  if (stored) {
    stored.forEach((opts, i) => createSection(i > 0, opts));
  } else {
    createSection(false, []);
  }
  addSectionBtn.addEventListener('click', () => {
    const section = createSection(true, []);
    persist();
    const input = section.querySelector('.name-add-input');
    if (input) input.focus();
  });
})();
