import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";

import type { StorageEngine, TxFn } from "./engine.js";
import { defaultMigrations, type Migration } from "./migrations.js";
import { atomicWriteFile } from "../util/fs.js";

export type SqlJsEngineOptions = {
  dbPath?: string;
  flushDebounceMs?: number;
  locateFile?: (file: string) => string;
  onLog?: (msg: string) => void;
  migrations?: Migration[];
};

export class SqlJsEngine implements StorageEngine {
  private SQL!: SqlJsStatic;
  private db!: Database;
  private dbPath: string;
  private dirty = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private flushDebounceMs: number;
  private onLog: (msg: string) => void;
  private locateFile?: (file: string) => string;
  private migrations: Migration[];

  constructor(opts: SqlJsEngineOptions = {}) {
    const defaultDir = path.join(os.homedir(), ".decision-trace");
    const defaultPath = path.join(defaultDir, "trace.db");
    const require = createRequire(import.meta.url);
    const wasmPath = require.resolve("sql.js/dist/sql-wasm.wasm");
    const defaultLocateFile = (file: string) =>
      file.endsWith(".wasm") ? wasmPath : file;

    this.dbPath = opts.dbPath || process.env.TRACE_DB_PATH || defaultPath;
    this.flushDebounceMs = opts.flushDebounceMs ?? 1000;
    this.onLog = opts.onLog ?? (() => undefined);
    this.locateFile = opts.locateFile ?? defaultLocateFile;
    this.migrations = opts.migrations ?? defaultMigrations;
  }

  async init(): Promise<void> {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });

    this.SQL = await initSqlJs({ locateFile: this.locateFile });

    let dbBytes: Uint8Array | undefined;
    if (fs.existsSync(this.dbPath)) {
      const buf = fs.readFileSync(this.dbPath);
      dbBytes = new Uint8Array(buf);
      this.onLog(`Loaded DB from ${this.dbPath} (${buf.length} bytes)`);
    } else {
      this.onLog(`Creating new DB at ${this.dbPath}`);
    }

    this.db = new this.SQL.Database(dbBytes);

    try {
      this.exec("PRAGMA foreign_keys = ON;");
      this.exec("PRAGMA journal_mode = WAL;");
      this.exec("PRAGMA synchronous = NORMAL;");
      this.exec("PRAGMA temp_store = MEMORY;");
    } catch {
      // Ignore pragma failures.
    }

    this.applyMigrations();
    this.installShutdownHooks();

    await this.flushNow();
  }

  transaction<T>(fn: TxFn<T>): T {
    this.exec("BEGIN;");
    try {
      const out = fn();
      this.exec("COMMIT;");
      this.markDirty();
      return out;
    } catch (err) {
      this.exec("ROLLBACK;");
      throw err;
    }
  }

  exec(sql: string, params?: unknown[]): void {
    if (!params || params.length === 0) {
      this.db.exec(sql);
      return;
    }
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params as any[]);
      while (stmt.step()) {
        // consume
      }
    } finally {
      stmt.free();
    }
  }

  queryAll<T = unknown>(sql: string, params?: unknown[]): T[] {
    const stmt = this.db.prepare(sql);
    try {
      if (params) stmt.bind(params as any[]);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  queryOne<T = unknown>(sql: string, params?: unknown[]): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length ? rows[0] : null;
  }

  async flushIfDirty(): Promise<void> {
    if (!this.dirty) return;
    await this.flushNow();
  }

  async flushNow(): Promise<void> {
    const bytes = this.db.export();
    const buf = Buffer.from(bytes);

    atomicWriteFile(this.dbPath, buf);

    this.dirty = false;
    this.onLog(`Flushed DB to ${this.dbPath} (${buf.length} bytes)`);
  }

  private markDirty(): void {
    this.dirty = true;
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushIfDirty();
    }, this.flushDebounceMs);
  }

  private applyMigrations(): void {
    this.exec(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER NOT NULL
      );
    `);

    const row = this.queryOne<{ version: number }>(
      "SELECT version FROM schema_version LIMIT 1;"
    );
    const current = row?.version ?? 0;

    let version = current;
    for (const migration of this.migrations) {
      if (migration.version <= version) continue;
      this.onLog(`Applying migration v${migration.version}`);
      try {
        this.exec(migration.sql);
      } catch (err) {
        if (migration.optional) {
          this.onLog(
            `Migration v${migration.version} failed (continuing): ${(err as Error).message}`
          );
          continue;
        }
        throw err;
      }
      version = migration.version;
      if (current === 0) {
        this.exec("DELETE FROM schema_version;");
        this.exec("INSERT INTO schema_version(version) VALUES (?);", [version]);
      } else {
        this.exec("UPDATE schema_version SET version=?;", [version]);
      }
    }
  }

  private installShutdownHooks(): void {
    const flushAndExit = async (signal: string) => {
      this.onLog(`Received ${signal}; flushing DB...`);
      try {
        await this.flushIfDirty();
      } finally {
        process.exit(0);
      }
    };

    process.once("SIGINT", () => void flushAndExit("SIGINT"));
    process.once("SIGTERM", () => void flushAndExit("SIGTERM"));

    process.once("beforeExit", () => {
      try {
        void this.flushIfDirty();
      } catch {
        // Ignore shutdown flush errors.
      }
    });
  }
}
