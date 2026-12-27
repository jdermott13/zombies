// Every check in upgrades, with the nail gun and the felling axe in hand.
import { Arsenal } from '../src/game/arsenal';
Arsenal.first = { gun: 'nailGun', blade: 'fellingAxe' };
await import('./upgrades.test');
