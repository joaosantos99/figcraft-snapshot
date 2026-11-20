import { ALL_SITES } from "@/src/frames/protocol";
import type { FrameMessage } from "@/src/frames/protocol";

/** Ask for the permission; once granted, tell the background so the picker copies again. */
const ask = async (button: Element) => {
  if (await browser.permissions.request(ALL_SITES)) {
    button.textContent = "Allowed";
    button.setAttribute("disabled", "");
    const allow: FrameMessage = { type: "allow-frames" };
    await browser.runtime.sendMessage(allow);
  }
};

// Shown in the picker's bar when a copy left out iframes from other sites. Permissions can only be
// asked for from an extension page, on a click: this button is that page.
const button = document.querySelector("#allow");
button?.addEventListener("click", () => {
  ask(button).catch(reportError);
});
