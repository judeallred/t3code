#!/usr/bin/env node

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NetService from "@t3tools/shared/Net";
import * as Layer from "effect/Layer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { OrchestratorMcpThreadListResult } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Command, Flag } from "effect/cli";
import { withThreadTools } from "./thread.ts";

class ForkUpdateBusyError extends Schema.TaggedError<ForkUpdateBusyError>()("ForkUpdateBusyError", {
  message: Schema.String,
}) {}

const command = Command.make(
  "fork-update-idle",
  {
    baseDir: Flag.String("base-dir"),
  },
  ({ baseDir }) =>
    withThreadTools({ baseDir: Option.some(baseDir), json: true }, (tools) =>
      Effect.gen(function* () {
        const page = yield* tools.call(
          "t3_thread_list",
          {
            allProjects: true,
            includeSubagents: true,
            statuses: ["preparing", "queued", "starting", "running", "waiting"],
            limit: 1,
          },
          OrchestratorMcpThreadListResult,
        );
        if (page.threads.length > 0) {
          return yield* new ForkUpdateBusyError({
            message:
              "Threads are still running or waiting for input. Finish them before restarting T3.",
          });
        }
      }),
    ),
);

if (import.meta.main) {
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer, NetService.layer)),
    NodeRuntime.runMain,
  );
}
