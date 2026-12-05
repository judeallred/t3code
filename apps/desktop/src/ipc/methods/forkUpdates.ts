import { DesktopForkUpdateStateSchema } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as DesktopForkUpdates from "../../updates/DesktopForkUpdates.ts";
import * as IpcChannels from "../channels.ts";
import { makeIpcMethod } from "../DesktopIpc.ts";

export const getForkUpdateState = makeIpcMethod({
  channel: IpcChannels.FORK_UPDATE_STATE_CHANNEL,
  payload: Schema.Void,
  result: DesktopForkUpdateStateSchema,
  handler: Effect.fn("desktop.ipc.forkUpdates.state")(function* () {
    const service = yield* Effect.serviceOption(DesktopForkUpdates.DesktopForkUpdates);
    return Option.isSome(service)
      ? yield* service.value.state
      : { enabled: false, phase: "idle" as const, message: null, logPath: null };
  }),
});
export const prepareForkUpdate = makeIpcMethod({
  channel: IpcChannels.FORK_UPDATE_PREPARE_CHANNEL,
  payload: Schema.Void,
  result: DesktopForkUpdateStateSchema,
  handler: Effect.fn("desktop.ipc.forkUpdates.prepare")(function* () {
    const service = yield* Effect.serviceOption(DesktopForkUpdates.DesktopForkUpdates);
    return Option.isSome(service)
      ? yield* service.value.prepare
      : { enabled: false, phase: "idle" as const, message: null, logPath: null };
  }),
});
export const restartForkUpdate = makeIpcMethod({
  channel: IpcChannels.FORK_UPDATE_RESTART_CHANNEL,
  payload: Schema.Void,
  result: DesktopForkUpdateStateSchema,
  handler: Effect.fn("desktop.ipc.forkUpdates.restart")(function* () {
    const service = yield* Effect.serviceOption(DesktopForkUpdates.DesktopForkUpdates);
    return Option.isSome(service)
      ? yield* service.value.restart
      : { enabled: false, phase: "idle" as const, message: null, logPath: null };
  }),
});
