// Every check in fusions.survive, with the nail gun and the felling axe in hand.
import { Arsenal } from '../src/game/arsenal';
Arsenal.first = { gun: 'nailGun', blade: 'fellingAxe' };
await import('./fusions.survive.test');
