import { mkdir, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { figFileName, sizeOf } from "@/src/agent/files";
import { encodeLine, lineDecoder } from "@/src/agent/framing";
import { SOCKET_ENV, agentSocketPath } from "@/src/agent/install";
import { isAgentFig, isAgentReply } from "@/src/agent/protocol";
import type { AgentCall, AgentResult } from "@/src/agent/protocol";

const NOT_CONNECTED =
  "FigCraft Snapshot isn't connected. In the extension's options, turn on agent access, keep the browser open, and run its install once (bun run agent:install).";

const LIST_MS = 10_000;
const CAPTURE_MS = 180_000;
const SITE_MS = 1_200_000;

const NOT_LISTED =
  "Call list_tabs first: tab ids are only good in the browser that listed them.";

const isUnreachable = (error: Error & { code?: string }) =>
  error.code === "ENOENT" || error.code === "ECONNREFUSED";

let listedBy: string | undefined;

const callExtension = async (call: AgentCall, timeoutMs: number) => {
  const { promise, resolve, reject } = Promise.withResolvers<AgentResult>();

  const browser =
    call.tool !== "list_tabs" && call.tab !== undefined ? listedBy : null;

  if (browser === undefined) {
    throw new Error(NOT_LISTED);
  }

  const socket = createConnection(
    agentSocketPath(process.platform, homedir(), process.env[SOCKET_ENV])
  );

  socket.setEncoding("utf-8");

  const decode = lineDecoder();

  const timer = setTimeout(() => {
    socket.destroy();
    reject(
      new Error(`FigCraft Snapshot didn't answer in ${timeoutMs / 1000} s`)
    );
  }, timeoutMs);

  socket.on("connect", () => {
    socket.write(
      encodeLine({
        ...call,
        id: 1,
        ...(browser !== null && { browser }),
      })
    );
  });

  socket.on("data", (chunk: string) => {
    for (const reply of decode(chunk)) {
      if (isAgentReply(reply) && reply.id === 1) {
        socket.end();

        if (reply.ok) {
          if (call.tool === "list_tabs") {
            listedBy = reply.browser;
          }

          resolve(reply.result);
        } else {
          reject(new Error(reply.error));
        }
      }
    }
  });

  socket.on("error", (error: Error & { code?: string }) => {
    reject(isUnreachable(error) ? new Error(NOT_CONNECTED) : error);
  });

  socket.on("close", () => {
    reject(new Error("FigCraft Snapshot disconnected before answering"));
  });

  try {
    return await promise;
  } finally {
    clearTimeout(timer);
  }
};

const saved = async (
  result: AgentResult,
  target: string | undefined,
  unit: string
) => {
  if (!isAgentFig(result)) {
    throw new TypeError("FigCraft Snapshot answered without a .fig file");
  }

  if (target !== undefined && !path.isAbsolute(target)) {
    throw new TypeError("path must be absolute");
  }

  const file =
    target ??
    path.join(
      tmpdir(),
      "figcraft-snapshot",
      figFileName(result.name, new Date())
    );

  const bytes = Buffer.from(result.fig, "base64");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);

  const count = result.count === 1 ? `1 ${unit}` : `${result.count} ${unit}s`;

  const lines = [
    `Saved ${file} (${count}, ${sizeOf(bytes.length)}).`,
    "It is a .fig file FigCraft opens; to add its layers to an open FigCraft file, pass its bytes in base64 as `data` to FigCraft's edit.pasteDesignLayers.",
    ...(result.warnings.length > 0
      ? [`Left out: ${result.warnings.join("; ")}.`]
      : []),
  ];

  return { content: [{ type: "text" as const, text: lines.join("\n") }] };
};

const failed = (cause: unknown) => ({
  isError: true,
  content: [
    {
      type: "text" as const,
      text: cause instanceof Error ? cause.message : String(cause),
    },
  ],
});

const where = {
  tab: z
    .number()
    .int()
    .optional()
    .describe(
      "The id of an open tab (from list_tabs). Defaults to the active tab."
    ),
  url: z
    .url()
    .optional()
    .describe(
      "A page to open in a new background tab, capture, then close. Use instead of tab."
    ),
  path: z
    .string()
    .optional()
    .describe(
      "Absolute path to save the .fig file at. Defaults to a new file in the system's temp folder."
    ),
};

/**
 * Run as the MCP server, over stdio: each tool call goes to the extension through the host's
 * socket, and each capture comes back as a `.fig` file saved to disk, whose path the tool returns.
 */
export const runServer = async () => {
  const server = new McpServer(
    { name: "figcraft-snapshot", version: "1.0.0" },
    {
      instructions:
        "Captures web pages open in the user's browser (signed in as them) as .fig files with editable layers and the page's layout, for FigCraft. Use list_tabs to find a tab, or pass a url to open one. Captures need the FigCraft Snapshot extension with agent access turned on.",
    }
  );

  server.registerTool(
    "list_tabs",
    {
      description:
        "List the browser's open tabs: id, title, URL, and which are active.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const result = await callExtension({ tool: "list_tabs" }, LIST_MS);

        return {
          content: [
            { type: "text" as const, text: JSON.stringify(result, null, 2) },
          ],
        };
      } catch (error) {
        return failed(error);
      }
    }
  );

  server.registerTool(
    "capture",
    {
      description:
        "Capture an element (by CSS selector) or the whole page in a browser tab as a .fig file with editable layers: flex and grid become auto layout. Without a selector the whole page is scrolled through first, so content that only appears on scroll is there.",
      inputSchema: {
        ...where,
        selector: z
          .string()
          .optional()
          .describe(
            "CSS selector of the element to capture; the first match is used. Omit for the whole page."
          ),
      },
    },
    async ({ tab, url, path: file, selector }) => {
      try {
        const result = await callExtension(
          {
            tool: "capture",
            ...(tab !== undefined && { tab }),
            ...(url !== undefined && { url }),
            ...(selector !== undefined && { selector }),
          },
          CAPTURE_MS
        );

        return await saved(result, file, "layer");
      } catch (error) {
        return failed(error);
      }
    }
  );

  server.registerTool(
    "capture_site",
    {
      description:
        "Capture a whole site as one .fig file: the tab's page, then, breadth first, every same-origin page it links to (at most 50), side by side. Can take minutes.",
      inputSchema: where,
    },
    async ({ tab, url, path: file }) => {
      try {
        const result = await callExtension(
          {
            tool: "capture_site",
            ...(tab !== undefined && { tab }),
            ...(url !== undefined && { url }),
          },
          SITE_MS
        );

        return await saved(result, file, "page");
      } catch (error) {
        return failed(error);
      }
    }
  );

  server.registerTool(
    "capture_canvas",
    {
      description:
        "Capture every frame on a design canvas drawn as HTML (Paper): the frame the selector matches and every frame beside it, each placed where it sits. Not for Figma, whose canvas is WebGL.",
      inputSchema: {
        ...where,
        selector: z
          .string()
          .describe(
            "CSS selector of one frame on the canvas; its siblings are the other frames."
          ),
      },
    },
    async ({ tab, url, path: file, selector }) => {
      try {
        const result = await callExtension(
          {
            tool: "capture_canvas",
            selector,
            ...(tab !== undefined && { tab }),
            ...(url !== undefined && { url }),
          },
          CAPTURE_MS
        );

        return await saved(result, file, "frame");
      } catch (error) {
        return failed(error);
      }
    }
  );

  await server.connect(new StdioServerTransport());
};
