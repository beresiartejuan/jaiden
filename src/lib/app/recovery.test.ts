import { describe, expect, it } from "vitest";
import { RecoverySnapshots } from "./recovery";

function setup() {
  const state = { dirty: false, rev: 0 };
  const log: string[] = [];
  let fail = false;
  const snaps = new RecoverySnapshots(
    {
      write: async () => {
        if (fail) throw new Error("disco lleno");
        log.push(`write ${state.rev}`);
      },
      remove: async () => {
        log.push("remove");
      },
    },
    () => state,
  );
  return { state, log, snaps, failWrites: (v: boolean) => (fail = v) };
}

describe("RecoverySnapshots", () => {
  it("writes only when there are unsaved changes not snapshotted yet", async () => {
    const { state, log, snaps } = setup();
    await snaps.save();
    expect(log).toEqual([]);
    state.dirty = true;
    state.rev = 1;
    await snaps.save();
    await snaps.save();
    state.rev = 2;
    await snaps.save();
    expect(log).toEqual(["write 1", "write 2"]);
  });

  it("drop deletes the snapshot only if one was written, and allows writing again", async () => {
    const { state, log, snaps } = setup();
    await snaps.drop();
    expect(log).toEqual([]);
    state.dirty = true;
    state.rev = 3;
    await snaps.save();
    await snaps.drop();
    await snaps.drop();
    await snaps.save(); // same rev, but the snapshot was deleted
    expect(log).toEqual(["write 3", "remove", "write 3"]);
  });

  it("operations run in order, one at a time", async () => {
    const { state, log, snaps } = setup();
    state.dirty = true;
    state.rev = 1;
    snaps.save();
    snaps.drop();
    await snaps.save();
    expect(log).toEqual(["write 1", "remove", "write 1"]);
  });

  it("paused: no more snapshots until resumed", async () => {
    const { state, log, snaps } = setup();
    state.dirty = true;
    state.rev = 1;
    snaps.pause();
    await snaps.save();
    expect(log).toEqual([]);
    snaps.resume();
    await snaps.save();
    expect(log).toEqual(["write 1"]);
  });

  it("a failed write is retried next time and does not break the chain", async () => {
    const { state, log, snaps, failWrites } = setup();
    state.dirty = true;
    state.rev = 1;
    failWrites(true);
    await snaps.save();
    await snaps.drop(); // nothing was written
    failWrites(false);
    await snaps.save();
    expect(log).toEqual(["write 1"]);
  });
});
