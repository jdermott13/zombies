// Writes the app icon at every size the game needs. The drawing itself is in art/icon.ts.
import { writeFileSync } from 'node:fs';
import { face, sized } from '../art/icon.ts';

const icon = face();
for (const size of [180, 192, 512]) writeFileSync(`public/icon-${size}.png`, sized(icon, size));
