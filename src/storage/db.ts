import { SqlJsEngine, type SqlJsEngineOptions } from "./sqljsEngine.js";

let engine: SqlJsEngine | null = null;

export async function initStorage(opts?: SqlJsEngineOptions): Promise<SqlJsEngine> {
  if (engine) return engine;
  engine = new SqlJsEngine(opts);
  await engine.init();
  return engine;
}

export function getStorage(): SqlJsEngine {
  if (!engine) {
    throw new Error("Storage engine not initialized");
  }
  return engine;
}
