import fs from "node:fs";
import path from "node:path";

export function mkdirp(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function atomicWriteFile(targetPath: string, data: Buffer): void {
  const dir = path.dirname(targetPath);
  mkdirp(dir);

  const tmpPath = `${targetPath}.tmp`;
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, targetPath);
}
