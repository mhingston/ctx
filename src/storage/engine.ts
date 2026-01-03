export type TxFn<T> = () => T;

export interface StorageEngine {
  init(): Promise<void>;

  transaction<T>(fn: TxFn<T>): T;

  exec(sql: string, params?: unknown[]): void;
  queryAll<T = unknown>(sql: string, params?: unknown[]): T[];
  queryOne<T = unknown>(sql: string, params?: unknown[]): T | null;

  flushIfDirty(): Promise<void>;
  flushNow(): Promise<void>;
}
