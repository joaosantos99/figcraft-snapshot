import { defineConfig } from "wxt";

/**
 * The extension's build. `bun run dev` opens a page the picker can run on (Chrome's new tab page
 * can't be scripted). The picker is injected only when the user asks for it, so there are no host
 * permissions; `<all_urls>` is optional, asked for only when a copy meets an iframe from another
 * site, through the Allow button the picker's bar embeds (`allow.html`): the extension's script
 * must run in that frame to read its page. Firefox gets the add-on id AMO signs it under, and
 * declares that it collects no data. Every browser gets manifest v3: WXT would pick v2 for Firefox
 * and Safari, which has no `browser.action` and drops the optional host permissions. Safari's
 * build asks for Safari 17.4, the first with `Promise.withResolvers`, which the picker is built on.
 * `nativeMessaging` is optional too, with `<all_urls>`: the options page asks for both when the
 * user lets AI agents capture pages through the agent binary (`tools/agent`). Safari leaves it out:
 * its extensions talk only to the app they ship in.
 */
export default defineConfig({
  manifestVersion: 3,
  webExt: {
    startUrls: ["https://getartcraft.com/apps/figcraft"],
  },
  manifest: ({ browser }) => ({
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          id: "figcraft-snapshot@joaosantos99.github.io",
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
      },
    }),
    ...(browser === "safari" && {
      browser_specific_settings: {
        safari: { strict_min_version: "17.4" },
      },
    }),
    name: "FigCraft Snapshot",
    description:
      "Capture any element on a web page and paste it into FigCraft as editable layers.",
    permissions: ["activeTab", "scripting"],
    ...(browser !== "safari" && { optional_permissions: ["nativeMessaging"] }),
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
  }),
});
