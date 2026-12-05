import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { replaceBundle } from "./reinstall-desktop.ts";

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "t3-reinstall-test-" });
  const source = path.join(root, "built.app");
  const destination = path.join(root, "installed.app");
  yield* fs.makeDirectory(source);
  yield* fs.makeDirectory(destination);
  yield* fs.writeFileString(path.join(source, "version"), "new");
  yield* fs.writeFileString(path.join(destination, "version"), "old");
  return { fs, path, root, source, destination };
});

it.layer(NodeServices.layer)("desktop reinstall", (it) => {
  it.effect("installs the staged bundle and retains the previous bundle", () =>
    Effect.gen(function* () {
      const { fs, path, source, destination } = yield* fixture;
      const backup = yield* replaceBundle(source, destination, (from, to) => fs.copy(from, to));
      assert.isDefined(backup);
      assert.strictEqual(yield* fs.readFileString(path.join(destination, "version")), "new");
      assert.strictEqual(yield* fs.readFileString(path.join(backup!, "version")), "old");
    }),
  );

  it.effect("leaves the installed bundle in place if copying fails", () =>
    Effect.gen(function* () {
      const { fs, path, root, source, destination } = yield* fixture;
      const result = yield* replaceBundle(source, destination, () =>
        Effect.fail("copy failed"),
      ).pipe(Effect.result);
      assert.isTrue(result._tag === "Failure");
      assert.strictEqual(yield* fs.readFileString(path.join(destination, "version")), "old");
      assert.isFalse(
        (yield* fs.readDirectory(root)).some((name) => name.startsWith(".t3-backup-")),
      );
    }),
  );

  it.effect("restores the old bundle if the final rename fails", () =>
    Effect.gen(function* () {
      const { fs, path, source, destination } = yield* fixture;
      const failingFs = {
        ...fs,
        rename: (from: string, to: string) =>
          from.includes(".t3-install-")
            ? fs.rename(path.join(source, "missing"), to)
            : fs.rename(from, to),
      };
      const result = yield* replaceBundle(source, destination, (from, to) =>
        fs.copy(from, to),
      ).pipe(Effect.provideService(FileSystem.FileSystem, failingFs), Effect.result);
      assert.isTrue(result._tag === "Failure");
      assert.strictEqual(yield* fs.readFileString(path.join(destination, "version")), "old");
    }),
  );
});
