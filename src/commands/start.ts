import { bootstrapApp } from '../app/bootstrap.js';

await bootstrapApp({
  dryRun: false,
  once: process.argv.includes('--once'),
});
