#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { Command, Flag } from "effect/cli";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

class DesktopReinstallError extends Schema.TaggedError<DesktopReinstallError>()(
  "DesktopReinstallError",
  { message: Schema.String },
) {}

const appId = "com.t3tools.t3code";

const run = Effect.fn("reinstall.run")(function* (command: ChildProcess.Command) {
  const child = yield* (yield* ChildProcessSpawner.ChildProcessSpawner).spawn(command);
  const code = yield* child.exitCode;
  if (Number(code) !== 0) {
    return yield* new DesktopReinstallError({ message: `Command failed (exit ${code}).` });
  }
});

const output = Effect.fn("reinstall.output")(function* (command: ChildProcess.Command) {
  const child = yield* (yield* ChildProcessSpawner.ChildProcessSpawner).spawn(command);
  const [text, code] = yield* Effect.all(
    [
      child.stdout.pipe(
        Stream.decodeText(),
        Stream.runFold(
          () => "",
          (a, b) => a + b,
        ),
      ),
      child.exitCode,
    ],
    { concurrency: "unbounded" },
  );
  if (Number(code) !== 0) {
    return yield* new DesktopReinstallError({ message: `Command failed (exit ${code}).` });
  }
  return text.trim();
});

const requireStopped = Effect.fn("reinstall.requireStopped")(function* () {
  const running = yield* output(
    ChildProcess.make("/usr/bin/osascript", [
      "-l",
      "JavaScript",
      "-e",
      `ObjC.import("AppKit"); $.NSWorkspace.sharedWorkspace.runningApplications.js.some(app => ObjC.unwrap(app.bundleIdentifier) === "${appId}")`,
    ]),
  );
  if (running !== "false") {
    return yield* new DesktopReinstallError({
      message:
        "Quit T3 Code, then run this command from Terminal. No running app will be replaced.",
    });
  }
});

const validateBundle = Effect.fn("reinstall.validateBundle")(function* (bundle: string) {
  const path = yield* Path.Path;
  const identifier = yield* output(
    ChildProcess.make("/usr/libexec/PlistBuddy", [
      "-c",
      "Print :CFBundleIdentifier",
      path.join(bundle, "Contents/Info.plist"),
    ]),
  );
  if (identifier !== appId) {
    return yield* new DesktopReinstallError({
      message: `Refusing to replace an unrelated app: ${bundle}`,
    });
  }
});

export const replaceBundle = Effect.fn("reinstall.replaceBundle")(function* <E, R>(
  source: string,
  destination: string,
  copy: (source: string, destination: string) => Effect.Effect<void, E, R>,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = path.dirname(destination);
  const staging = yield* fs.makeTempDirectoryScoped({ directory: parent, prefix: ".t3-install-" });
  const stagedApp = path.join(staging, path.basename(destination));
  yield* copy(source, stagedApp);
  const existing = yield* fs.exists(destination);
  const backupDir = existing
    ? yield* fs.makeTempDirectory({ directory: parent, prefix: ".t3-backup-" })
    : undefined;
  const backup = backupDir ? path.join(backupDir, path.basename(destination)) : undefined;
  yield* Effect.uninterruptible(
    Effect.gen(function* () {
      if (backup) yield* fs.rename(destination, backup);
      yield* fs
        .rename(stagedApp, destination)
        .pipe(
          Effect.onError(() =>
            backup ? fs.rename(backup, destination).pipe(Effect.orDie) : Effect.void,
          ),
        );
    }),
  );
  return backup;
});

export const reinstallDesktop = Effect.fn("reinstallDesktop")(function* (
  app: Option.Option<string>,
  preparedSource: Option.Option<string> = Option.none(),
) {
  if ((yield* HostProcess.Platform) !== "darwin") {
    return yield* new DesktopReinstallError({
      message: "Desktop reinstall currently supports macOS only.",
    });
  }
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* path.fromFileUrl(new URL("..", import.meta.url));
  const candidates = yield* Effect.filter(
    ["T3 Code (Alpha).app", "T3 Code (Beta).app", "T3 Code.app", "T3 Code (Nightly).app"],
    (name) => fs.exists(path.join("/Applications", name)),
  );
  const destination = Option.isSome(app)
    ? path.resolve(app.value)
    : candidates.length === 1
      ? path.join("/Applications", candidates[0]!)
      : undefined;
  if (!destination || !destination.endsWith(".app")) {
    return yield* new DesktopReinstallError({
      message: "Specify one app to replace with --app '/Applications/T3 Code (Alpha).app'.",
    });
  }
  if (yield* fs.exists(destination)) yield* validateBundle(destination);
  yield* requireStopped();
  const source = Option.isSome(preparedSource)
    ? path.resolve(preparedSource.value)
    : yield* Effect.gen(function* () {
        const artifacts = yield* fs.makeTempDirectoryScoped({ prefix: "t3-reinstall-build-" });
        yield* run(
          ChildProcess.make(
            yield* HostProcess.ExecutablePath,
            [
              path.join(root, "scripts/build-desktop-artifact.ts"),
              "--platform",
              "mac",
              "--target",
              "dir",
              "--output-dir",
              artifacts,
            ],
            { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" },
          ),
        );
        const bundles: string[] = [];
        for (const directory of yield* fs.readDirectory(artifacts)) {
          const folder = path.join(artifacts, directory);
          if ((yield* fs.stat(folder)).type !== "Directory") continue;
          for (const entry of yield* fs.readDirectory(folder)) {
            if (entry.endsWith(".app")) bundles.push(path.join(folder, entry));
          }
        }
        if (bundles.length !== 1) {
          return yield* new DesktopReinstallError({
            message: `Expected one built app; found ${bundles.length}.`,
          });
        }
        return bundles[0]!;
      });
  if (source === destination)
    return yield* new DesktopReinstallError({
      message: "The prepared app must differ from the installed app.",
    });
  yield* validateBundle(source);
  yield* requireStopped();
  const backup = yield* replaceBundle(source, destination, (from, to) =>
    run(ChildProcess.make("/usr/bin/ditto", [from, to], { stderr: "inherit" })).pipe(
      Effect.andThen(requireStopped()),
    ),
  );
  yield* Console.log(
    `Installed ${destination}${backup ? `\nPrevious app: ${backup}` : ""}\nThreads and settings were left in ~/.t3/userdata.`,
  );
  yield* run(ChildProcess.make("/usr/bin/open", [destination], { stderr: "inherit" }));
});

const command = Command.make(
  "reinstall-desktop",
  {
    preparedSource: Flag.String("source").pipe(
      Flag.withDescription("Install an already built .app instead of rebuilding."),
      Flag.optional,
    ),
    app: Flag.String("app").pipe(
      Flag.withDescription("Installed .app path; auto-detects a single T3 app in /Applications."),
      Flag.optional,
    ),
  },
  ({ app, preparedSource }) => reinstallDesktop(app, preparedSource).pipe(Effect.scoped),
);

if (import.meta.main) {
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
