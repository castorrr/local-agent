import { execFile as nodeExecFile } from 'node:child_process';
import { readlink } from 'node:fs/promises';
import { promisify } from 'node:util';

const execFile = promisify(nodeExecFile);

export interface ObservedProcess {
  pid: number;
  command: string;
  args: string;
}

export interface ProcessObserver {
  listProcesses(): Promise<ObservedProcess[]>;
  getProcessCwd(pid: number): Promise<string | null>;
}

export class PsProcessObserver implements ProcessObserver {
  public async listProcesses(): Promise<ObservedProcess[]> {
    const { stdout } = await execFile('ps', ['-eo', 'pid=,comm=,args='], {
      maxBuffer: 1024 * 1024 * 4,
    });

    return stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const match = line.match(/^(\d+)\s+(\S+)\s+(.*)$/);
        if (!match) {
          return null;
        }

        return {
          pid: Number(match[1]),
          command: match[2],
          args: match[3],
        };
      })
      .filter((process): process is ObservedProcess => process !== null);
  }

  public async getProcessCwd(pid: number): Promise<string | null> {
    try {
      return await readlink(`/proc/${pid}/cwd`);
    } catch {
      return null;
    }
  }
}
