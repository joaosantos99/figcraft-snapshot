import { defineConfig } from "wxt";

/**
 * The extension's build. `bun run dev` opens a page the picker can run on (Chrome's new tab page
 * can't be scripted). The picker is injected only when the user asks for it, so there are no host
 * permissions; `<all_urls>` is optional, asked for only when a copy meets an iframe from another
 * site, through the Allow button the picker's bar embeds (`allow.html`): the extension's script
 * must run in that frame to read its page.
 */
export default defineConfig({
  webExt: {
    startUrls: ["https://getartcraft.com/apps/figcraft"],
  },
  manifest: {
    name: "FigCraft Snapshot",
    description:
      "Capture any element on a web page and paste it into FigCraft as editable layers.",
    permissions: ["activeTab", "scripting"],
    optional_host_permissions: ["<all_urls>"],
    web_accessible_resources: [
      { resources: ["allow.html"], matches: ["<all_urls>"] },
    ],
    action: {
      default_title: "Snapshot an element",
    },
    commands: {
      "toggle-picker": {
        description: "Start or stop picking an element",
        suggested_key: {
          default: "Alt+Shift+S",
          mac: "Alt+Shift+S",
        },
      },
    },
  },
});
