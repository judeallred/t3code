import { type DesktopForkUpdateState } from "@t3tools/contracts";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Scope from "effect/Scope";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopBackendPool from "../backend/DesktopBackendPool.ts";
import * as ElectronApp from "../electron/ElectronApp.ts";
import { launchForkInstaller } from "./ForkUpdateInstaller.ts";

class ForkUpdateError extends Schema.TaggedError<ForkUpdateError>()("ForkUpdateError", {
  message: Schema.String,
}) {
  static fromMessage(message: string) {
    return new ForkUpdateError({ message });
  }
}

export class DesktopForkUpdates extends Context.Service<
  DesktopForkUpdates,
  {
    readonly state: Effect.Effect<DesktopForkUpdateState>;
    readonly prepare: Effect.Effect<DesktopForkUpdateState>;
    readonly restart: Effect.Effect<DesktopForkUpdateState>;
  }
>()("@t3tools/desktop/updates/DesktopForkUpdates") {}

export const make = Effect.fn("forkUpdate.make")(function* (options: {
  readonly repo: string;
  readonly destination: string;
  readonly enabled: boolean;
  readonly quit: Effect.Effect<void>;
  readonly localEnvironments: Effect.Effect<
    ReadonlyArray<{
      readonly ready: boolean;
      readonly desiredRunning: boolean;
      readonly baseDir: string | null;
    }>
  >;
}) {
  const { repo, destination, enabled } = options;
  const fs = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const scope = yield* Scope.Scope;
  const path = yield* Path.Path;
  const state = yield* SubscriptionRef.make<DesktopForkUpdateState>({
    enabled,
    phase: "idle",
    message: null,
    logPath: null,
  });
  const prepared = yield* Ref.make<string | null>(null);
  const revision = yield* Ref.make<string | null>(null);

  const run = Effect.fn("forkUpdate.run")(function* (args: ReadonlyArray<string>, logPath: string) {
    const child = yield* spawner.spawn(ChildProcess.make(args[0]!, args.slice(1), { cwd: repo }));
    const [text, code] = yield* Effect.all(
      [
        child.all.pipe(
          Stream.decodeText(),
          Stream.runFold(
            () => "",
            (all, chunk) => all + chunk,
          ),
        ),
        child.exitCode,
      ],
      { concurrency: "unbounded" },
    );
    yield* fs.writeFileString(logPath, text, { flag: "a" });
    if (Number(code) !== 0)
      return yield* ForkUpdateError.fromMessage(text.slice(-4000) || `Command failed: ${args[0]}`);
    return text.trim();
  });

  const requireClean = Effect.fn("forkUpdate.requireClean")(function* (logPath: string) {
    if ((yield* run(["git", "status", "--porcelain"], logPath)) !== "") {
      return yield* ForkUpdateError.fromMessage(
        "Commit or stash changes in the fork before updating T3.",
      );
    }
  });
  const fail = (message: string) =>
    SubscriptionRef.update(state, (current) => ({ ...current, phase: "error" as const, message }));

  const prepare = Effect.gen(function* () {
    const claimed = yield* SubscriptionRef.modify(state, (current) => {
      if (
        !current.enabled ||
        current.phase === "building" ||
        current.phase === "ready" ||
        current.phase === "restarting"
      )
        return [false, current];
      return [true, { ...current, phase: "building" as const, message: null }];
    });
    if (!claimed) return yield* SubscriptionRef.get(state);
    yield* Ref.set(prepared, null);
    const work = Effect.gen(function* () {
      yield* fs.makeDirectory(path.join(repo, ".t3"), { recursive: true });
      const output = yield* fs.makeTempDirectory({
        directory: path.join(repo, ".t3"),
        prefix: "fork-update-",
      });
      const logPath = path.join(output, "build.log");
      yield* SubscriptionRef.update(state, (current) => ({ ...current, logPath }));
      yield* requireClean(logPath);
      if ((yield* run(["git", "branch", "--show-current"], logPath)) !== "main")
        return yield* ForkUpdateError.fromMessage(
          "Switch the fork checkout to main before updating T3.",
        );
      const origin = yield* run(["git", "remote", "get-url", "origin"], logPath);
      if (
        !/^(?:git@github\.com:|https:\/\/github\.com\/)judeallred\/t3code(?:\.git)?$/.test(origin)
      ) {
        return yield* ForkUpdateError.fromMessage(
          "The update checkout must use judeallred/t3code as origin.",
        );
      }
      yield* run(["git", "pull", "--ff-only", "origin", "main"], logPath);
      const commit = yield* run(["git", "rev-parse", "HEAD"], logPath);
      yield* run(["pnpm", "install", "--frozen-lockfile"], logPath);
      yield* run(
        [
          "pnpm",
          "exec",
          "vp",
          "run",
          "dist:desktop:artifact",
          "--platform",
          "mac",
          "--target",
          "dir",
          "--output-dir",
          output,
        ],
        logPath,
      );
      yield* requireClean(logPath);
      if ((yield* run(["git", "rev-parse", "HEAD"], logPath)) !== commit) {
        return yield* ForkUpdateError.fromMessage(
          "The checkout changed during the build. Update T3 again.",
        );
      }
      const bundles: string[] = [];
      for (const entry of yield* fs.readDirectory(output)) {
        const folder = path.join(output, entry);
        if ((yield* fs.stat(folder)).type !== "Directory") continue;
        for (const name of yield* fs.readDirectory(folder)) {
          if (name.endsWith(".app")) bundles.push(path.join(folder, name));
        }
      }
      if (bundles.length !== 1)
        return yield* ForkUpdateError.fromMessage(
          "The build did not produce exactly one desktop app.",
        );
      yield* Ref.set(prepared, bundles[0]!);
      yield* Ref.set(revision, commit);
      yield* SubscriptionRef.update(state, (current) => ({
        ...current,
        phase: "ready" as const,
        message: null,
      }));
    }).pipe(
      Effect.scoped,
      Effect.timeout("45 minutes"),
      Effect.catchCause((cause) => fail(String(cause))),
    );
    yield* work.pipe(Effect.forkIn(scope));
    return yield* SubscriptionRef.get(state);
  });

  const restart = Effect.gen(function* () {
    const current = yield* SubscriptionRef.get(state);
    const source = yield* Ref.get(prepared);
    if (!source || !current.logPath || (current.phase !== "ready" && current.phase !== "error"))
      return current;
    const claimed = yield* SubscriptionRef.modify(state, (value) =>
      value.phase === "ready" || value.phase === "error"
        ? [true, { ...value, phase: "restarting" as const }]
        : [false, value],
    );
    if (!claimed) return yield* SubscriptionRef.get(state);
    const logPath = current.logPath;
    const install = Effect.gen(function* () {
      yield* requireClean(logPath);
      if ((yield* run(["git", "rev-parse", "HEAD"], logPath)) !== (yield* Ref.get(revision))) {
        yield* Ref.set(prepared, null);
        return yield* ForkUpdateError.fromMessage(
          "The checkout changed after the build. Update T3 again.",
        );
      }
      for (const snapshot of yield* options.localEnvironments) {
        if (!snapshot.desiredRunning) continue;
        if (!snapshot.ready || !snapshot.baseDir) {
          return yield* ForkUpdateError.fromMessage(
            "Cannot verify that every local environment is idle. Try again when connected.",
          );
        }
        yield* run(
          ["pnpm", "exec", "vp", "run", "fork:update:idle", "--base-dir", snapshot.baseDir],
          logPath,
        );
      }
      yield* Effect.tryPromise({
        try: () => launchForkInstaller({ repo, source, destination, logPath }),
        catch: (cause) => ForkUpdateError.fromMessage(String(cause)),
      });
      yield* SubscriptionRef.update(state, (value) => ({
        ...value,
        phase: "restarting" as const,
        message: null,
      }));
      yield* options.quit;
    }).pipe(
      Effect.scoped,
      Effect.catchCause((cause) =>
        Ref.get(prepared).pipe(
          Effect.flatMap((source) =>
            SubscriptionRef.update(state, (value) => ({
              ...value,
              phase: source ? ("ready" as const) : ("error" as const),
              message: String(cause),
            })),
          ),
        ),
      ),
    );
    yield* install;
    return yield* SubscriptionRef.get(state);
  });
  return {
    state: SubscriptionRef.get(state),
    prepare,
    restart,
    changes: SubscriptionRef.changes(state),
  };
});

export const layer = Layer.effect(
  DesktopForkUpdates,
  Effect.gen(function* () {
    const environment = yield* DesktopEnvironment.DesktopEnvironment;
    const fs = yield* FileSystem.FileSystem;
    const backends = yield* DesktopBackendPool.DesktopBackendPool;
    const app = yield* ElectronApp.ElectronApp;
    const path = environment.path;
    const repo = yield* Config.String("T3CODE_FORK_REPO").pipe(
      Config.withDefault(path.join(environment.homeDirectory, "code/t3")),
    );
    const destination = path.resolve(environment.resourcesPath, "../..");
    const enabled =
      environment.isPackaged &&
      environment.platform === "darwin" &&
      destination.endsWith(".app") &&
      (yield* fs.exists(path.join(repo, ".git")));
    return yield* make({
      repo,
      destination,
      enabled,
      quit: app.quit,
      localEnvironments: backends.list.pipe(
        Effect.flatMap((instances) =>
          Effect.forEach(instances, (backend) =>
            Effect.gen(function* () {
              const snapshot = yield* backend.snapshot;
              const config = yield* backend.currentConfig;
              return {
                ...snapshot,
                baseDir: Option.isSome(config) ? (config.value.bootstrap.t3Home ?? null) : null,
              };
            }),
          ),
        ),
      ),
    });
  }),
);
