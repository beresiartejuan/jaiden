// Crash recovery: while the sheet has unsaved changes, a snapshot of it is written periodically
// (and on blur / when the window is hidden); a clean save, a discard or a normal close deletes it.
// The next launch offers the snapshots of sessions that did not close normally (RecoveryDialog).

/** How often a changed sheet is snapshotted. */
export const SNAPSHOT_INTERVAL_MS = 5000;

export interface SnapshotIO {
  /** Writes this session's snapshot of the current sheet. */
  write(): Promise<void>;
  /** Deletes this session's snapshot. */
  remove(): Promise<void>;
}

/** Writes and deletes this session's snapshot, one operation at a time and in order. */
export class RecoverySnapshots {
  /** A snapshot file for this session may exist. */
  #written = false;
  /** `rev` of the last snapshot written (-1: none). */
  #rev = -1;
  /** Closing / restarting: no more snapshots. */
  #paused = false;
  #chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly io: SnapshotIO,
    private readonly state: () => { dirty: boolean; rev: number },
  ) {}

  #enqueue(fn: () => Promise<void>): Promise<void> {
    return (this.#chain = this.#chain.then(fn).catch(() => {}));
  }

  /** Writes a snapshot if the sheet has unsaved changes not snapshotted yet. */
  save(): Promise<void> {
    return this.#enqueue(async () => {
      const { dirty, rev } = this.state();
      if (this.#paused || !dirty || rev === this.#rev) return;
      await this.io.write();
      this.#rev = rev;
      this.#written = true;
    });
  }

  /** Deletes this session's snapshot (clean save, discard, normal close). Safe to call repeatedly. */
  drop(): Promise<void> {
    return this.#enqueue(async () => {
      this.#rev = -1;
      if (!this.#written) return;
      await this.io.remove();
      this.#written = false;
    });
  }

  pause(): void {
    this.#paused = true;
  }

  resume(): void {
    this.#paused = false;
  }
}
