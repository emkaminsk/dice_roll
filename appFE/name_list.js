// Shared "name list" editor (window.NameList) used by the Quick Tools wheel,
// team splitter and pickers. Rows top-down; clicking a row takes that entry
// "out" (skipped by the draw) and clicking again brings it back. An add field
// below appends entries (pasting several lines adds one entry per line).
//
// Each list is independent: the caller owns persistence through `onChange`, or
// passes `storageKey` for the simple case. Only the entries are stored — the
// "out" state is session-only, so a reload brings everyone back in. All storage
// access is guarded; the list works fully without it.
(function () {
  function readStored(key) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : null;
    } catch (e) {
      return null;
    }
  }

  function writeStored(key, names) {
    try {
      window.localStorage.setItem(key, JSON.stringify(names));
    } catch (e) { /* storage unavailable — ignore */ }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function splitLines(text) {
    return String(text)
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter((v) => v !== '');
  }

  // create(host, options) → controller
  //   options.storageKey   localStorage key (JSON array of strings), optional
  //   options.initial      entries used when nothing is stored (default [])
  //   options.noun         'name' | 'option' — used in labels (default 'name')
  //   options.onChange     called with no args after any change to entries or in/out
  function create(host, options) {
    const o = options || {};
    const noun = o.noun || 'name';
    const nouns = noun + 's';
    const aNoun = (/^[aeiou]/i.test(noun) ? 'an ' : 'a ') + noun;
    const stored = o.storageKey ? readStored(o.storageKey) : null;
    let items = (stored || o.initial || []).map((name) => ({ name, out: false }));
    let locked = false;
    let clearArmed = null;

    host.classList.add('name-list');
    host.innerHTML = '';

    const list = el('ul', 'name-list-items');
    list.setAttribute('aria-label', o.label || (noun === 'name' ? 'Names' : 'Options'));
    const empty = el('p', 'name-list-empty muted', `No ${nouns} yet — add some below.`);

    const addRow = el('div', 'name-add');
    const input = el('input', 'form-control name-add-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = o.placeholder || `Add ${aNoun}…`;
    input.setAttribute('aria-label', `Add ${aNoun}`);
    input.setAttribute('enterkeyhint', 'enter');
    const addBtn = el('button', 'btn btn-outline-secondary btn-sm name-add-btn');
    addBtn.type = 'button';
    addBtn.innerHTML = '<i class="fas fa-plus" aria-hidden="true"></i><span class="name-add-label">Add</span>';
    addBtn.setAttribute('aria-label', `Add ${noun}`);
    addRow.appendChild(input);
    addRow.appendChild(addBtn);

    const foot = el('div', 'name-list-foot');
    const count = el('span', 'name-list-count');
    count.setAttribute('aria-live', 'polite');
    const resetBtn = el('button', 'btn btn-link name-list-reset', 'Everyone back in');
    resetBtn.type = 'button';
    const clearBtn = el('button', 'btn btn-link name-list-clear', 'Clear all');
    clearBtn.type = 'button';
    foot.appendChild(count);
    foot.appendChild(resetBtn);
    foot.appendChild(clearBtn);

    host.appendChild(list);
    host.appendChild(empty);
    host.appendChild(addRow);
    host.appendChild(foot);

    function persist() {
      if (o.storageKey) writeStored(o.storageKey, items.map((it) => it.name));
    }

    function changed(save) {
      if (save) persist();
      renderMeta();
      if (o.onChange) o.onChange();
    }

    function renderMeta() {
      const inCount = items.filter((it) => !it.out).length;
      empty.hidden = items.length > 0;
      foot.hidden = items.length === 0;
      count.textContent = inCount === items.length
        ? `${items.length} ${items.length === 1 ? noun : nouns}`
        : `${inCount} of ${items.length} in`;
      resetBtn.hidden = inCount === items.length;
    }

    function rowFor(item, index) {
      const li = el('li', 'name-item');
      li.classList.toggle('is-out', item.out);

      const toggle = el('button', 'name-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-pressed', String(!item.out));
      toggle.title = item.out ? 'Out — click to bring back' : 'In — click to take out';
      const mark = el('span', 'name-mark');
      mark.setAttribute('aria-hidden', 'true');
      const label = el('span', 'name-text', item.name);
      const state = el('span', 'sr-only', item.out ? ' (out)' : '');
      toggle.appendChild(mark);
      toggle.appendChild(label);
      toggle.appendChild(state);
      toggle.addEventListener('click', () => {
        if (locked) return;
        item.out = !item.out;
        li.classList.toggle('is-out', item.out);
        toggle.setAttribute('aria-pressed', String(!item.out));
        toggle.title = item.out ? 'Out — click to bring back' : 'In — click to take out';
        state.textContent = item.out ? ' (out)' : '';
        changed(false);
      });

      const del = el('button', 'name-delete');
      del.type = 'button';
      del.innerHTML = '<span aria-hidden="true">×</span>';
      del.setAttribute('aria-label', `Delete ${item.name}`);
      del.title = 'Delete';
      del.addEventListener('click', () => {
        if (locked) return;
        const i = items.indexOf(item);
        if (i === -1) return;
        items.splice(i, 1);
        // Keep keyboard focus in the list: next row's delete, else the add field.
        const next = li.nextElementSibling || li.previousElementSibling;
        li.remove();
        changed(true);
        const target = next ? next.querySelector('.name-delete') : input;
        if (target) target.focus();
      });

      li.appendChild(toggle);
      li.appendChild(del);
      li.dataset.index = String(index);
      return li;
    }

    function render() {
      list.innerHTML = '';
      items.forEach((item, i) => list.appendChild(rowFor(item, i)));
      renderMeta();
    }

    function add(names) {
      if (!names.length) return;
      const startLen = items.length;
      names.forEach((name) => items.push({ name, out: false }));
      for (let i = startLen; i < items.length; i++) {
        const li = rowFor(items[i], i);
        li.classList.add('is-new');
        list.appendChild(li);
      }
      const last = list.lastElementChild;
      if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
      changed(true);
    }

    function addFromInput() {
      const names = splitLines(input.value);
      input.value = '';
      add(names);
      input.focus();
    }

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addFromInput();
      }
    });
    // A pasted multi-line list (e.g. from a spreadsheet column) adds one entry per line.
    input.addEventListener('paste', (e) => {
      const text = e.clipboardData && e.clipboardData.getData('text');
      if (text && /\n/.test(text.trim())) {
        e.preventDefault();
        add(splitLines(input.value + text));
        input.value = '';
      }
    });
    addBtn.addEventListener('click', addFromInput);

    resetBtn.addEventListener('click', () => {
      if (locked) return;
      items.forEach((it) => { it.out = false; });
      render();
      changed(false);
    });

    // Two-step clear so one stray tap can't wipe a saved list.
    function disarmClear() {
      clearTimeout(clearArmed);
      clearArmed = null;
      clearBtn.textContent = 'Clear all';
      clearBtn.classList.remove('is-armed');
    }
    clearBtn.addEventListener('click', () => {
      if (locked) return;
      if (!clearArmed) {
        clearBtn.textContent = 'Tap again to clear';
        clearBtn.classList.add('is-armed');
        clearArmed = setTimeout(disarmClear, 3000);
        return;
      }
      disarmClear();
      items = [];
      render();
      changed(true);
      input.focus();
    });

    render();

    return {
      // Entries currently "in", in list order (what the draw uses).
      active() { return items.filter((it) => !it.out).map((it) => it.name); },
      all() { return items.map((it) => it.name); },
      // Briefly mark the n-th active entry (e.g. the winner) in the list.
      highlight(activeIndex) {
        list.querySelectorAll('.is-picked').forEach((n) => n.classList.remove('is-picked'));
        let k = -1;
        const rows = list.children;
        for (let i = 0; i < items.length; i++) {
          if (!items[i].out) k++;
          if (k === activeIndex && rows[i]) {
            rows[i].classList.add('is-picked');
            if (rows[i].scrollIntoView) rows[i].scrollIntoView({ block: 'nearest' });
            return;
          }
        }
      },
      clearHighlight() {
        list.querySelectorAll('.is-picked').forEach((n) => n.classList.remove('is-picked'));
      },
      // While locked (e.g. mid-spin) the list can't be changed.
      setLocked(value) {
        locked = !!value;
        host.classList.toggle('is-locked', locked);
        input.disabled = locked;
        addBtn.disabled = locked;
      },
      input,
    };
  }

  window.NameList = { create, readStored, writeStored };
})();
