export const AVALON_ROLES = {
  merlin: {
    id: 'merlin',
    name: '梅林',
    camp: 'good',
    icon: '🧙',
    shortDesc: '洞悉除莫德雷德外的所有坏人，但必须隐藏身份以防终局被刺杀。'
  },
  percival: {
    id: 'percival',
    name: '派西维尔',
    camp: 'good',
    icon: '🛡️',
    shortDesc: '能看到梅林与莫甘娜两人，但无法分辨谁才是真正的梅林。'
  },
  loyal: {
    id: 'loyal',
    name: '亚瑟的忠臣',
    camp: 'good',
    icon: '⚔️',
    shortDesc: '正义阵营骑士，没有特殊视野，通过发言与投票识破伪装。'
  },
  morgana: {
    id: 'morgana',
    name: '莫甘娜',
    camp: 'evil',
    icon: '🔮',
    shortDesc: '邪恶阵营女巫，会在派西维尔视野中伪装成梅林干扰判断。'
  },
  assassin: {
    id: 'assassin',
    name: '刺客',
    camp: 'evil',
    icon: '🗡️',
    shortDesc: '邪恶阵营杀手，若好人完成 3 次任务，由你指认并刺杀梅林逆转胜局。'
  },
  oberon: {
    id: 'oberon',
    name: '奥伯伦',
    camp: 'evil',
    icon: '🦇',
    shortDesc: '孤狼坏人：看不到其他坏人，其他坏人也看不到你，但梅林能看见你。'
  },
  minion: {
    id: 'minion',
    name: '莫德雷德的爪牙',
    camp: 'evil',
    icon: '🔥',
    shortDesc: '邪恶阵营爪牙，与非奥伯伦的邪恶同伴互相可见，联手破坏任务。'
  },
  mordred: {
    id: 'mordred',
    name: '莫德雷德',
    camp: 'evil',
    icon: '👑',
    shortDesc: '邪恶阵营首领，梅林无法看到你的邪恶身份，是最危险的潜伏者。'
  }
};

// Exact role lineups per player count (5–10 players)
export const ROLE_CONFIG_BY_COUNT = {
  5: ['merlin', 'percival', 'loyal', 'morgana', 'assassin'],
  6: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin'],
  7: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin', 'oberon'],
  8: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'],
  9: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'mordred'],
  10: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'mordred', 'oberon']
};

// Exact quest team size table (5 quests)
export const QUEST_TEAM_SIZES = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5]
};

export function getQuestTeamSizes(playerCount) {
  return QUEST_TEAM_SIZES[playerCount] || QUEST_TEAM_SIZES[5];
}

export function getFailsRequired(playerCount, questIndex) {
  // 7+ players on Quest 4 (0-based index 3) require 2 Fails to fail
  return playerCount >= 7 && questIndex === 3 ? 2 : 1;
}

export function getRoleDistribution(playerCount) {
  const roles = ROLE_CONFIG_BY_COUNT[playerCount];
  if (!roles) {
    throw new Error(`圆桌骑士支持 5–10 人游玩（当前 ${playerCount} 人）`);
  }
  return [...roles];
}

/**
 * Strictly computes the private visibility list for a single viewer.
 * Never reveals exact sub-roles to Percival or Merlin, and enforces Mordred & Oberon isolation.
 */
export function computeVisibilityForPlayer(seatedPlayers, viewer, roleMap) {
  if (!viewer || viewer.spectator) return [];
  const viewerRoleId = roleMap.get(viewer.id);
  if (!viewerRoleId) return [];

  const known = [];
  const ordered = [...seatedPlayers].sort((a, b) => (a.seatIndex ?? 0) - (b.seatIndex ?? 0));

  for (const target of ordered) {
    if (target.id === viewer.id) continue;
    const targetRoleId = roleMap.get(target.id);
    const targetRole = AVALON_ROLES[targetRoleId];
    if (!targetRole) continue;

    if (viewerRoleId === 'merlin') {
      // Merlin sees all Evil EXCEPT Mordred
      if (targetRole.camp === 'evil' && targetRoleId !== 'mordred') {
        known.push({
          playerId: target.id,
          nickname: target.nickname,
          avatar: target.avatar,
          tag: '邪恶阵营',
          tone: 'evil'
        });
      }
    } else if (viewerRoleId === 'percival') {
      // Percival sees Merlin and Morgana, but CANNOT distinguish them
      if (targetRoleId === 'merlin' || targetRoleId === 'morgana') {
        known.push({
          playerId: target.id,
          nickname: target.nickname,
          avatar: target.avatar,
          tag: '梅林 / 莫甘娜',
          tone: 'mystery'
        });
      }
    } else if (viewerRoleId === 'oberon') {
      // Oberon sees NOBODY
      continue;
    } else if (AVALON_ROLES[viewerRoleId]?.camp === 'evil') {
      // Other Evil players see each other EXCEPT Oberon
      if (targetRole.camp === 'evil' && targetRoleId !== 'oberon') {
        known.push({
          playerId: target.id,
          nickname: target.nickname,
          avatar: target.avatar,
          tag: '邪恶同伴',
          tone: 'evil'
        });
      }
    }
    // Loyal servant sees NOBODY
  }

  return known;
}
