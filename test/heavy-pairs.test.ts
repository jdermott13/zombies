// Every check in pairs, with the nail gun and the felling axe in hand.
import { Arsenal } from '../src/game/arsenal';
Arsenal.first = { gun: 'nailGun', blade: 'fellingAxe' };
const { pairs } = await import('./pairs');
pairs('rifle');
pairs('hatchet');
