(() => {
  const { mascot, scene } = window.PartyArt;
  const { logo, icon } = window.PartyDecor;
  const games = {
    bomb_cat: ['拆弹猫', '欢乐', 10, '把爆炸猫留给下一位倒霉蛋！', '橘子'],
    avalon: ['圆桌骑士', '烧脑', 30, '最会说服你的人，也许是刺客。', '小骑士'],
    freak_games: ['怪咖运动会', '欢乐', 20, '选好怪咖小队，跑出离谱冠军！', '飞毛腿'],
    banquet_bell: ['宴会抢铃', '反应', 10, '同种果实正好五个，快抢铃！', '金铃'],
    sixth_barrel: ['第六桶', '烧脑', 15, '按大小排队，别让第六桶落到自己手里！', '橡木桶'],
    midnight_testimony: ['午夜证词', '推理', 20, '六枚蜡印，一次指控。谁在午夜说谎？', '提灯官'],
    all_in_tavern: ['全押酒馆', '欢乐', 20, '虚拟筹码，仅供娱乐。收手还是再翻一张？', '酒馆掌柜'],
    three_kingdoms: ['三国风云', '谋略', 25, '主公亮旗，众将藏心。谁会为你挡下这一箭？', '小策士']
  };
  // Local WebP covers (<= 250KB each, named by game id). Missing/failed ids gracefully fall back to SVG scene().
  const COVER_ART = {
    bomb_cat: { src: '/images/covers/bomb_cat.webp', srcset: '/images/covers/bomb_cat.webp 1x, /images/bomb-cat/cover@2x.webp 2x' },
    avalon: { src: '/images/covers/avalon.webp' },
    freak_games: { src: '/images/covers/freak_games.webp' },
    banquet_bell: { src: '/images/covers/banquet_bell.webp' },
    sixth_barrel: { src: '/images/covers/sixth_barrel.webp' },
    midnight_testimony: { src: '/images/covers/midnight_testimony.webp' },
    all_in_tavern: { src: '/images/covers/all_in_tavern.webp' },
    three_kingdoms: { src: '/images/covers/three_kingdoms.webp' },
    locked: { src: '/images/covers/locked.webp' }
  };
  function coverMarkup(id, prefix) {
    const fallback = scene(id, prefix);
    const art = COVER_ART[id];
    if (!art) return fallback;
    const srcset = art.srcset ? ` srcset="${art.srcset}"` : '';
    return `${fallback}<img class="pm-cover-img" src="${art.src}"${srcset} alt="" draggable="false" loading="eager" decoding="async" onerror="this.remove()">`;
  }
  const ids = Object.keys(games);
  const $ = id => document.getElementById(id);
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem('party_' + key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem('party_' + key, JSON.stringify(value)); } catch {}
  }

  // A looping waltz, scheduled in audio time after a user gesture.
  function soundtrack(prefs) {
    let ctx, bus, timer, next, beat = 0, active = true;
    const chords = [[48,64,67],[43,62,67],[45,60,64],[40,59,64],
      [41,60,65],[48,64,67],[38,60,65],[43,59,62]];
    const melody = [
      76,0,79,81,79,76, 74,0,71,0,67,0, 72,0,76,79,76,72, 71,0,0,0,67,0,
      69,0,72,76,77,0, 76,0,72,0,67,0, 65,0,69,72,74,0, 71,0,0,0,67,0,
      72,0,76,79,84,0, 83,0,79,0,74,0, 81,79,76,0,72,0, 76,0,0,0,71,0,
      72,0,69,0,77,0, 76,74,72,0,67,0, 69,0,74,0,77,76, 74,0,71,0,67,0
    ];
    function note(pitch, start, length, gain, dest, type = 'sine') {
      if (!pitch || !gain) return;
      const osc = ctx.createOscillator(), env = ctx.createGain();
      osc.type = type;
      osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(gain, start + .012);
      env.gain.exponentialRampToValueAtTime(.0001, start + length);
      osc.connect(env).connect(dest);
      osc.start(start);
      osc.stop(start + length + .03);
    }
    function queue() {
      if (next < ctx.currentTime) next = ctx.currentTime + .02;
      while (next < ctx.currentTime + .4) {
        const chord = chords[Math.floor(beat/6) % 8];
        if (beat%6 === 0) note(chord[0], next, .86, .15, bus, 'triangle');
        if (beat%2 === 0 && beat%6) {
          note(chord[1], next, .43, .065, bus);
          note(chord[2], next, .45, .05, bus);
        }
        note(melody[beat], next, .66, .095, bus);
        if (melody[beat]) note(melody[beat]+12, next, .32, .018, bus);
        next += .225;
        beat = (beat+1) % melody.length;
      }
    }
    function sync() {
      if (!ctx) return;
      const play = active && !document.hidden && prefs.music && prefs.volume;
      bus.gain.setTargetAtTime(play ? prefs.volume / 100 : 0, ctx.currentTime, .035);
      if (!play) { clearInterval(timer); timer = null; }
      else if (!timer) { next = ctx.currentTime + .04; queue(); timer = setInterval(queue, 120); }
    }
    function unlock() {
      if (!active) return;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!ctx) {
        ctx = new Audio();
        bus = ctx.createGain();
        bus.gain.value = 0;
        bus.connect(ctx.destination);
        sync();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    document.addEventListener('visibilitychange', sync);
    for (const type of ['pointerdown','keydown']) window.addEventListener(type, unlock, true);
    return {
      sync,
      visible(value) { if (active !== value) { active = value; sync(); } },
      chime(press = false) {
        if (!ctx || !prefs.fx || !active) return;
        const v = prefs.sounds * .0012;
        note(press ? 76 : 79, ctx.currentTime, .12, v, ctx.destination);
        if (press) note(83, ctx.currentTime+.055, .2, v, ctx.destination);
      }
    };
  }

  window.mountPartyMenu = ({ selectGame, getRulesContent, saveNickname }) => {
    const root = $('screen-home'), nick = $('input-nickname'), code = $('input-room-code');
    const grid = $('game-hall-grid'), guide = $('pm-help'), list = $('pm-list');
    const prefs = {
      music: true, fx: true, volume: 35, sounds: 50, avatar: ids[0],
      motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, ...read('prefs', {})
    };
    const isValidAv = (k) =>
      (window.PlatformAvatars?.isValidKey ? window.PlatformAvatars.isValidKey(k) : ids.includes(k));
    if (!isValidAv(prefs.avatar)) prefs.avatar = ids[0];
    const audio = soundtrack(prefs);
    const musicListeners = new Set();
    window.PartyMenuAudio = {
      isMusicEnabled: () => Boolean(prefs.music && prefs.volume > 0),
      toggleMusic() {
        prefs.music = !prefs.music;
        if (prefs.music && !prefs.volume) prefs.volume = 35;
        updatePrefs();
        return Boolean(prefs.music && prefs.volume > 0);
      },
      onChange(fn) {
        if (typeof fn === 'function') musicListeners.add(fn);
      }
    };
    let page = 'home', history = [], catalog = [], order = [], pos = 0, rule = 0;
    let selected = ids[0], step = 0, visible = true, lastFocus;
    const recent = () => read('recent', '');
    const initialName = nick.value.trim() || '小橘' + Math.floor(1000 + Math.random()*9000);
    nick.value = initialName;
    saveNickname(initialName);
    root.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
    $('pm-logo').innerHTML = logo();
    $('pm-details').innerHTML = window.PartyDecor.castleDetails();
    const castle = $('pm-scene');
    let frame = 0, x = 0, y = 0, targetX = 0, targetY = 0;
    function resetPan() {
      if (frame) cancelAnimationFrame(frame);
      frame = x = y = targetX = targetY = 0;
      castle.style.transform = '';
    }
    function pan() {
      // Only update the backdrop layer, never inherited properties on the menu.
      x += (targetX - x) * .16;
      y += (targetY - y) * .16;
      const done = Math.abs(targetX-x) + Math.abs(targetY-y) < .08;
      if (done) { x = targetX; y = targetY; }
      castle.style.transform = 'translate3d('+(-x)+'px,'+(-y)+'px,0)';
      frame = done ? 0 : requestAnimationFrame(pan);
    }
    const pickerItems = window.PlatformAvatars?.getPickerList
      ? window.PlatformAvatars.getPickerList()
      : ids.map((id) => ({ key: id, label: games[id][4] }));
    $('pm-avatars').innerHTML = pickerItems
      .map((item, i) => {
        const html = window.PlatformAvatars?.renderByKey
          ? window.PlatformAvatars.renderByKey(item.key, 'avatar' + i)
          : mascot(item.key, 'avatar' + i);
        return `<button data-avatar="${item.key}" aria-label="${item.label}" title="${item.label}">${html}</button>`;
      })
      .join('');
    function profile() {
      const name = nick.value.trim() || initialName;
      $('pm-name').textContent = name;
      $('pm-portrait').innerHTML = window.PlatformAvatars?.renderByKey
        ? window.PlatformAvatars.renderByKey(prefs.avatar, 'badge')
        : mascot(prefs.avatar, 'badge');
      root.querySelector('.pm-identity span').textContent = '以「' + name + '」加入';
      for (const b of $('pm-avatars').children) b.setAttribute('aria-pressed', b.dataset.avatar === prefs.avatar);
      try {
        window.dispatchEvent(new CustomEvent('party:profile-change', { detail: { name, avatar: prefs.avatar } }));
      } catch (_) {}
    }
    function updatePrefs() {
      write('prefs', prefs);
      audio.sync();
      musicListeners.forEach((fn) => {
        try { fn(Boolean(prefs.music && prefs.volume > 0)); } catch (_) {}
      });
      for (const key of ['music','fx']) {
        const symbol = icon(key === 'music' ? 'music' : 'sound');
        const label = key === 'music' ? '背景音乐' : '菜单音效';
        const main = $('pm-'+key), other = $('pm-toggle-'+key);
        for (const b of [main,other]) {
          b.innerHTML = symbol + (b === main ? '' : label);
          b.setAttribute('aria-pressed', prefs[key]);
          b.title = (prefs[key] ? '关闭' : '开启') + label;
        }
      }
      for (const key of ['volume','sounds']) {
        const slider = $('pm-'+key);
        slider.value = prefs[key];
        slider.nextElementSibling.textContent = slider.value + '%';
      }
      $('pm-motion').setAttribute('aria-checked', prefs.motion);
      $('pm-motion').textContent = prefs.motion ? '开' : '关';
      root.classList.toggle('pm-still', !prefs.motion);
      if (!prefs.motion) resetPan();
    }
    profile();
    updatePrefs();
    nick.oninput = () => {
      if (nick.value.trim()) { saveNickname(nick.value.trim()); profile(); }
    };
    $('pm-avatars').onclick = e => {
      const b = e.target.closest('button');
      if (b) { prefs.avatar = b.dataset.avatar; profile(); write('prefs', prefs); }
    };
    for (const key of ['music','fx']) {
      $('pm-'+key).onclick = $('pm-toggle-'+key).onclick = () => {
        prefs[key] = !prefs[key];
        const level = key === 'music' ? 'volume' : 'sounds';
        if (prefs[key] && !prefs[level]) prefs[level] = 35;
        updatePrefs();
      };
    }
    for (const key of ['volume','sounds']) {
      $('pm-'+key).oninput = e => {
        prefs[key] = +e.target.value;
        prefs[key === 'volume' ? 'music' : 'fx'] = !!prefs[key];
        updatePrefs();
      };
    }
    $('pm-sounds').onchange = () => audio.chime(true);
    $('pm-motion').onclick = () => { prefs.motion = !prefs.motion; updatePrefs(); };
    $('pm-share').onclick = async () => {
      const url = location.origin + location.pathname;
      try {
        if (navigator.clipboard) await navigator.clipboard.writeText(url);
        else {
          const field = document.createElement('textarea');
          field.value = url;
          root.append(field);
          field.select();
          const copied = document.execCommand('copy');
          field.remove();
          if (!copied) throw Error();
        }
        window.PlatformUI.showToast('派对链接已复制，快发给朋友吧！','success');
      } catch { window.prompt('复制派对链接', url); }
    };

    let playedRound;
    try { playedRound = sessionStorage.getItem('party_active_round'); } catch {}
    function trackRound(state) {
      const { status, me, gameType: id, code, roundNumber } = state;
      if (!me || me.spectator || !ids.includes(id) || status === 'lobby') return;
      const key = [id,code,roundNumber,me.id].join(':');
      // A player joining a finished room did not participate in its last round.
      if (status === 'playing' && playedRound !== key) {
        playedRound = key;
        try { sessionStorage.setItem('party_active_round', key); } catch {}
        write('recent', id);
      }
      if (status !== 'finished' || playedRound !== key) return;
      const records = read('records', {});
      if (records[key]) return;
      const mtRole = state.midnight?.reveal?.roles?.[me.id] || state.midnight?.self?.role;
      const mtCamp = ['killer', 'accomplice'].includes(mtRole) ? 'killers' : mtRole ? 'investigators' : null;
      const won = id === 'avalon'
        ? !!state.winnerTeam && state.avalon?.myRole?.camp === state.winnerTeam
        : id === 'midnight_testimony'
          ? !!state.winnerTeam && mtCamp === state.winnerTeam
          : state.winnerId === me.id ||
            (id === 'banquet_bell' && state.banquetBell?.result?.rankings.some(r => r.playerId === me.id && r.rank === 1)) ||
            (id === 'sixth_barrel' && state.sixthBarrel?.winnerIds?.includes(me.id)) ||
            (id === 'all_in_tavern' && state.tavern?.winnerIds?.includes(me.id));
      records[key] = { id, won: !!won };
      write('records', records);
    }
    function showRecords() {
      const results = Object.values(read('records', {}));
      const wall = $('pm-wall');
      if (!results.length) {
        wall.classList.add('is-empty-wall');
        wall.innerHTML = `
          <div class="pc-empty-state">
            <div class="pc-empty-art">${window.PlatformIcons?.svg ? window.PlatformIcons.svg('trophy') : icon('cup')}</div>
            <div class="pc-empty-title">奖杯架还空着呢</div>
            <div class="pc-empty-desc">在这台设备上打完第一局后，你的胜场与胜率徽章就会亮在这里！</div>
            <button type="button" class="btn btn-primary btn-sm" id="pm-empty-play-btn">挑款游戏开一局</button>
          </div>
        `;
        wall.querySelector('#pm-empty-play-btn')?.addEventListener('click', () => navigate('catalog'));
        return;
      }
      wall.classList.remove('is-empty-wall');
      wall.innerHTML = ids.map((id, i) => {
        const played = results.filter(r => r.id === id);
        const wins = played.filter(r => r.won).length;
        const rate = played.length ? Math.round(wins*100/played.length)+'%' : '—';
        return `<article>
          <div class="pm-trophy ${wins ? 'won' : ''}">${icon('cup')}${mascot(id,'stat'+i)}</div>
          <div class="pm-plaque"><h3>${games[id][0]}</h3>
            <dl><div><dt>胜场</dt><dd>${wins}</dd></div><div><dt>总局数</dt><dd>${played.length}</dd></div><div><dt>胜率</dt><dd>${rate}</dd></div></dl>
          </div></article>`;
      }).join('');
    }
    function showRule(i) {
      rule = (i + ids.length) % ids.length;
      const id = ids[rule];
      $('pm-tabs').innerHTML = ids.map((id,j) => `<button aria-pressed="${rule===j}">${games[id][0]}</button>`).join('');
      $('pm-guide').innerHTML = `<div>${coverMarkup(id,'guide')}</div><section tabindex="0">${getRulesContent(id).html}</section>`;
    }
    $('pm-tabs').onclick = e => {
      if (!e.target.matches('button')) return;
      showRule([...$('pm-tabs').children].indexOf(e.target));
      $('pm-tabs').children[rule].focus({preventScroll:true});
    };

    function buildDeck() {
      const last = recent();
      order = ids.filter(id => catalog.some(g => g.id === id && !g.comingSoon));
      order.sort((a,b) => Number(b === last) - Number(a === last));
      order.push('locked');
      grid.innerHTML = order.map((id,i) => {
        const game = catalog.find(g => g.id === id);
        const [name,tag,minutes,pitch] = games[id] || ['敬请期待','','','城堡里还有一扇上锁的小门，下次聚会见！'];
        return `<button class="pm-card" data-game-id="${id}" aria-label="${name}">
          <span class="pm-art">${coverMarkup(id,'card'+i)}</span>
          ${id === last ? '<span class="pm-last">上次玩过</span>' : ''}
          <strong>${name}</strong>
          <span class="pm-meta">${!game ? '<span class="pm-meta-locked">神秘新游 · 敬请期待</span>' :
            `<span>${icon('friends')}${game.minPlayers}–${game.maxPlayers} 人</span>
            <span>${icon('clock')}${minutes} 分钟</span><b>${tag}</b>`}</span>
          <span class="pm-pitch">${pitch}</span>
          <span class="pm-enter${game ? '' : ' is-locked'}" aria-disabled="${!game}">${game ? '进入房间' : '尚未开放'}</span>
        </button>`;
      }).join('');
      $('pm-dots').innerHTML = order.map((id,i) => `<button aria-label="第 ${i+1} 张"></button>`).join('');
    }
    function choose(index) {
      if (!order.length) return;
      pos = (index + order.length) % order.length;
      [...grid.children].forEach((card,i) => {
        let offset = i - pos;
        if (offset > order.length/2) offset -= order.length;
        if (offset < -order.length/2) offset += order.length;
        card.dataset.offset = offset;
        card.tabIndex = offset ? -1 : 0;
        card.setAttribute('aria-current', !offset);
        $('pm-dots').children[i].setAttribute('aria-pressed', !offset);
      });
      if (grid.contains(document.activeElement)) grid.children[pos].focus({preventScroll:true});
    }
    function rotate(delta) { choose(pos + delta); }
    function enter() {
      const id = order[pos], game = catalog.find(g => g.id === id);
      if (!game) return window.PlatformUI.showToast('神秘游戏还在路上，敬请期待！','info');
      selected = id;
      selectGame(id);
      $('entry-game-icon').innerHTML = mascot(id,'entry');
      $('entry-game-title').textContent = games[id][0];
      $('entry-game-subtitle').textContent = game.minPlayers+'–'+game.maxPlayers+' 人 · '+games[id][2]+' 分钟 · '+games[id][1];
      navigate('entry');
    }
    grid.onclick = e => {
      const card = e.target.closest('.pm-card');
      if (!card) return;
      const offset = +card.dataset.offset;
      if (offset) {
        rotate(offset);
        audio.chime();
        return;
      }
      enter();
    };
    $('pm-dots').onclick = e => {
      if (e.target.matches('button')) choose([...$('pm-dots').children].indexOf(e.target));
    };
    root.querySelector('.pm-prev').onclick = () => rotate(-1);
    root.querySelector('.pm-next').onclick = () => rotate(1);
    let down, blockClick = false;
    const track = $('pm-track');
    track.onpointerdown = e => {
      blockClick = false;
      if (e.target.closest('.pm-round')) return;
      down = { x: e.clientX, y: e.clientY };
    };
    track.onpointercancel = () => down = null;
    window.addEventListener('pointerup', e => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (Math.abs(delta) < 35 || !visible || page !== 'catalog') return;
      blockClick = true;
      rotate(delta > 0 ? -1 : 1);
      audio.chime();
      setTimeout(() => { blockClick = false; }, 250);
    });
    track.addEventListener('click', e => {
      if (blockClick) { e.preventDefault(); e.stopPropagation(); blockClick = false; }
    }, true);

    function finishHelp() {
      if (!guide.hidden) { guide.hidden = true; write('guided', true); }
    }
    function hint() {
      const info = [
        ['先取个好名字','点右上角名牌，改昵称、挑头像。'],
        ['挑一款游戏','点「开始派对」，滑动卡片选游戏。'],
        ['叫朋友来玩','建好房间，把 6 位房间码发给朋友。']
      ][step];
      guide.hidden = false;
      guide.dataset.step = step;
      guide.querySelector('span').textContent = (step+1)+' / 3';
      guide.querySelector('strong').textContent = info[0];
      guide.querySelector('p').textContent = info[1];
      $('pm-step').textContent = step === 2 ? '知道了' : '下一步';
    }
    $('pm-skip').onclick = finishHelp;
    $('pm-step').onclick = () => { if (++step === 3) finishHelp(); else hint(); };

    function navigate(next, reverse = false) {
      finishHelp();
      if (page === 'settings') {
        nick.value = nick.value.trim() || initialName;
        saveNickname(nick.value);
        profile();
      }
      if (next === 'settings' && page !== next) lastFocus = document.activeElement;
      if (!reverse && next !== page) history.push(page);
      const old = page;
      if (page === 'home' && next !== page) resetPan();
      page = next;
      root.dataset.view = page;
      root.classList.toggle('pm-back', reverse);
      root.querySelectorAll('[data-page]').forEach(panel => {
        panel.hidden = !panel.dataset.page.split(' ').includes(page);
        if (!panel.hidden) panel.scrollTop = 0;
      });
      $('btn-back-hall').hidden = page === 'home';
      $('pm-footer').hidden = page !== 'home';
      if (page === 'catalog') {
        if (!order.length) {
          buildDeck();
          const keepIdx = selected ? order.indexOf(selected) : -1;
          choose(keepIdx >= 0 ? keepIdx : 0);
        } else if (!reverse) {
          const prevSelected = order[pos] || selected;
          buildDeck();
          const keepIdx = prevSelected ? order.indexOf(prevSelected) : -1;
          choose(keepIdx >= 0 ? keepIdx : 0);
        }
      }
      if (page === 'records') showRecords();
      if (page === 'rules' && !reverse) showRule(old === 'entry' ? ids.indexOf(selected) : 0);
      let target = {
        home: list.querySelector('.pm-picked'), settings: nick, join: code,
        entry: $('btn-create-room'), catalog: grid.children[pos],
        records: $('btn-back-hall'), rules: $('pm-tabs').children[rule]
      }[page];
      if (old === 'settings' && page === 'home' && lastFocus?.offsetWidth && lastFocus !== document.body) target = lastFocus;
      target?.focus({preventScroll:true});
      if (page === 'settings' || page === 'join') target?.select?.();
    }
    function back() {
      if (!guide.hidden) return finishHelp();
      if (page !== 'home') navigate(history.pop() || 'home', true);
    }
    $('btn-back-hall').onclick = back;
    $('btn-home-rules').onclick = () => navigate('rules');
    $('pm-profile').onclick = () => {
      if (page === 'settings') { nick.focus(); nick.select(); }
      else navigate('settings');
    };
    $('pm-save').onclick = () => {
      if (!nick.value.trim()) {
        window.PlatformUI.showToast('请输入昵称','warn');
        return nick.focus();
      }
      back();
    };
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
    root.addEventListener('click', e => {
      if (e.target.closest('button')) audio.chime(true);
    });
    function pick(b) {
      if (list.contains(b)) {
        for (const btn of list.children) btn.classList.toggle('pm-picked', btn === b);
      }
    }
    root.addEventListener('pointerover', e => {
      const b = e.target.closest('button');
      if (!b || b.contains(e.relatedTarget) || e.pointerType === 'touch') return;
      pick(b);
      audio.chime();
    });
    root.addEventListener('focusin', e => pick(e.target));
    root.addEventListener('pointermove', e => {
      if (!visible || page !== 'home' || !prefs.motion || e.pointerType !== 'mouse') return;
      targetX = (e.clientX/innerWidth-.5)*16;
      targetY = (e.clientY/innerHeight-.5)*10;
      if (!frame) frame = requestAnimationFrame(pan);
    });

    // Holding Enter must not select the next screen's default action as well.
    root.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.repeat) {
        e.preventDefault();
        e.stopPropagation();
      }
    },true);
    window.addEventListener('keydown', e => {
      if (!visible || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      const key = e.key, target = document.activeElement;
      const horizontal = key==='ArrowLeft' || key==='ArrowRight';
      const arrow = horizontal || key==='ArrowDown' || key==='ArrowUp';
      const dir = key==='ArrowLeft' || key==='ArrowUp' ? -1 : 1;
      if (key==='Escape') { e.preventDefault(); back(); return; }
      if (!guide.hidden && (arrow || key==='Enter')) {
        e.preventDefault();
        if (key==='Enter') (guide.contains(target) ? target : $('pm-step')).click();
        else (target === $('pm-step') ? $('pm-skip') : $('pm-step')).focus();
        return;
      }
      if (key==='Enter') {
        if (target === nick) { e.preventDefault(); $('pm-save').click(); }
        else if (target === code || target?.matches('button')) return;
        else if (target?.matches('input[type=range]')) target.blur();
        else if (page === 'catalog') { e.preventDefault(); enter(); }
        else if (page === 'home') { e.preventDefault(); list.querySelector('.pm-picked').click(); }
        return;
      }
      if (!arrow || (horizontal && target?.matches('input'))) return;
      e.preventDefault();
      audio.chime();
      if (page === 'catalog') {
        rotate(dir);
        return grid.children[pos]?.focus({preventScroll:true});
      }
      if (page === 'rules') {
        if (horizontal) { showRule(rule+dir); $('pm-tabs').children[rule].focus(); }
        else {
          const text = $('pm-guide').querySelector('section');
          const before = text.scrollTop;
          text.scrollBy(0,dir*90);
          if (before === text.scrollTop) $('pm-rules').scrollBy(0,dir*90);
        }
        return;
      }
      if (page === 'records') return $('pm-records').scrollBy(0,dir*90);
      let controls;
      if (page === 'home') {
        if (horizontal) controls = [list.querySelector('.pm-picked'), ...$('pm-bar').children, $('pm-share')];
        else {
          controls = [...list.children];
          if (!list.contains(target)) {
            const index = controls.findIndex(b => b.classList.contains('pm-picked'));
            return controls[(index + dir + controls.length) % controls.length].focus();
          }
        }
      } else {
        const panel = root.querySelector('[data-page]:not([hidden])');
        controls = [...panel.querySelectorAll('button,input')].filter(b => b.offsetWidth && !b.disabled);
      }
      if (!controls.length) return;
      const i = controls.indexOf(target);
      controls[i < 0 ? 0 : (i + dir + controls.length)%controls.length].focus();
    });

    if (code.value) navigate('join');
    else {
      root.dataset.view = 'home';
      if (!read('guided', false)) hint();
    }
    return {
      trackRound,
      setCatalog(data) {
        catalog = data;
        if (page === 'catalog') { buildDeck(); choose(0); }
      },
      home(keepGameId) {
        if (keepGameId && ids.includes(keepGameId)) {
          selected = keepGameId;
          if (order.length) {
            const idx = order.indexOf(keepGameId);
            if (idx >= 0) pos = idx;
          }
          history = ['home'];
          navigate('catalog', true);
          return;
        }
        history = [];
        navigate('home', true);
      },
      setVisible(value) {
        if (visible === value) return;
        visible = value;
        audio.visible(value);
        if (value) profile();
        else { resetPan(); finishHelp(); }
      }
    };
  };
})();
