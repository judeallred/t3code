// @effect-diagnostics nodeBuiltinImport:off -- This adapter detaches the installer so it survives Electron shutdown.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";

const quoteShellArgument = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;

export function launchForkInstaller(input: {
  readonly repo: string;
  readonly source: string;
  readonly destination: string;
  readonly logPath: string;
}) {
  return new Promise<void>((resolve, reject) => {
    const log = NodeFS.openSync(input.logPath, "a");
    // Wait for this exact desktop process, including its graceful backend teardown.
    const script = `
      for attempt in {1..120}; do
        if ! /bin/kill -0 "$1" 2>/dev/null; then
          cd "$2" || exit 1
          /bin/zsh -lc "$3"
          result=$?
          if [ "$result" -ne 0 ]; then /usr/bin/open "$4"; fi
          exit "$result"
        fi
        /bin/sleep 1
      done
      echo 'T3 did not quit; installation was cancelled.' >&2
      exit 1
    `;
    const command = `cd ${quoteShellArgument(input.repo)} && pnpm exec vp run reinstall:desktop --source ${quoteShellArgument(input.source)} --app ${quoteShellArgument(input.destination)}`;
    const child = NodeChildProcess.spawn(
      "/bin/bash",
      [
        "-c",
        script,
        "t3-fork-install",
        String(process.pid),
        input.repo,
        command,
        input.destination,
      ],
      { detached: true, stdio: ["ignore", log, log] },
    );
    NodeFS.closeSync(log);
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
