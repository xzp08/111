/**
 * Central Game Registry for the Mini-Game Platform.
 * To add a new game, implement the GameModule interface and register it here.
 */
export class GameRegistry {
  constructor() {
    this.games = new Map();
  }

  register(gameModule) {
    if (!gameModule || !gameModule.id) {
      throw new Error('GameModule must have a unique id');
    }
    this.games.set(gameModule.id, gameModule);
    return this;
  }

  get(gameId) {
    return this.games.get(gameId) || null;
  }

  has(gameId) {
    return this.games.has(gameId);
  }

  listPublicGames() {
    return [...this.games.values()].map((g) => ({
      id: g.id,
      name: g.name,
      subtitle: g.subtitle,
      badge: g.badge || '',
      icon: g.icon,
      themeClass: g.themeClass || '',
      minPlayers: g.minPlayers,
      maxPlayers: g.maxPlayers,
      comingSoon: Boolean(g.comingSoon),
      supportsBots: Boolean(g.supportsBots),
      supportsDebug: Boolean(g.supportsDebug),
      settingsSchema: g.settingsSchema || [],
      rulesHtml: g.rulesHtml || ''
    }));
  }
}
