import { spawnSync } from 'node:child_process';

// Workers Builds expects a deployable Worker after the build step.
const target = process.env.WORKERS_CI === '1' ? 'build:cloudflare' : 'build:next';
const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', target], {
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
