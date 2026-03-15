import { bootstrapApp } from '../app/bootstrap.js';

const dryRun = !process.argv.includes('--sync') || process.argv.includes('--dry-run');
const once = process.argv.includes('--once');

await bootstrapApp({
  dryRun,
  once,
});
