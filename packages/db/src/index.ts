import Database from "better-sqlite3";
import { SCHEMA_SQL } from "./schema.js";

export type SqliteDb = Database.Database;
export * from "./queries.js";

export type CreateDbOptions = {
  path: string;
};

export function createDb(opts: CreateDbOptions): SqliteDb {
  const db = new Database(opts.path);
  db.exec(SCHEMA_SQL);
  return db;
}

export function nowIso(): string {
  return new Date().toISOString();
}
