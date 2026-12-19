import { GameRegistry } from './platform/registry.js';
import { PlatformManager } from './platform/platformManager.js';
import { bombCatModule } from './games/bombCat/module.js';
import { avalonModule } from './games/avalon/module.js';
import { freakGamesModule } from './games/freakGames/module.js';
import { banquetBellModule } from './games/banquetBell/module.js';

export function createDefaultRegistry() {
  const registry = new GameRegistry();
  registry.register(bombCatModule);
  registry.register(avalonModule);
  registry.register(freakGamesModule);
  registry.register(banquetBellModule);
  return registry;
}

export class GameManager extends PlatformManager {
  constructor(options = {}) {
    const registry = options.registry || createDefaultRegistry();
    super(registry, options);
  }
}
