import { createHash, randomUUID } from 'node:crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function createProjectId(projectRoot: string): string {
  return `prj_${sha256(projectRoot).slice(0, 12)}`;
}

export function createEntityId(prefix: string): string {
  return `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
}
