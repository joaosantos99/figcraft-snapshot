import type { AgentReply, AgentRequest } from "@/src/agent/protocol";

/** Somewhere a reply can be sent: an MCP server's connection to the host. */
export interface ReplyTarget {
  readonly send: (reply: AgentReply) => void;
}

/** Why a call naming another host's tab is refused. */
export const OTHER_BROWSER =
  "that tab id came from another browser's tab list (agent access moved to another browser, or it restarted): call list_tabs again";

/**
 * Routes calls from several MCP servers through the one connection to the extension. Each call
 * goes on under an id of the host's own, since two servers may pick the same; its reply comes
 * back to the server that asked, under that server's id, naming this host as `browser`. A call
 * naming another host is refused: its tab id belongs to another browser, or to this one before it
 * restarted, and may be a different page here.
 *
 * @param toExtension - Sends a request to the extension.
 * @param browser - This host's name, new each time it starts.
 * @returns What to do with a server's request, the extension's reply, and a server leaving.
 */
export const createRouter = (
  toExtension: (request: AgentRequest) => void,
  browser: string
) => {
  const pending = new Map<
    number,
    { readonly target: ReplyTarget; readonly id: number }
  >();

  let next = 1;

  return {
    request: (target: ReplyTarget, request: AgentRequest) => {
      const { browser: named, ...call } = request;

      if (named !== undefined && named !== browser) {
        target.send({
          id: request.id,
          ok: false,
          error: OTHER_BROWSER,
          browser,
        });

        return;
      }

      const id = next;
      next += 1;
      pending.set(id, { target, id: request.id });
      toExtension({ ...call, id });
    },
    reply: (reply: AgentReply) => {
      const route = pending.get(reply.id);

      if (route === undefined) {
        return;
      }

      pending.delete(reply.id);
      route.target.send({ ...reply, id: route.id, browser });
    },
    drop: (target: ReplyTarget) => {
      for (const [id, route] of pending) {
        if (route.target === target) {
          pending.delete(id);
        }
      }
    },
  };
};
