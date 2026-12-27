import type { Plan } from '../../map/plan';

/** The log truck: one trailer and one cab in line, front toward +x. A man is about 33 wide and 90 tall lying down. */
export const TRUCK = { trailer: { hw: 150, hh: 50 }, cab: { hw: 66, hh: 52 } };
const truck = (p: Plan, x: number, y: number, a = 0) => {
  // Room to walk past it on either side.
  p.margin = 100;
  const c = Math.cos(a), s = Math.sin(a), { trailer, cab } = TRUCK;
  p.box('trailer', x - 72 * c, y - 72 * s, trailer.hw, trailer.hh, a).box('cab', x + 152 * c, y + 152 * s, cab.hw, cab.hh, a);
};
/** The camp's gate, chained shut across the road. Its fence runs off into the trees on both sides, so there is no way round. */
const GATE = { x: 420, half: 88 };
const roadblock = (p: Plan) => {
  const wild = { wild: true, low: true }, { x, half } = GATE, r = 11;
  // Ground is cleared right up to the gate, and a step past it.
  p.open(285, 0, 165);
  for (const s of [-1, 1]) {
    p.box('gatepost', x, s * (half + r), r, r, 0, { wild: true });
    p.box('gateleaf', x, s * (half / 2 + 0.5), half / 2 - 1, 5, -s * Math.PI / 2, wild);
    // It leans and wanders a little, the way a fence through woods does.
    let px = x, py = s * (half + r * 2);
    for (let i = 0; i < 4; i++) { const nx = x + p.rng.range(-16, 16), ny = py + s * 76; p.wall(px, py, nx, ny, 'fence', 6, wild); px = nx; py = ny; }
  }
};
const crates = (p: Plan, x: number, y: number) => p.box('crate', x, y, 22, 22, 0.2).box('crate', x + 43, y + 6, 18, 18, -0.15);

/** The stretch between the truck and the way out stays empty but for the gate, so it can be driven. */
export const loading: ((p: Plan) => void)[] = [
  // The truck stands beside a loading ramp.
  (p) => { truck(p, -30, -20); p.box('ramp', -110, -114, 105, 34).lamp(-120, -80, 210); crates(p, -350, -90); crates(p, -40, 135); roadblock(p); p.spot(90, -190, 0).spot(-300, 130, 0); },
  // It slid half off the road.
  (p) => { truck(p, -20, 40, -0.2); p.box('logs', -230, -150, 88, 36, 0.05).log('logs', -330, 80, 60, 14, 0.9, { low: true }).lamp(-90, -60, 210); roadblock(p); p.spot(20, -150, 0).spot(-150, 200, 0); },
  // Parked outside a weigh hut.
  (p) => { truck(p, -40, 38, -0.08); p.room(0, -168, 230, 160, [['s', -20, 80], ['w', 0, 76]]).lamp(0, -158, 170).lamp(-190, -20, 190).round('barrel', -250, -120, 16).box('table', -72, -222, 30, 17, 0, { low: true }).box('chest', -92, -122, 18, 12, Math.PI / 2, { low: true }); crates(p, 210, -150); roadblock(p); p.spot(56, -225, 0).spot(-290, 170, 0); },
];
