// Covers dated rolling log pruning with a configurable maximum age.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prepareFileLogTarget } from "./logger-file-io.js";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("prepareFileLogTarget retention", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "openclaw-log-retention-"));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function writeLog(name: string, ageDays: number): string {
    const file = path.join(dir, name);
    fs.writeFileSync(file, "x\n");
    const mtime = new Date(Date.now() - ageDays * DAY_MS);
    fs.utimesSync(file, mtime, mtime);
    return file;
  }

  it("prunes files older than 24 hours when no maximum age is given", () => {
    const fresh = writeLog("openclaw-2026-12-15.log", 0.5);
    const old = writeLog("openclaw-2026-12-12.log", 2);

    prepareFileLogTarget(path.join(dir, "openclaw-2026-12-15.log"), true);

    expect(fs.existsSync(fresh)).toBe(true);
    expect(fs.existsSync(old)).toBe(false);
  });

  it("keeps files younger than the configured maximum age", () => {
    const threeDaysOld = writeLog("openclaw-2026-12-12.log", 2.5);
    const tenDaysOld = writeLog("openclaw-2026-12-05.log", 10);

    prepareFileLogTarget(path.join(dir, "openclaw-2026-12-15.log"), true, 3 * DAY_MS);

    expect(fs.existsSync(threeDaysOld)).toBe(true);
    expect(fs.existsSync(tenDaysOld)).toBe(false);
  });

  it("does not touch files that do not match the dated rolling pattern", () => {
    const other = writeLog("custom.log", 30);

    prepareFileLogTarget(path.join(dir, "openclaw-2026-12-15.log"), true, DAY_MS);

    expect(fs.existsSync(other)).toBe(true);
  });

  it("does not prune for a non-rolling target", () => {
    const old = writeLog("openclaw-2026-12-01.log", 14);

    prepareFileLogTarget(path.join(dir, "openclaw.log"), false, DAY_MS);

    expect(fs.existsSync(old)).toBe(true);
  });
});
