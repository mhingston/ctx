import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type Migration = {
  version: number;
  sql: string;
  optional?: boolean;
};

function readMigrationFile(fileName: string): string {
  const baseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../migrations");
  return fs.readFileSync(path.join(baseDir, fileName), "utf8");
}

export const defaultMigrations: Migration[] = [
  { version: 1, sql: readMigrationFile("001_init.sql") },
  { version: 2, sql: readMigrationFile("002_fts.sql"), optional: true },
];
