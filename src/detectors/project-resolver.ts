import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';

import { createProjectId } from '../utils/hash.js';

const PROJECT_MARKERS = new Set([
  '.git',
  'package.json',
  'pnpm-workspace.yaml',
  'yarn.lock',
  'package-lock.json',
  'pyproject.toml',
  'Cargo.toml',
  'go.mod',
  'build.gradle',
  'settings.gradle',
  'pom.xml',
]);

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.next',
  'coverage',
  '.turbo',
  '.gradle',
]);

const MAX_SCANNED_FILES = 5000;

export interface ResolvedProject {
  projectId: string;
  projectRoot: string;
  nameHint: string;
}

export interface ProjectSummary {
  fileCount: number;
  languages: string[];
}

export interface ProjectActivity {
  filesChangedCount: number;
  fileTypes: string[];
}

export interface ProjectInspector {
  resolveFromCwd(cwd: string): Promise<ResolvedProject | null>;
  summarizeProject(projectRoot: string): Promise<ProjectSummary>;
  collectActivity(projectRoot: string, sinceMs: number): Promise<ProjectActivity>;
}

export class FileSystemProjectResolver implements ProjectInspector {
  public async resolveFromCwd(cwd: string): Promise<ResolvedProject | null> {
    let currentPath = resolve(cwd);

    while (true) {
      if (await this.hasProjectMarker(currentPath)) {
        return {
          projectId: createProjectId(currentPath),
          projectRoot: currentPath,
          nameHint: basename(currentPath),
        };
      }

      const parentPath = dirname(currentPath);
      if (parentPath === currentPath) {
        break;
      }

      currentPath = parentPath;
    }

    return {
      projectId: createProjectId(resolve(cwd)),
      projectRoot: resolve(cwd),
      nameHint: basename(resolve(cwd)),
    };
  }

  public async summarizeProject(projectRoot: string): Promise<ProjectSummary> {
    let fileCount = 0;
    const languageCounts = new Map<string, number>();

    await this.walkProject(projectRoot, async (filePath) => {
      fileCount += 1;
      const extension = normalizeFileType(filePath);
      languageCounts.set(extension, (languageCounts.get(extension) ?? 0) + 1);
    });

    return {
      fileCount,
      languages: [...languageCounts.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, 5)
        .map(([language]) => language),
    };
  }

  public async collectActivity(projectRoot: string, sinceMs: number): Promise<ProjectActivity> {
    let filesChangedCount = 0;
    const fileTypes = new Set<string>();

    await this.walkProject(projectRoot, async (filePath) => {
      const fileStats = await stat(filePath);
      if (fileStats.mtimeMs > sinceMs) {
        filesChangedCount += 1;
        fileTypes.add(normalizeFileType(filePath));
      }
    });

    return {
      filesChangedCount,
      fileTypes: [...fileTypes].sort(),
    };
  }

  private async hasProjectMarker(path: string): Promise<boolean> {
    const entries = await readdir(path).catch(() => []);
    return entries.some((entry) => PROJECT_MARKERS.has(entry));
  }

  private async walkProject(
    root: string,
    onFile: (filePath: string) => Promise<void>,
  ): Promise<void> {
    let scannedFiles = 0;
    const visit = async (currentPath: string): Promise<void> => {
      if (scannedFiles >= MAX_SCANNED_FILES) {
        return;
      }

      const entries = await readdir(currentPath, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (scannedFiles >= MAX_SCANNED_FILES) {
          break;
        }

        const nextPath = join(currentPath, entry.name);
        if (entry.isDirectory()) {
          if (!IGNORED_DIRECTORIES.has(entry.name)) {
            await visit(nextPath);
          }
          continue;
        }

        if (!entry.isFile()) {
          continue;
        }

        scannedFiles += 1;
        await onFile(nextPath);
      }
    };

    await visit(root);
  }
}

function normalizeFileType(filePath: string): string {
  const extension = extname(filePath).replace('.', '').toLowerCase();
  return extension || 'unknown';
}
