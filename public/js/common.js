// Helpers shared by the menu, solo and multiplayer pages: safe storage,
// local dates, sharing and swipe input.
(function () {
  'use strict';

  // localStorage throws when storage is blocked or full (private windows,
  // school devices). Losing a save must never stop the game.
  const store = {
    get(key, fallback) {
      try {
        const value = JSON.parse(localStorage.getItem(key));
        return value === null ? fallback : value;
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* play on */ }
    },
  };

  /** Local calendar day as YYYY-MM-DD, optionally shifted by whole days. */
  function dateKey(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Days in a row, or 0 once a day has been missed. */
  function currentStreak(daily) {
    return daily && (daily.date === dateKey() || daily.date === dateKey(-1)) ? daily.streak || 0 : 0;
  }

  /** Native share sheet, else clipboard, else a copyable prompt (plain-http LAN). */
  async function share(text, button) {
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    await copy(text, button);
  }

  async function copy(text, button) {
    try {
      await navigator.clipboard.writeText(text);
      const label = button.textContent;
      if (label === 'Copied!') return;
      button.textContent = 'Copied!';
      setTimeout(() => { button.textContent = label; }, 1500);
    } catch {
      window.prompt('Copy this:', text);
    }
  }

  /** Calls onDir('N'|'E'|'S'|'W') once per SWIPE_STEP dragged, so a long drag keeps walking. */
  const SWIPE_STEP = 36;
  function onSwipe(el, onDir) {
    let x = 0, y = 0;
    el.addEventListener('touchstart', (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      const dx = e.touches[0].clientX - x, dy = e.touches[0].clientY - y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_STEP) return;
      x += dx; y += dy;
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N'));
    }, { passive: true });
  }

  /** True while the user is typing or driving a form control with the keyboard. */
  function isFormTarget(el) {
    if (el.tagName === 'INPUT') return el.type !== 'checkbox';
    return el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
  }

  window.mazeCommon = { store, dateKey, currentStreak, share, copy, onSwipe, isFormTarget };
})();
