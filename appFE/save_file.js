// Shared "Save as…" for exports (window.SaveFile). Knows nothing about any view.
(function () {
  // A usable file name ending in `ext`, or '' when nothing usable is left.
  function cleanFileName(raw, ext) {
    let base = String(raw || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim();
    if (base.toLowerCase().endsWith(ext)) base = base.slice(0, -ext.length);
    base = base.replace(/^[.\s]+|[.\s]+$/g, '');
    return base ? base + ext : '';
  }

  // In-page "name this file" dialog. Resolves with the clean name, null on cancel.
  function askFileName(suggested, ext) {
    const dialog = document.createElement('dialog');
    if (typeof dialog.showModal !== 'function') return Promise.resolve(suggested);
    dialog.className = 'save-dialog';
    dialog.setAttribute('aria-labelledby', 'save-dialog-title');
    dialog.innerHTML = `
      <form method="dialog" novalidate>
        <h2 id="save-dialog-title">Save file</h2>
        <label for="save-dialog-name">File name</label>
        <div class="save-dialog-name">
          <input type="text" id="save-dialog-name" class="form-control" autocomplete="off" spellcheck="false"
            maxlength="120" aria-describedby="save-dialog-help save-dialog-error"><span aria-hidden="true"></span>
        </div>
        <p id="save-dialog-error" class="save-dialog-error" role="alert"></p>
        <p id="save-dialog-help" class="muted">This browser doesn’t let a page choose the folder. The file goes to your
          downloads folder, unless the browser is set to ask where to save each file.</p>
        <div class="save-dialog-actions">
          <button type="button" class="btn btn-outline-secondary" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </form>`;
    const input = dialog.querySelector('input');
    const error = dialog.querySelector('.save-dialog-error');
    dialog.querySelector('.save-dialog-name span').textContent = ext;
    input.value = suggested.slice(0, -ext.length);
    document.body.appendChild(dialog);
    return new Promise((resolve) => {
      let name = null;
      dialog.querySelector('form').addEventListener('submit', (e) => {
        name = cleanFileName(input.value, ext) || null;
        if (name) return;
        e.preventDefault();
        error.textContent = 'Enter a file name.';
        input.focus();
      });
      input.addEventListener('input', () => { error.textContent = ''; });
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => { dialog.remove(); resolve(name); });
      dialog.showModal();
      input.select();
    });
  }

  // "Save as…": the system dialog (name + folder) where the browser has one,
  // otherwise a name dialog followed by a normal download. Call from a click.
  // options: { name, text, mime, ext: '.json', description, download(name, text, mime) }.
  // Resolves with the saved name, null when cancelled; rejects if writing fails.
  async function save(options) {
    const o = options;
    const suggested = cleanFileName(o.name, o.ext) || 'file' + o.ext;
    if (typeof window.showSaveFilePicker === 'function') {
      let handle = null;
      try {
        handle = await window.showSaveFilePicker({
          suggestedName: suggested,
          types: [{ description: o.description || 'File', accept: { [o.mime]: [o.ext] } }],
        });
      } catch (e) {
        if (e && e.name === 'AbortError') return null;
        // Picker blocked here (policy, embedded page…): use the name dialog below.
      }
      if (handle) {
        const out = await handle.createWritable();
        await out.write(o.text);
        await out.close();
        return handle.name;
      }
    }
    const name = await askFileName(suggested, o.ext);
    if (name) o.download(name, o.text, o.mime);
    return name;
  }

  window.SaveFile = { save };
})();
