(() => {
  window.GameClients = window.GameClients || {};

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Humans always have IDs prefixed with "p_", while lobby bots use "bot_".
  // When a human is kicked mid-game, server keeps their "p_" ID and sets isBot=true.
  function isBotTakeover(player) {
    return Boolean(player && player.isBot && !String(player.id || '').startsWith('bot_'));
  }

  // Timers belong to a single presentation. Cancel even the currently playing
  // item, which may otherwise schedule another overlay after the user exits.
  function createEffectTimers() {
    const pending = new Set();
    return {
      after(callback, ms) {
        const timer = setTimeout(() => {
          pending.delete(timer);
          callback();
        }, ms);
        pending.add(timer);
        return timer;
      },
      cancel(timer) {
        if (pending.delete(timer)) clearTimeout(timer);
      },
      clear() {
        pending.forEach(timer => clearTimeout(timer));
        pending.clear();
      }
    };
  }

  const notifications = createEffectTimers();
  let noticeGeneration = 0;
  function clearNotifications() {
    noticeGeneration++;
    notifications.clear();
    document.getElementById('toast-container')?.replaceChildren();
    document.querySelectorAll('.emote-bubble').forEach(bubble => bubble.remove());
  }

  function showToast(text, tone = 'info', duration = 3600) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `toast ${tone}`;
    div.textContent = text;
    container.appendChild(div);
    notifications.after(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.25s ease';
      notifications.after(() => div.remove(), 260);
    }, duration);
  }

  async function copyText(text, label) {
    const generation = noticeGeneration;
    try {
      await navigator.clipboard.writeText(text);
      if (generation !== noticeGeneration) return;
      showToast(`已复制${label}：${text}`, 'success', 2200);
    } catch (_) {
      if (generation !== noticeGeneration) return;
      showToast(`${label}：${text}`, 'info', 3000);
    }
  }

  /**
   * Shared Round-Table Opponent Coordinates for 1–9 opponents (2–10 players total!)
   * Tuned for both desktop landscape and mobile portrait without overlapping center zone.
   */
  function getOpponentPositions(count, isMobile) {
    const desktopLayouts = {
      1: [[50, 10]],
      2: [[22, 20], [78, 20]],
      3: [[12, 50], [50, 10], [88, 50]],
      4: [[12, 62], [24, 11], [76, 11], [88, 62]],
      5: [[11, 68], [15, 22], [50, 9], [85, 22], [89, 68]],
      6: [[12, 74], [11, 35], [32, 9.5], [68, 9.5], [89, 35], [88, 74]],
      7: [[13, 76], [10, 41], [25, 11], [50, 8], [75, 11], [90, 41], [87, 76]],
      8: [[13, 78], [9.5, 48], [14, 18], [36, 8], [64, 8], [86, 18], [90.5, 48], [87, 78]],
      9: [[13, 79], [9.5, 51], [12, 23], [30, 8.5], [50, 7.5], [70, 8.5], [88, 23], [90.5, 51], [87, 79]]
    };

    const mobileLayouts = {
      1: [[50, 11]],
      2: [[24, 15], [76, 15]],
      3: [[14, 50], [50, 11], [86, 50]],
      4: [[14, 63], [22, 15], [78, 15], [86, 63]],
      5: [[14, 71], [15, 30], [50, 10.5], [85, 30], [86, 71]],
      6: [[14, 75], [13.5, 42], [29, 13], [71, 13], [86.5, 42], [86, 75]],
      7: [[14, 78], [13.5, 46], [20, 15], [50, 10.5], [80, 15], [86.5, 46], [86, 78]],
      8: [[14, 80], [13, 55], [14, 29], [32, 11], [68, 11], [86, 29], [87, 55], [86, 80]],
      9: [[14, 81], [13, 57], [13, 33], [22, 13], [50, 9.5], [78, 13], [87, 33], [87, 57], [86, 81]]
    };

    const table = isMobile ? mobileLayouts : desktopLayouts;
    return table[count] || desktopLayouts[9];
  }

  function logToneIcon(tone) {
    switch (tone) {
      case 'danger': return '💣';
      case 'success': return '✅';
      case 'nope': return '🚫';
      case 'warn': return '⚡';
      case 'highlight': return '🏆';
      case 'action': return '🃏';
      case 'turn': return '👉';
      default: return '📌';
    }
  }

  function renderLogList(logListEl, mobileBtnEl, logs = []) {
    if (!logListEl) return;
    logListEl.innerHTML = '';
    logs.forEach((item) => {
      const div = document.createElement('div');
      div.className = `log-item tone-${item.tone || 'info'}`;
      div.innerHTML = `
        <span class="log-icon">${logToneIcon(item.tone)}</span>
        <div class="log-body">
          <span class="log-time">${item.time}</span>${escapeHtml(item.text)}
        </div>
      `;
      logListEl.appendChild(div);
    });
    logListEl.scrollTop = logListEl.scrollHeight;
    if (mobileBtnEl) mobileBtnEl.textContent = `📜 日志 (${logs.length})`;
  }

  function startConfetti(layerEl) {
    if (!layerEl || !layerEl.classList.contains('hidden')) return;
    layerEl.innerHTML = '';
    layerEl.classList.remove('hidden');
    const colors = ['#f7c948', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#a855f7', '#fb923c'];
    for (let i = 0; i < 48; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${(Math.random() * 100).toFixed(1)}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = `${(2.4 + Math.random() * 2.2).toFixed(2)}s`;
      piece.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
      piece.style.width = `${7 + Math.floor(Math.random() * 6)}px`;
      piece.style.height = `${12 + Math.floor(Math.random() * 10)}px`;
      layerEl.appendChild(piece);
    }
  }

  function stopConfetti(layerEl) {
    if (!layerEl) return;
    layerEl.classList.add('hidden');
    layerEl.innerHTML = '';
  }

  function showEmoteOnSeat(anchorEl, emoji, isPhrase = false) {
    if (!anchorEl) return;
    const old = anchorEl.querySelector('.emote-bubble');
    if (old) old.remove();
    const bubble = document.createElement('div');
    bubble.className = `emote-bubble${isPhrase ? ' phrase-bubble' : ''}`;
    bubble.textContent = emoji;
    anchorEl.appendChild(bubble);
    notifications.after(() => bubble.remove(), isPhrase ? 2800 : 2500);
  }

  window.PlatformUI = {
    escapeHtml,
    isBotTakeover,
    createEffectTimers,
    clearNotifications,
    showToast,
    copyText,
    getOpponentPositions,
    logToneIcon,
    renderLogList,
    startConfetti,
    stopConfetti,
    showEmoteOnSeat
  };
})();
