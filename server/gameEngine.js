import { GameRegistry } from './platform/registry.js';
import { PlatformManager } from './platform/platformManager.js';
import { bombCatModule } from './games/bombCat/module.js';
import { avalonModule } from './games/avalon/module.js';
import { freakGamesModule } from './games/freakGames/module.js';
import { banquetBellModule } from './games/banquetBell/module.js';
import { createSixthBarrelModule } from './games/sixthBarrel/module.js';
import { midnightModule } from './games/midnightTestimony/module.js';
import { createTavernModule } from './games/allInTavern/module.js';
import { kingdomsModule } from './games/threeKingdoms/module.js';

export function createDefaultRegistry(options = {}) {
  const registry = new GameRegistry();
  registry.register(bombCatModule);
  registry.register(avalonModule);
  registry.register(freakGamesModule);
  registry.register(banquetBellModule);
  registry.register(createSixthBarrelModule(options));
  registry.register(midnightModule);
  registry.register(createTavernModule(options));
  registry.register(kingdomsModule);
  return registry;
}

export class GameManager extends PlatformManager {
  constructor(options = {}) {
    const registry = options.registry || createDefaultRegistry(options);
    super(registry, options);
  }
}
