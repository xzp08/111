import {
  AVALON_ROLES,
  computeVisibilityForPlayer,
  getFailsRequired,
  getQuestTeamSizes,
  getRoleDistribution
} from './config.js';

function shuffleInPlace(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createInitialAvalonState() {
  return {
    roles: new Map(), // playerId -> roleId (SERVER PRIVATE until GAME_OVER)
    questSizes: [],
    questIndex: 0, // 0..4
    quests: [], // [{ questNumber, requiredSize, failsRequired, status: 'pending'|'success'|'fail', teamIds, teamNames, successCount, failCount }]
    goodScore: 0,
    evilScore: 0,
    captainSeatIndex: 0,
    consecutiveRejects: 0,
    proposedTeamIds: [],
    teamVotes: new Map(), // playerId -> boolean (true=approve, false=reject)
    lastVoteResult: null, // { approved, approveIds, rejectIds, approveNames, rejectNames, teamNames, rejectStreak }
    questVotes: new Map(), // playerId -> boolean (true=success, false=fail) (SERVER PRIVATE!)
    lastQuestResult: null, // { questNumber, result, successCount, failCount, teamNames, failsRequired }
    assassinationResult: null, // { assassinId, assassinName, targetId, targetName, targetRoleId, targetRoleName, hitMerlin }
    winReason: '',
    phaseTimer: null, // { phase, expiresAt, durationMs }
    timers: {
      phase: null,
      bot: null
    }
  };
}

export const avalonModule = {
  id: 'avalon',
  name: '圆桌骑士',
  subtitle: '5–10 人中世纪身份推理（阿瓦隆）',
  description: '梅林潜伏、派西维尔辨真假、五轮组队出征与终局刺杀，纯正服务端隔离身份推理。',
  icon: '⚔️🛡️',
  badge: '5–10 人 · 身份推理',
  minPlayers: 5,
  maxPlayers: 10,
  themeClass: 'theme-avalon',
  comingSoon: false,
  supportsBots: true,
  supportsDebug: false,
  settingsSchema: [
    {
      key: 'pace',
      label: '⏱️ 讨论节奏',
      options: [
        { value: 'standard', label: '标准 (90s/30s/30s)' },
        { value: 'fast', label: '快速 (45s/20s/20s)' }
      ]
    }
  ],

  getDefaultSettings(options = {}) {
    return {
      pace: 'standard',
      proposeTimeoutMs: options.avalonProposeMs ?? 90000,
      voteTimeoutMs: options.avalonVoteMs ?? 30000,
      questTimeoutMs: options.avalonQuestMs ?? 30000,
      assassinateTimeoutMs: options.avalonAssassinateMs ?? 60000
    };
  },

  validateSettingsPatch(patch = {}) {
    const clean = {};
    if (patch.pace !== undefined) {
      if (patch.pace === 'standard') {
        clean.pace = 'standard';
        clean.proposeTimeoutMs = 90000;
        clean.voteTimeoutMs = 30000;
        clean.questTimeoutMs = 30000;
      } else if (patch.pace === 'fast') {
        clean.pace = 'fast';
        clean.proposeTimeoutMs = 45000;
        clean.voteTimeoutMs = 20000;
        clean.questTimeoutMs = 20000;
      } else {
        throw new Error('不支持的节奏档位');
      }
    }
    return clean;
  },

  initRoom(room) {
    room.avalon = createInitialAvalonState();
  },

  clearTimers(room) {
    const av = room.avalon;
    if (!av || !av.timers) return;
    if (av.timers.phase) {
      clearTimeout(av.timers.phase);
      av.timers.phase = null;
    }
    if (av.timers.bot) {
      clearTimeout(av.timers.bot);
      av.timers.bot = null;
    }
    av.phaseTimer = null;
  },

  getSeatedPlayers(room) {
    return room.players.filter((p) => !p.spectator);
  },

  getCaptain(room) {
    const seated = this.getSeatedPlayers(room);
    if (seated.length === 0) return null;
    return seated[room.avalon.captainSeatIndex % seated.length];
  },

  getAssassin(room) {
    const seated = this.getSeatedPlayers(room);
    return seated.find((p) => room.avalon.roles.get(p.id) === 'assassin') || null;
  },

  startPhaseTimer(room, phase, durationMs, onTimeout, ctx) {
    const av = room.avalon;
    if (av.timers.phase) {
      clearTimeout(av.timers.phase);
      av.timers.phase = null;
    }
    const ms = Math.max(50, Number(durationMs) || 30000);
    av.phaseTimer = {
      phase,
      durationMs: ms,
      expiresAt: Date.now() + ms
    };
    av.timers.phase = setTimeout(() => {
      av.timers.phase = null;
      av.phaseTimer = null;
      if (room.status !== 'playing' || room.phase !== phase) return;
      onTimeout();
    }, ms);
  },

  startGame(room, ctx) {
    this.clearTimers(room);
    const seated = this.getSeatedPlayers(room);
    const n = seated.length;
    const roleIds = getRoleDistribution(n);
    shuffleInPlace(roleIds, ctx.rng);

    const av = createInitialAvalonState();
    seated.forEach((p, idx) => {
      p.alive = true;
      p.hand = [];
      av.roles.set(p.id, roleIds[idx]);
    });

    av.questSizes = getQuestTeamSizes(n);
    av.quests = av.questSizes.map((size, idx) => ({
      questNumber: idx + 1,
      requiredSize: size,
      failsRequired: getFailsRequired(n, idx),
      status: 'pending',
      teamIds: [],
      teamNames: [],
      successCount: null,
      failCount: null
    }));

    av.captainSeatIndex = Math.floor(ctx.rng() * n);
    room.avalon = av;

    const goodCount = roleIds.filter((r) => AVALON_ROLES[r].camp === 'good').length;
    const evilCount = n - goodCount;

    ctx.addLog(
      `⚔️ 第 ${room.roundNumber} 局「圆桌骑士」开始！共 ${n} 位骑士（正义 ${goodCount} 人 vs 邪恶 ${evilCount} 人），身份已私下发放`,
      'highlight'
    );

    this.enterTeamPropose(room, ctx);
  },

  enterTeamPropose(room, ctx) {
    const av = room.avalon;
    const seated = this.getSeatedPlayers(room);
    const captain = this.getCaptain(room);
    const quest = av.quests[av.questIndex];

    room.phase = 'TEAM_PROPOSE';
    av.proposedTeamIds = [];
    av.teamVotes = new Map();
    av.questVotes = new Map();

    ctx.addLog(
      `👑 第 ${quest.questNumber} 轮任务（需选 ${quest.requiredSize} 人${
        quest.failsRequired > 1 ? ' · 本轮需 2 张失败才算失败' : ''
      }）：轮到队长 ${captain.avatar} ${captain.nickname} 组队`,
      'turn'
    );

    ctx.emitRoom('avalon_phase_change', {
      phase: 'TEAM_PROPOSE',
      questNumber: quest.questNumber,
      captainId: captain.id,
      captainName: captain.nickname
    });

    this.startPhaseTimer(
      room,
      'TEAM_PROPOSE',
      room.settings.proposeTimeoutMs,
      () => {
        // Timeout: pick random valid team of requiredSize
        const pool = [...seated];
        shuffleInPlace(pool, ctx.rng);
        const picked = pool.slice(0, quest.requiredSize).map((p) => p.id);
        ctx.addLog(
          `⏰ 队长 ${captain.nickname} 组队超时，系统自动随机提名 ${quest.requiredSize} 名队员`,
          'warn'
        );
        this.submitTeamProposalInternal(room, captain, picked, ctx);
      },
      ctx
    );

    ctx.broadcast();
  },

  submitTeamProposalInternal(room, captain, teamIds, ctx) {
    const av = room.avalon;
    const seated = this.getSeatedPlayers(room);
    const quest = av.quests[av.questIndex];

    const uniqueIds = [...new Set(teamIds)];
    if (uniqueIds.length !== quest.requiredSize) {
      throw new Error(`本轮任务必须正好选择 ${quest.requiredSize} 名队员`);
    }
    const seatedMap = new Map(seated.map((p) => [p.id, p]));
    for (const id of uniqueIds) {
      if (!seatedMap.has(id)) {
        throw new Error('所选队员必须为本局在座骑士');
      }
    }

    av.proposedTeamIds = uniqueIds;
    av.teamVotes = new Map();
    av.lastVoteResult = null;
    room.phase = 'TEAM_VOTE';

    const teamNames = uniqueIds.map((id) => seatedMap.get(id).nickname);
    ctx.addLog(
      `🛡️ 队长 ${captain.avatar} ${captain.nickname} 提名出征队伍：${teamNames.join('、')}，开始全员公投`,
      'action'
    );

    ctx.emitRoom('avalon_phase_change', {
      phase: 'TEAM_VOTE',
      questNumber: quest.questNumber,
      teamNames
    });

    this.startPhaseTimer(
      room,
      'TEAM_VOTE',
      room.settings.voteTimeoutMs,
      () => {
        // Timeout: any unvoted seated player defaults to Approve (true)
        const autoNames = [];
        for (const p of seated) {
          if (!av.teamVotes.has(p.id)) {
            av.teamVotes.set(p.id, true);
            autoNames.push(p.nickname);
          }
        }
        if (autoNames.length > 0) {
          ctx.addLog(`⏰ 公投超时，${autoNames.join('、')} 默认投【赞成】`, 'warn');
        }
        this.resolveTeamVote(room, ctx);
      },
      ctx
    );

    ctx.broadcast();
  },

  resolveTeamVote(room, ctx) {
    const av = room.avalon;
    if (av.timers.phase) {
      clearTimeout(av.timers.phase);
      av.timers.phase = null;
      av.phaseTimer = null;
    }

    const seated = this.getSeatedPlayers(room);
    const approveIds = [];
    const rejectIds = [];
    const approveNames = [];
    const rejectNames = [];

    for (const p of seated) {
      const vote = av.teamVotes.get(p.id) !== false;
      if (vote) {
        approveIds.push(p.id);
        approveNames.push(p.nickname);
      } else {
        rejectIds.push(p.id);
        rejectNames.push(p.nickname);
      }
    }

    // Strictly more than half approve -> team departs
    const approved = approveIds.length > seated.length / 2;
    const seatedMap = new Map(seated.map((p) => [p.id, p]));
    const teamNames = av.proposedTeamIds.map((id) => seatedMap.get(id)?.nickname || '');

    if (approved) {
      av.consecutiveRejects = 0;
    } else {
      av.consecutiveRejects += 1;
    }

    av.lastVoteResult = {
      questNumber: av.questIndex + 1,
      approved,
      approveIds,
      rejectIds,
      approveNames,
      rejectNames,
      teamNames,
      rejectStreak: av.consecutiveRejects
    };

    ctx.emitRoom('avalon_vote_result', av.lastVoteResult);

    if (approved) {
      ctx.addLog(
        `✅ 组队公投通过（赞成 ${approveIds.length} : 反对 ${rejectIds.length}）｜赞成：${
          approveNames.join('、') || '无'
        }${rejectNames.length ? ` ｜ 反对：${rejectNames.join('、')}` : ''}`,
        'success'
      );
      this.enterQuestVote(room, ctx);
      return;
    }

    ctx.addLog(
      `❌ 组队公投被否决（赞成 ${approveIds.length} : 反对 ${rejectIds.length}，连续否决 ${av.consecutiveRejects}/5）｜赞成：${
        approveNames.join('、') || '无'
      } ｜ 反对：${rejectNames.join('、') || '无'}`,
      'danger'
    );

    if (av.consecutiveRejects >= 5) {
      av.winReason = '连续 5 次组队被否决，圆桌议会彻底陷入僵局，邪恶阵营不战而胜！';
      ctx.finishGame({
        winnerTeam: 'evil',
        reason: av.winReason
      });
      ctx.broadcast();
      return;
    }

    // Rotate captain clockwise and re-propose
    av.captainSeatIndex = (av.captainSeatIndex + 1) % seated.length;
    this.enterTeamPropose(room, ctx);
  },

  enterQuestVote(room, ctx) {
    const av = room.avalon;
    const quest = av.quests[av.questIndex];
    const seated = this.getSeatedPlayers(room);
    const seatedMap = new Map(seated.map((p) => [p.id, p]));

    room.phase = 'QUEST_VOTE';
    av.questVotes = new Map();

    const teamNames = av.proposedTeamIds.map((id) => seatedMap.get(id)?.nickname || '');
    ctx.addLog(
      `⛵ 出征队员【${teamNames.join('、')}】正在秘密执行第 ${quest.questNumber} 轮任务...`,
      'action'
    );

    ctx.emitRoom('avalon_phase_change', {
      phase: 'QUEST_VOTE',
      questNumber: quest.questNumber,
      teamIds: av.proposedTeamIds
    });

    this.startPhaseTimer(
      room,
      'QUEST_VOTE',
      room.settings.questTimeoutMs,
      () => {
        // Timeout: any unvoted quest team member defaults to Success (true)
        let autoCount = 0;
        for (const memberId of av.proposedTeamIds) {
          if (!av.questVotes.has(memberId)) {
            av.questVotes.set(memberId, true);
            autoCount += 1;
          }
        }
        if (autoCount > 0) {
          ctx.addLog(`⏰ 任务投票超时，${autoCount} 名未投票队员默认投【成功】`, 'warn');
        }
        this.resolveQuestVote(room, ctx);
      },
      ctx
    );

    ctx.broadcast();
  },

  resolveQuestVote(room, ctx) {
    const av = room.avalon;
    if (av.timers.phase) {
      clearTimeout(av.timers.phase);
      av.timers.phase = null;
      av.phaseTimer = null;
    }

    const seated = this.getSeatedPlayers(room);
    const seatedMap = new Map(seated.map((p) => [p.id, p]));
    const quest = av.quests[av.questIndex];

    let successCount = 0;
    let failCount = 0;
    for (const memberId of av.proposedTeamIds) {
      const ok = av.questVotes.get(memberId) !== false;
      if (ok) successCount += 1;
      else failCount += 1;
    }

    const failed = failCount >= quest.failsRequired;
    const teamNames = av.proposedTeamIds.map((id) => seatedMap.get(id)?.nickname || '');

    // IMPORTANT: Never store or expose who voted Fail!
    quest.status = failed ? 'fail' : 'success';
    quest.teamIds = [...av.proposedTeamIds];
    quest.teamNames = teamNames;
    quest.successCount = successCount;
    quest.failCount = failCount;

    if (failed) {
      av.evilScore += 1;
    } else {
      av.goodScore += 1;
    }

    av.lastQuestResult = {
      questNumber: quest.questNumber,
      result: quest.status,
      successCount,
      failCount,
      failsRequired: quest.failsRequired,
      teamNames,
      goodScore: av.goodScore,
      evilScore: av.evilScore
    };

    // Wipe private vote map immediately after counting
    av.questVotes = new Map();

    ctx.emitRoom('avalon_quest_result', av.lastQuestResult);

    if (failed) {
      ctx.addLog(
        `🔥 第 ${quest.questNumber} 轮任务失败！（成功 ${successCount} 票 / 失败 ${failCount} 票）当前比分 正义 ${av.goodScore} : ${av.evilScore} 邪恶`,
        'danger'
      );
    } else {
      ctx.addLog(
        `🏆 第 ${quest.questNumber} 轮任务成功！（成功 ${successCount} 票 / 失败 ${failCount} 票${
          quest.failsRequired > 1 && failCount === 1 ? ' · 本轮保护生效，1张失败未破坏任务' : ''
        }）当前比分 正义 ${av.goodScore} : ${av.evilScore} 邪恶`,
        'success'
      );
    }

    if (av.evilScore >= 3) {
      av.winReason = '邪恶阵营累计破坏 3 次任务，直接获得胜利！';
      ctx.finishGame({
        winnerTeam: 'evil',
        reason: av.winReason
      });
      ctx.broadcast();
      return;
    }

    if (av.goodScore >= 3) {
      this.enterAssassinatePhase(room, ctx);
      return;
    }

    av.questIndex += 1;
    av.captainSeatIndex = (av.captainSeatIndex + 1) % seated.length;
    this.enterTeamPropose(room, ctx);
  },

  enterAssassinatePhase(room, ctx) {
    const av = room.avalon;
    const assassin = this.getAssassin(room);
    room.phase = 'ASSASSINATE';

    ctx.addLog(
      `🗡️ 正义阵营已完成 3 次任务！进入终局【刺杀阶段】，等待刺客指认真正的梅林...`,
      'highlight'
    );

    ctx.emitRoom('avalon_phase_change', {
      phase: 'ASSASSINATE',
      assassinId: assassin?.id || null
    });

    this.startPhaseTimer(
      room,
      'ASSASSINATE',
      room.settings.assassinateTimeoutMs || 60000,
      () => {
        if (!assassin) return;
        const target = this.pickBotAssassinationTarget(room, assassin, ctx.rng);
        ctx.addLog(`⏰ 刺杀超时，刺客自动发动随机刺杀！`, 'warn');
        this.resolveAssassination(room, assassin, target.id, ctx);
      },
      ctx
    );

    ctx.broadcast();
  },

  resolveAssassination(room, assassin, targetPlayerId, ctx) {
    const av = room.avalon;
    if (av.timers.phase) {
      clearTimeout(av.timers.phase);
      av.timers.phase = null;
      av.phaseTimer = null;
    }

    const seated = this.getSeatedPlayers(room);
    const target = seated.find((p) => p.id === targetPlayerId);
    if (!target) {
      throw new Error('请选择有效的刺杀目标');
    }
    if (target.id === assassin.id) {
      throw new Error('不能刺杀自己');
    }

    const targetRoleId = av.roles.get(target.id);
    const targetRole = AVALON_ROLES[targetRoleId];
    const hitMerlin = targetRoleId === 'merlin';

    av.assassinationResult = {
      assassinId: assassin.id,
      assassinName: assassin.nickname,
      targetId: target.id,
      targetName: target.nickname,
      targetRoleId,
      targetRoleName: targetRole?.name || '未知',
      hitMerlin
    };

    ctx.emitRoom('avalon_assassinate_result', av.assassinationResult);

    if (hitMerlin) {
      av.winReason = `刺客 ${assassin.nickname} 精准刺杀了梅林（${target.nickname}），邪恶阵营逆转获胜！`;
      ctx.addLog(
        `🗡️ 刺客 ${assassin.nickname} 刺杀了 ${target.nickname}（正是🧙梅林！）——邪恶阵营反败为胜！`,
        'danger'
      );
      ctx.finishGame({
        winnerTeam: 'evil',
        reason: av.winReason
      });
    } else {
      av.winReason = `刺客 ${assassin.nickname} 刺错了目标（${target.nickname} 是${targetRole?.name || '好人'}），正义阵营守住梅林获得胜利！`;
      ctx.addLog(
        `🛡️ 刺客 ${assassin.nickname} 刺杀了 ${target.nickname}（身份为${targetRole?.name}，并非梅林！）——正义阵营获胜！`,
        'success'
      );
      ctx.finishGame({
        winnerTeam: 'good',
        reason: av.winReason
      });
    }

    ctx.broadcast();
  },

  handleAction(room, player, actionName, payload, ctx) {
    if (room.status !== 'playing') {
      throw new Error('当前不在对局中');
    }
    if (player.spectator) {
      throw new Error('观战玩家无法操作');
    }

    const av = room.avalon;

    switch (actionName) {
      case 'propose_team': {
        if (room.phase !== 'TEAM_PROPOSE') {
          throw new Error('当前不是队长组队阶段');
        }
        const captain = this.getCaptain(room);
        if (!captain || captain.id !== player.id) {
          throw new Error('只有当前队长才能提名出征队伍');
        }
        const teamIds = Array.isArray(payload.teamIds) ? payload.teamIds : [];
        this.submitTeamProposalInternal(room, captain, teamIds, ctx);
        return { ok: true };
      }

      case 'vote_team': {
        if (room.phase !== 'TEAM_VOTE') {
          throw new Error('当前不是组队公投阶段');
        }
        if (av.teamVotes.has(player.id)) {
          throw new Error('你已完成本轮投票');
        }
        const approve = Boolean(payload.approve);
        av.teamVotes.set(player.id, approve);

        const seated = this.getSeatedPlayers(room);
        if (av.teamVotes.size >= seated.length) {
          this.resolveTeamVote(room, ctx);
        } else {
          ctx.broadcast();
        }
        return { ok: true };
      }

      case 'vote_quest': {
        if (room.phase !== 'QUEST_VOTE') {
          throw new Error('当前不是任务执行阶段');
        }
        if (!av.proposedTeamIds.includes(player.id)) {
          throw new Error('只有本轮出征队员才能投任务票');
        }
        if (av.questVotes.has(player.id)) {
          throw new Error('你已提交本轮任务票');
        }
        const success = Boolean(payload.success);
        const roleId = av.roles.get(player.id);
        const role = AVALON_ROLES[roleId];
        if (role?.camp === 'good' && !success) {
          throw new Error('正义阵营骑士只能投【任务成功】');
        }
        av.questVotes.set(player.id, success);

        if (av.questVotes.size >= av.proposedTeamIds.length) {
          this.resolveQuestVote(room, ctx);
        } else {
          ctx.broadcast();
        }
        return { ok: true };
      }

      case 'assassinate': {
        if (room.phase !== 'ASSASSINATE') {
          throw new Error('当前不是终局刺杀阶段');
        }
        const assassin = this.getAssassin(room);
        if (!assassin || assassin.id !== player.id) {
          throw new Error('只有刺客才能执行刺杀');
        }
        this.resolveAssassination(room, assassin, payload.targetPlayerId, ctx);
        return { ok: true };
      }

      default:
        throw new Error(`未知的圆桌骑士操作: ${actionName}`);
    }
  },

  // ==================== AI BOT AUTONOMOUS KNIGHTS ====================
  pickBotAssassinationTarget(room, assassin, rng = Math.random) {
    const seated = this.getSeatedPlayers(room);
    const knownEvilIds = new Set(
      computeVisibilityForPlayer(seated, assassin, room.avalon.roles).map((k) => k.playerId)
    );
    const candidates = seated.filter((p) => p.id !== assassin.id && !knownEvilIds.has(p.id));
    const pool = candidates.length > 0 ? candidates : seated.filter((p) => p.id !== assassin.id);
    return pool[Math.floor(rng() * pool.length)];
  },

  scheduleBotStep(room, ctx) {
    const av = room.avalon;
    if (!av) return;
    if (av.timers.bot) {
      clearTimeout(av.timers.bot);
      av.timers.bot = null;
    }
    if (room.status !== 'playing') return;

    const seated = this.getSeatedPlayers(room);
    const delay = Math.max(20, Number(ctx.options?.botDelayMs) || 850);

    if (room.phase === 'TEAM_PROPOSE') {
      const captain = this.getCaptain(room);
      if (captain && captain.isBot) {
        av.timers.bot = setTimeout(() => {
          av.timers.bot = null;
          if (room.status !== 'playing' || room.phase !== 'TEAM_PROPOSE') return;
          const quest = av.quests[av.questIndex];
          const others = seated.filter((p) => p.id !== captain.id);
          shuffleInPlace(others, ctx.rng);
          // Captain includes self + random others
          const team = [captain.id, ...others.slice(0, quest.requiredSize - 1).map((p) => p.id)];
          this.submitTeamProposalInternal(room, captain, team, ctx);
        }, delay);
      }
      return;
    }

    if (room.phase === 'TEAM_VOTE') {
      const pendingBot = seated.find((p) => p.isBot && !av.teamVotes.has(p.id));
      if (pendingBot) {
        av.timers.bot = setTimeout(() => {
          av.timers.bot = null;
          if (room.status !== 'playing' || room.phase !== 'TEAM_VOTE') return;
          if (av.teamVotes.has(pendingBot.id)) {
            this.scheduleBotStep(room, ctx);
            return;
          }
          // Bots tend to approve on first 2 attempts or when in team; occasionally reject to simulate deduction
          const inTeam = av.proposedTeamIds.includes(pendingBot.id);
          const approve = av.consecutiveRejects >= 3 ? true : inTeam ? true : ctx.rng() < 0.72;
          this.handleAction(room, pendingBot, 'vote_team', { approve }, ctx);
        }, Math.min(delay, 320));
      }
      return;
    }

    if (room.phase === 'QUEST_VOTE') {
      const pendingBotId = av.proposedTeamIds.find((id) => {
        const p = seated.find((x) => x.id === id);
        return p && p.isBot && !av.questVotes.has(id);
      });
      if (pendingBotId) {
        const bot = seated.find((x) => x.id === pendingBotId);
        av.timers.bot = setTimeout(() => {
          av.timers.bot = null;
          if (room.status !== 'playing' || room.phase !== 'QUEST_VOTE') return;
          const roleId = av.roles.get(bot.id);
          const isEvil = AVALON_ROLES[roleId]?.camp === 'evil';
          // Good ALWAYS votes success; Evil votes fail ~75% of the time
          const success = isEvil ? ctx.rng() > 0.75 : true;
          this.handleAction(room, bot, 'vote_quest', { success }, ctx);
        }, Math.min(delay, 360));
      }
      return;
    }

    if (room.phase === 'ASSASSINATE') {
      const assassin = this.getAssassin(room);
      if (assassin && assassin.isBot) {
        av.timers.bot = setTimeout(() => {
          av.timers.bot = null;
          if (room.status !== 'playing' || room.phase !== 'ASSASSINATE') return;
          const target = this.pickBotAssassinationTarget(room, assassin, ctx.rng);
          this.resolveAssassination(room, assassin, target.id, ctx);
        }, delay + 300);
      }
    }
  },

  // ==================== AUTHORITATIVE PER-PLAYER VIEW ====================
  getViewForPlayer(room, playerId) {
    const av = room.avalon || createInitialAvalonState();
    const seated = this.getSeatedPlayers(room);
    const me = room.players.find((p) => p.id === playerId) || null;
    const isFinished = room.status === 'finished';

    const myRoleId = me && !me.spectator ? av.roles.get(me.id) : null;
    const myRole = myRoleId ? { ...AVALON_ROLES[myRoleId] } : null;
    const knownPlayers =
      me && !me.spectator && room.status !== 'lobby'
        ? computeVisibilityForPlayer(seated, me, av.roles)
        : [];

    const captain = seated.length > 0 ? seated[av.captainSeatIndex % seated.length] : null;
    const currentQuest = av.quests[av.questIndex] || null;
    const assassin = this.getAssassin(room);

    // Build clockwise speaking order starting from Captain
    const speakingOrder = [];
    if (seated.length > 0 && room.status === 'playing') {
      const startIdx = av.captainSeatIndex % seated.length;
      for (let i = 0; i < seated.length; i++) {
        const p = seated[(startIdx + i) % seated.length];
        speakingOrder.push({
          id: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          order: i + 1
        });
      }
    }

    // Only reveal full roles map when status === 'finished'
    let revealedRoles = null;
    if (isFinished) {
      revealedRoles = {};
      for (const p of seated) {
        const rId = av.roles.get(p.id);
        if (rId && AVALON_ROLES[rId]) {
          revealedRoles[p.id] = { ...AVALON_ROLES[rId] };
        }
      }
    }

    const roleDistributionSummary =
      seated.length >= 5 && seated.length <= 10
        ? getRoleDistribution(seated.length).map((id) => ({
            id,
            name: AVALON_ROLES[id].name,
            camp: AVALON_ROLES[id].camp,
            icon: AVALON_ROLES[id].icon
          }))
        : [];

    return {
      serverNow: Date.now(),
      avalon: {
        questIndex: av.questIndex,
        questNumber: av.questIndex + 1,
        quests: av.quests.map((q) => ({ ...q })),
        currentQuest: currentQuest ? { ...currentQuest } : null,
        goodScore: av.goodScore,
        evilScore: av.evilScore,
        captainId: captain?.id || null,
        captainName: captain?.nickname || '',
        consecutiveRejects: av.consecutiveRejects,
        proposedTeamIds: [...av.proposedTeamIds],
        // During TEAM_VOTE: only expose WHO has voted (not their approve/reject value)
        votedTeamPlayerIds: Array.from(av.teamVotes.keys()),
        myTeamVote: me && av.teamVotes.has(me.id) ? av.teamVotes.get(me.id) : null,
        lastVoteResult: av.lastVoteResult ? { ...av.lastVoteResult } : null,
        // During QUEST_VOTE: only expose WHO has voted (not success/fail)
        votedQuestPlayerIds: Array.from(av.questVotes.keys()),
        myQuestVote: me && av.questVotes.has(me.id) ? av.questVotes.get(me.id) : null,
        lastQuestResult: av.lastQuestResult ? { ...av.lastQuestResult } : null,
        // Assassination
        isAssassin: Boolean(me && assassin && me.id === assassin.id),
        assassinHintId: isFinished || room.phase === 'ASSASSINATE' ? (me && assassin && me.id === assassin.id ? assassin.id : null) : null,
        assassinationResult: av.assassinationResult ? { ...av.assassinationResult } : null,
        winReason: av.winReason || '',
        phaseTimer: av.phaseTimer ? { ...av.phaseTimer } : null,
        speakingOrder,
        roleDistributionSummary,
        // STRICTLY PRIVATE TO THIS PLAYER
        myRole,
        knownPlayers,
        // NULL until GAME_OVER
        revealedRoles
      }
    };
  }
};
