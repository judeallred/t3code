import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { vi } from "vite-plus/test";

vi.mock("electron", () => ({}));
vi.mock("./ForkUpdateInstaller.ts", () => ({ launchForkInstaller: vi.fn(async () => {}) }));

import { make } from "./DesktopForkUpdates.ts";
import { launchForkInstaller } from "./ForkUpdateInstaller.ts";

const harness = Effect.fn("forkUpdate.test.harness")(function* (
  options: { dirty?: boolean; busy?: boolean } = {},
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repo = yield* fs.makeTempDirectoryScoped({ prefix: "t3-fork-update-test-" });
  const quits = yield* Ref.make(0);
  const calls: string[][] = [];
  vi.mocked(launchForkInstaller).mockClear();
  const spawner = ChildProcessSpawner.make((command) =>
    Effect.gen(function* () {
      assert.isTrue(ChildProcess.isStandardCommand(command));
      if (!ChildProcess.isStandardCommand(command)) return yield* Effect.die("unexpected pipe");
      const args = [command.command, ...command.args.map(String)];
      calls.push(args);
      let text = "";
      let exit = 0;
      if (args[0] === "git") {
        if (args[1] === "status") text = options.dirty ? " M source.ts" : "";
        if (args[1] === "branch") text = "main";
        if (args[1] === "remote") text = "git@github.com:judeallred/t3code.git";
        if (args[1] === "rev-parse") text = "commit-one";
      }
      if (args.includes("dist:desktop:artifact")) {
        const output = args[args.indexOf("--output-dir") + 1]!;
        yield* fs.makeDirectory(path.join(output, "mac-arm64", "T3 Code.app"), { recursive: true });
      }
      if (args.includes("fork:update:idle") && options.busy) {
        text = "Threads are still running or waiting for input.";
        exit = 1;
      }
      return ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exit)),
        exitStatus: Effect.succeed({ _tag: "Exited", code: ChildProcessSpawner.ExitCode(exit) }),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        unref: Effect.succeed(Effect.void),
        stdin: Sink.drain,
        stdout: Stream.empty,
        stderr: Stream.empty,
        all: Stream.make(new TextEncoder().encode(text)),
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
      });
    }),
  );
  const service = yield* make({
    repo,
    destination: path.join(repo, "installed.app"),
    enabled: true,
    quit: Ref.update(quits, (n) => n + 1),
    localEnvironments: Effect.succeed([{ ready: true, desiredRunning: true, baseDir: repo }]),
  }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
  return { service, quits, calls };
});

const prepare = Effect.fn("forkUpdate.test.prepare")(function* (
  service: Effect.Success<ReturnType<typeof make>>,
) {
  const done = yield* service.changes.pipe(
    Stream.filter((state) => state.phase === "ready" || state.phase === "error"),
    Stream.runHead,
    Effect.forkChild,
  );
  yield* service.prepare;
  yield* Fiber.join(done);
  return yield* service.state;
});

it.layer(NodeServices.layer)("fork updates", (it) => {
  it.effect("does not build or quit when the checkout has uncommitted work", () =>
    Effect.gen(function* () {
      const h = yield* harness({ dirty: true });
      assert.strictEqual((yield* prepare(h.service)).phase, "error");
      assert.isFalse(h.calls.some((call) => call.includes("dist:desktop:artifact")));
      assert.strictEqual(yield* Ref.get(h.quits), 0);
      assert.strictEqual(vi.mocked(launchForkInstaller).mock.calls.length, 0);
    }),
  );
  it.effect("keeps a prepared update and the app open when a local thread is busy", () =>
    Effect.gen(function* () {
      const h = yield* harness({ busy: true });
      assert.strictEqual((yield* prepare(h.service)).phase, "ready");
      const result = yield* h.service.restart;
      assert.strictEqual(result.phase, "ready");
      assert.include(result.message ?? "", "Threads are still running");
      assert.strictEqual(yield* Ref.get(h.quits), 0);
      assert.strictEqual(vi.mocked(launchForkInstaller).mock.calls.length, 0);
    }),
  );
  it.effect("builds without quitting, then hands off installation only after checking idle", () =>
    Effect.gen(function* () {
      const h = yield* harness();
      assert.strictEqual((yield* prepare(h.service)).phase, "ready");
      assert.strictEqual(yield* Ref.get(h.quits), 0);
      assert.strictEqual((yield* h.service.restart).phase, "restarting");
      assert.isTrue(h.calls.some((call) => call.includes("fork:update:idle")));
      assert.strictEqual(vi.mocked(launchForkInstaller).mock.calls.length, 1);
      assert.strictEqual(yield* Ref.get(h.quits), 1);
    }),
  );
});
