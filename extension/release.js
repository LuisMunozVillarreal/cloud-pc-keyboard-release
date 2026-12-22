(() => {
  const keyboard = navigator.keyboard;
  if (!keyboard?.lock || !keyboard.unlock) return;
  const lock = keyboard.lock.bind(keyboard);
  const unlock = keyboard.unlock.bind(keyboard);
  let request, shield, restoringPanel, leftWindow = false;
  const down = new Set();
  const reset = () => { down.clear(); candidate = false; };
  let candidate = false;

  // Remember the site's exact lock, including any restricted set of keys.
  keyboard.lock = async (...args) => {
    if (shield) return; // Ignore automatic retries while the keyboard is local.
    const current = { args };
    request = current;
    try {
      await lock(...args);
      current.active = true;
    } catch (error) {
      if (request === current) request = undefined;
      throw error;
    }
  };
  keyboard.unlock = () => {
    request = undefined;
    clear();
    unlock();
  };
  function clear() {
    reset();
    leftWindow = false;
    shield?.remove();
    shield = undefined;
  }
  document.addEventListener('fullscreenchange', clear, true);
  window.addEventListener('blur', event => {
    reset();
    if (event.isTrusted && shield && !document.hasFocus()) leftWindow = true;
  });
  window.addEventListener('focus', event => {
    if (!event.isTrusted || !leftWindow || !document.hasFocus()) return;
    leftWindow = false;
    if (document.fullscreenElement) resume();
  });

  async function resume() {
    const panel = shield;
    if (!panel || restoringPanel === panel) return;
    restoringPanel = panel;
    try {
      await lock(...request.args);
      if (shield === panel) clear();
    } catch {
      if (shield === panel) panel.firstChild.textContent = 'Keyboard capture failed · Click to retry';
    } finally {
      if (restoringPanel === panel) restoringPanel = undefined;
    }
  }

  function release() {
    unlock();
    const panel = document.createElement('div');
    panel.popover = 'manual';
    panel.dataset.cloudPcLocal = '';
    panel.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;background:transparent;cursor:pointer';
    const badge = document.createElement('span');
    badge.style.cssText = 'position:absolute;left:50%;top:12px;transform:translateX(-50%);background:#162536;color:white;font:15px system-ui;padding:8px 16px;border-radius:10px';
    badge.textContent = 'Local keyboard · Switch back or click to resume Cloud PC';
    panel.append(badge);
    document.body.append(panel);
    shield = panel;
    panel.showPopover();
    panel.addEventListener('click', event => {
      event.stopPropagation();
      if (event.isTrusted && shield === panel) resume();
    });
  }

  function handle(event) {
    if (!event.isTrusted) return;
    if (shield) {
      event.stopImmediatePropagation(); // Keep normal browser and OS defaults.
      return;
    }
    if (!document.fullscreenElement || !request?.active) return;
    const code = event.code;
    if (event.type === 'keydown') {
      if (event.repeat) return;
      down.add(code);
      candidate = down.size === 2 && down.has('ControlLeft') && down.has('AltLeft') &&
        !event.shiftKey && !event.metaKey && !event.getModifierState('AltGraph');
    } else if (down.delete(code) && !down.size && candidate) {
      // Deliver both real keyups so Windows is never left holding a modifier.
      candidate = false;
      release();
    }
  }
  for (const type of ['keydown', 'keyup', 'keypress']) {
    window.addEventListener(type, event => {
      if (type !== 'keypress' || shield) handle(event);
    }, true);
  }
  window.addEventListener('pointerdown', () => { candidate = false; }, true);
})();
