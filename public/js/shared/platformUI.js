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

  function stripLeadingEmoji(str) {
    return String(str || '')
      .replace(/^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\uFE0F\u200D]+/u, '')
      .trim();
  }

  function showToast(text, tone = 'info', duration = 3400) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const raw = stripLeadingEmoji(text) || String(text || '');
    const cleanHtml = window.PlatformIcons?.replaceEmojis
      ? window.PlatformIcons.replaceEmojis(escapeHtml(raw), { keepIcons: false })
      : escapeHtml(raw);
    const div = document.createElement('div');
    div.className = `toast ${tone}`;
    const iconName = ['success', 'warn', 'danger', 'info'].includes(tone) ? tone : 'info';
    const iconHtml = window.PlatformIcons?.svg ? window.PlatformIcons.svg(iconName) : '';
    div.innerHTML = `${iconHtml}<span>${cleanHtml || escapeHtml(raw)}</span>`;
    // Keep toast clean (1 crisp notification at a time so it never stacks over controls)
    while (container.children.length >= 1) {
      container.firstElementChild?.remove();
    }
    container.appendChild(div);
    notifications.after(() => {
      div.style.opacity = '0';
      div.style.transition = 'opacity 0.24s ease';
      notifications.after(() => div.remove(), 250);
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
    const svg = window.PlatformIcons?.svg;
    if (!svg) return '•';
    switch (tone) {
      case 'danger': return svg('danger');
      case 'success': return svg('success');
      case 'nope': return svg('kick');
      case 'warn': return svg('warn');
      case 'highlight': return svg('trophy');
      case 'action': return svg('cards');
      case 'turn': return svg('play');
      default: return svg('info');
    }
  }

  let seenLogCount = 0;
  let lastLogRoomKey = '';

  function resetLogUnread(total = 0) {
    seenLogCount = total;
    const badge = document.getElementById('pc-log-unread');
    if (badge) {
      badge.textContent = '0';
      badge.classList.add('hidden');
    }
  }

  function escapeRegex(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function renderEmptyState({ icon = 'trophy', title = '暂时空空的', desc = '', compact = false, actionHtml = '' } = {}) {
    const artHtml = window.PlatformIcons?.svg ? window.PlatformIcons.svg(icon) : '';
    return `
      <div class="pc-empty-state${compact ? ' is-compact' : ''}">
        <div class="pc-empty-art">${artHtml}</div>
        <div class="pc-empty-copy">
          <div class="pc-empty-title">${escapeHtml(title)}</div>
          ${desc ? `<div class="pc-empty-desc">${escapeHtml(desc)}</div>` : ''}
        </div>
        ${actionHtml || ''}
      </div>
    `;
  }

  /**
   * Formats server log text so EVERY player reference (humans + bots) renders with
   * their EXACT unified seat SVG portrait (never server emoji owls/hamsters/pandas),
   * and replaces content emojis with unified hand-drawn SVG micro-icons.
   */
  function formatRichLogHtml(rawText, players = [], meId = '') {
    const src = stripLeadingEmoji(rawText) || String(rawText || '');
    const list = Array.isArray(players) ? players.filter((p) => p && p.nickname) : [];
    const byName = new Map();
    list.forEach((p) => {
      if (!byName.has(p.nickname)) byName.set(p.nickname, p);
    });
    const names = [...byName.keys()].sort((a, b) => b.length - a.length);

    // Match optional preceding emoji cluster (server avatar emoji) + known player nickname OR historical "电脑·xxx"
    const emojiPrefix = '(?:[\\u{1F300}-\\u{1FAFF}\\u{2600}-\\u{27BF}\\u{2300}-\\u{23FF}\\uFE0F\\u200D]+\\s*)*';
    const parts = [];
    if (names.length > 0) {
      parts.push(...names.map((n) => escapeRegex(n)));
    }
    parts.push('电脑·[^\\s，。！!？?：:、()（）【】\\[\\]<>·]+');
    const tokenRe = new RegExp(`${emojiPrefix}(${parts.join('|')})`, 'gu');

    const cleanPlain = (seg) => {
      const esc = escapeHtml(seg);
      return window.PlatformIcons?.replaceEmojis
        ? window.PlatformIcons.replaceEmojis(esc, { keepIcons: true })
        : esc;
    };

    let out = '';
    let lastIdx = 0;
    let m;
    while ((m = tokenRe.exec(src)) !== null) {
      if (m.index > lastIdx) {
        out += cleanPlain(src.slice(lastIdx, m.index));
      }
      const matchedName = m[1];
      const playerObj = byName.get(matchedName) || {
        nickname: matchedName,
        isBot: matchedName.startsWith('电脑·')
      };
      const isMe = Boolean(meId && playerObj.id && playerObj.id === meId);
      out += `<span class="pc-log-player"><span class="pc-log-av">${renderAvatar(playerObj, {
        isMe,
        size: 'xs',
        prefix: 'lg'
      })}</span><span class="pc-log-pname">${escapeHtml(matchedName)}</span></span>`;
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < src.length) {
      out += cleanPlain(src.slice(lastIdx));
    }
    return out;
  }

  function renderLogList(logListEl, mobileBtnEl, logs = [], roomKey = '', players = [], meId = '') {
    if (!logListEl) return;
    if (roomKey && roomKey !== lastLogRoomKey) {
      lastLogRoomKey = roomKey;
      seenLogCount = logs.length;
    }
    logListEl.innerHTML = '';
    if (!logs.length) {
      logListEl.innerHTML = renderEmptyState({
        icon: 'log',
        title: '牌桌刚摆好',
        desc: '精彩出牌、投票与翻盘瞬间都会按顺序记录在这里。'
      });
    } else {
      logs.forEach((item) => {
        const div = document.createElement('div');
        div.className = `log-item tone-${item.tone || 'info'}`;
        div.innerHTML = `
          <span class="log-icon">${logToneIcon(item.tone)}</span>
          <div class="log-body">
            <span class="log-time">${escapeHtml(item.time || '')}</span>${formatRichLogHtml(item.text, players, meId)}
          </div>
        `;
        logListEl.appendChild(div);
      });
      logListEl.scrollTop = logListEl.scrollHeight;
    }

    const sidebarOpen = Boolean(document.getElementById('sidebar-panel')?.classList.contains('open'));
    if (sidebarOpen) {
      seenLogCount = logs.length;
    } else if (logs.length < seenLogCount) {
      seenLogCount = logs.length;
    }
    const unread = Math.max(0, logs.length - seenLogCount);
    const badge = document.getElementById('pc-log-unread');
    if (badge) {
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.classList.toggle('hidden', unread === 0);
    }

    // Update in-flow live commentary strip (zero overlap with game status chips!)
    const ticker = document.getElementById('pc-live-ticker');
    const tickerText = document.getElementById('pc-live-ticker-text');
    const tickerIcon = document.getElementById('pc-live-ticker-icon');
    const tickerCount = document.getElementById('pc-live-ticker-count');
    const latest = logs[logs.length - 1];
    if (ticker && tickerText) {
      if (latest) {
        tickerText.innerHTML = formatRichLogHtml(latest.text, players, meId);
        if (tickerIcon) tickerIcon.innerHTML = logToneIcon(latest.tone);
        if (tickerCount) {
          tickerCount.textContent = unread > 0 ? `未读 ${unread}` : `共 ${logs.length} 条`;
        }
        ticker.classList.remove('hidden');
      } else {
        ticker.classList.add('hidden');
      }
    }
  }

  function renderAvatar(player, opts = {}) {
    if (window.PlatformAvatars?.renderHtml) {
      return window.PlatformAvatars.renderHtml(player, opts);
    }
    return escapeHtml(player?.avatar || '');
  }

  function startConfetti(layerEl, options = {}) {
    if (!layerEl) return;
    const appEl = document.getElementById('app');
    if (
      appEl?.classList.contains('bc-reduced-motion') ||
      appEl?.classList.contains('av-reduced-motion')
    ) {
      stopConfetti(layerEl);
      return;
    }
    const mode = options.mode || 'default';
    if (!layerEl.classList.contains('hidden') && layerEl.dataset.fxMode === mode) return;
    layerEl.innerHTML = '';
    layerEl.dataset.fxMode = mode;
    layerEl.classList.remove('hidden', 'bc-firework-mode', 'bc-ash-mode');

    if (mode === 'ash') {
      layerEl.classList.add('bc-ash-mode');
      for (let i = 0; i < 28; i++) {
        const flake = document.createElement('div');
        flake.className = 'bc-ash-flake';
        const size = 5 + Math.floor(Math.random() * 6);
        flake.style.left = `${(Math.random() * 100).toFixed(1)}%`;
        flake.style.width = `${size}px`;
        flake.style.height = `${Math.max(4, size - 1)}px`;
        flake.style.setProperty('--drift', `${(Math.random() * 44 - 22).toFixed(0)}px`);
        flake.style.animationDuration = `${(3.2 + Math.random() * 2.8).toFixed(2)}s`;
        flake.style.animationDelay = `${(Math.random() * 2.2).toFixed(2)}s`;
        layerEl.appendChild(flake);
      }
      return;
    }

    const colors =
      mode === 'storybook_win'
        ? ['#f7c948', '#e88735', '#d95d39', '#4db3a8', '#fff1ce', '#56a868']
        : ['#f7c948', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#a855f7', '#fb923c'];
    const count = mode === 'storybook_win' ? 38 : 48;
    for (let i = 0; i < count; i++) {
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

    if (mode === 'storybook_win') {
      layerEl.classList.add('bc-firework-mode');
      const bursts = [
        { x: '20%', y: '24%', delay: '0s' },
        { x: '80%', y: '22%', delay: '0.45s' },
        { x: '50%', y: '16%', delay: '0.9s' }
      ];
      const rayColors = ['#f7c948', '#e88735', '#4db3a8', '#e24329', '#fff1ce', '#56a868', '#f4a640', '#d95d39'];
      bursts.forEach((b) => {
        const burstEl = document.createElement('div');
        burstEl.className = 'bc-firework-burst';
        burstEl.style.setProperty('--fx', b.x);
        burstEl.style.setProperty('--fy', b.y);
        for (let r = 0; r < 8; r++) {
          const ray = document.createElement('span');
          ray.className = 'bc-fw-ray';
          ray.style.setProperty('--ang', `${r * 45}deg`);
          ray.style.setProperty('--col', rayColors[r % rayColors.length]);
          ray.style.setProperty('--fdelay', b.delay);
          burstEl.appendChild(ray);
        }
        layerEl.appendChild(burstEl);
      });
    }
  }

  function stopConfetti(layerEl) {
    if (!layerEl) return;
    layerEl.classList.add('hidden');
    layerEl.classList.remove('bc-firework-mode', 'bc-ash-mode');
    delete layerEl.dataset.fxMode;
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
    stripLeadingEmoji,
    isBotTakeover,
    createEffectTimers,
    clearNotifications,
    showToast,
    copyText,
    getOpponentPositions,
    logToneIcon,
    formatRichLogHtml,
    renderEmptyState,
    renderLogList,
    resetLogUnread,
    renderAvatar,
    startConfetti,
    stopConfetti,
    showEmoteOnSeat
  };
})();
