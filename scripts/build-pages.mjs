import { spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';

const result = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', 'build', '--webpack'], {
  stdio: 'inherit',
  env: { ...process.env, NEXT_PUBLIC_BASE_PATH: '/deck-builder' },
});
if (result.status !== 0) process.exit(result.status ?? 1);
accessSync('out/index.html');
