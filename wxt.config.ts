import { defineConfig } from "wxt";

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  // `bun run dev` opens a page the picker can run on: Chrome's new tab page can't be scripted.
  webExt: {
    startUrls: ["https://getartcraft.com/apps/figcraft"],
  },
  manifest: {
    name: "FigCraft Snapshot",
    description:
      "Capture any element on a web page and paste it into FigCraft as editable layers.",
    // The picker is injected only when the user asks for it, so no host permissions.
    permissions: ["activeTab", "scripting"],
    // Asked for only when a copy meets an iframe from another site: the extension's script must
    // run in that frame to read its page.
    optional_host_permissions: ["<all_urls>"],
    // The Allow button the picker's bar embeds, which asks for that permission.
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
