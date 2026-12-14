import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, writeFileSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { GlbError } from "../../packages/asset-pipeline/container.ts";

const now = () => new Date().toISOString();
export type Step = { id: string; run: () => unknown; always?: boolean };
type Row = {
  id: string;
  status: "PASS" | "FAIL" | "SKIP";
  start?: string;
  end?: string;
  exit?: number;
  detail?: string;
  code?: string;
  message?: string;
};

export function save(path: string, data: unknown) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
}

export function runDirectory() {
  for (const path of ["work", "work/pipeline"]) {
    mkdirSync(path, { recursive: true });
    if (!lstatSync(path).isDirectory()) throw new Error("Требуется локальный каталог " + path);
  }
  const path = join("work/pipeline", randomUUID());
  mkdirSync(path);
  return path;
}

export function command(run: string, id: string, cmd: string, args: string[], cwd: string) {
  const base = join(run, id);
  const stdout = openSync(base + ".out", "wx"),
    stderr = openSync(base + ".err", "wx");
  const start = now();
  try {
    const result = spawnSync(cmd, args, { cwd, stdio: ["ignore", stdout, stderr] });
    save(base + ".command.json", {
      cmd,
      args,
      cwd,
      start,
      end: now(),
      exit: result.status,
      signal: result.signal,
      stdout: base + ".out",
      stderr: base + ".err",
      error: result.error?.message,
    });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw new Error(`${id} exit=${result.status} signal=${result.signal}, см. ${base}.out/.err`);
  } finally {
    closeSync(stdout);
    closeSync(stderr);
  }
}

export function execute(run: string, steps: Step[]) {
  const start = now(),
    rows: Row[] = [];
  const report = join(run, "report.json");
  const header = {
    id: run.split("/").at(-1),
    start,
    argv: process.argv,
    node: process.version,
    expected: steps.map((s) => s.id),
  };
  let failed = false,
    lastSuccess: string | null = null;
  for (const step of steps) {
    const { id } = step;
    if (failed && !step.always) {
      rows.push({ id, status: "SKIP" });
      continue;
    }
    const begin = now();
    save(report, { ...header, rows, lastSuccess, running: { id, start: begin } });
    try {
      const detail = join(run, id + ".json");
      save(detail, step.run());
      rows.push({ id, status: "PASS", start: begin, end: now(), detail, exit: 0 });
      if (!failed) lastSuccess = id;
    } catch (e) {
      failed = true;
      const detail = join(run, id + ".error.log");
      writeFileSync(detail, inspect(e, { depth: null, maxArrayLength: null, maxStringLength: null }));
      rows.push({
        id,
        status: "FAIL",
        start: begin,
        end: now(),
        detail,
        exit: 1,
        code: e instanceof GlbError ? e.code : "ERROR",
        message: String(e).slice(0, 320),
      });
    }
  }
  const end = now();
  const ids = (status: Row["status"]) => rows.filter((r) => r.status === status).map((r) => r.id);
  const errors = ids("FAIL"),
    skipped = ids("SKIP");
  const summary = {
    id: header.id,
    exit: failed || rows.length !== steps.length || skipped.length ? 1 : 0,
    expected: steps.length,
    executed: rows.length - skipped.length,
    statuses: { PASS: ids("PASS").length, FAIL: errors.length, SKIP: skipped.length },
    errors,
    skipped,
    lastSuccess,
    durationMs: Date.parse(end) - Date.parse(start),
    report,
  };
  save(report, { ...header, end, rows, summary });
  save(join(run, "summary.json"), summary);
  console.log(JSON.stringify(summary));
  return summary.exit;
}
