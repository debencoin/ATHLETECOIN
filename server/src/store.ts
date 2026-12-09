// Tiny durable JSON store. Fine for a pilot (thousands of users). Swap for
// Postgres later by re-implementing this interface; routes don't touch the file.
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Challenge, LedgerEntry, Post, User } from '@athx/core';

export interface StoredUser extends User {
  passHash: string;
}

export interface DB {
  users: StoredUser[];
  ledger: LedgerEntry[];
  posts: (Post & { likedBy: string[] })[];
  challenges: Challenge[];
  devices: Record<string, { secret: string; label?: string; createdAt: string }>;
  /** Clinic stations: id -> sha256(key) */
  stations: Record<string, { keyHash: string; label?: string; createdAt: string }>;
  seenSessions: Record<string, string>; // session id -> ledger id (replay protection)
}

const empty = (): DB => ({ users: [], ledger: [], posts: [], challenges: [], devices: {}, stations: {}, seenSessions: {} });

export class Store {
  db: DB;
  private file: string | null;
  private timer: NodeJS.Timeout | null = null;

  constructor(dataDir: string | null) {
    this.file = dataDir ? join(dataDir, 'athx-db.json') : null;
    if (this.file && dataDir) {
      mkdirSync(dataDir, { recursive: true });
      this.db = existsSync(this.file) ? { ...empty(), ...JSON.parse(readFileSync(this.file, 'utf8')) } : empty();
    } else {
      this.db = empty();
    }
  }

  /** Persist soon (debounced) — call after every mutation. */
  save() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 200);
  }

  flush() {
    if (!this.file) return;
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.db));
    renameSync(tmp, this.file);
  }
}
