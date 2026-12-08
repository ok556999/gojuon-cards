import { cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

await cp(path.join(dist, 'index.html'), path.join(root, 'index.html'));
await rm(path.join(root, 'assets'), { recursive: true, force: true });
await cp(path.join(dist, 'assets'), path.join(root, 'assets'), { recursive: true });
await rm(path.join(root, 'audio'), { recursive: true, force: true });
await cp(path.join(dist, 'audio'), path.join(root, 'audio'), { recursive: true });
