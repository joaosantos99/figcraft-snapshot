import { randomUUID } from "node:crypto";
import { lstat, mkdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { homedir } from "node:os";
import path from "node:path";

import {
  encodeLine,
  encodeNative,
  lineDecoder,
  nativeDecoder,
} from "@/src/agent/framing";
import { SOCKET_ENV, agentSocketPath } from "@/src/agent/install";
import { isAgentReply, isAgentRequest } from "@/src/agent/protocol";
import { createRouter } from "@/src/agent/router";
import type { ReplyTarget } from "@/src/agent/router";

const identity = async (file: string) => {
  const found = await lstat(file).catch(() => null);

  return found === null ? null : `${found.dev}:${found.ino}`;
};

/**
 * Run as the browser's native messaging host: listen on the agent socket for MCP servers, send
 * their calls to the extension on stdout and its replies back to whichever server asked. The
 * browser keeps the host running while the extension holds its port, and closes stdin when it
 * lets go, which ends the host. Nothing but frames may go to stdout.
 *
 * A host started later (another browser with agent access) takes the socket's path over. On the
 * way out a host removes the socket only while the path is still its own, so it never takes a
 * later host's away. Its replies name it with a random `browser`, which calls naming a tab must
 * repeat (see `createRouter`).
 */
export const runHost = async () => {
  const socketPath = agentSocketPath(
    process.platform,
    homedir(),
    process.env[SOCKET_ENV]
  );

  if (process.platform !== "win32") {
    await mkdir(path.dirname(socketPath), { recursive: true, mode: 0o700 });
    await rm(socketPath, { force: true });
  }

  const router = createRouter((request) => {
    process.stdout.write(encodeNative(request));
  }, randomUUID());

  const server = createServer((socket) => {
    socket.setEncoding("utf-8");
    const decode = lineDecoder();

    const target: ReplyTarget = {
      send: (reply) => {
        socket.write(encodeLine(reply));
      },
    };

    socket.on("data", (chunk: string) => {
      for (const message of decode(chunk)) {
        if (isAgentRequest(message)) {
          router.request(target, message);
        }
      }
    });

    const drop = () => {
      router.drop(target);
    };

    socket.on("close", drop);
    socket.on("error", drop);
  });

  const listening = Promise.withResolvers<undefined>();
  server.listen(socketPath, () => {
    listening.resolve(undefined);
  });
  await listening.promise;
  const ours = await identity(socketPath);

  const decode = nativeDecoder();

  process.stdin.on("data", (chunk: Buffer) => {
    for (const message of decode(chunk)) {
      if (isAgentReply(message)) {
        router.reply(message);
      }
    }
  });

  const stop = async () => {
    if (ours !== null && (await identity(socketPath)) === ours) {
      server.close();
      await rm(socketPath, { force: true }).catch(() => null);
    }

    process.exit(0);
  };

  process.stdin.on("end", () => {
    stop().catch(() => null);
  });
};
