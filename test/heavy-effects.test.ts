// Every check in effects, with the nail gun and the felling axe in hand.
import { Arsenal } from '../src/game/arsenal';
Arsenal.first = { gun: 'nailGun', blade: 'fellingAxe' };
await import('./effects.test');
