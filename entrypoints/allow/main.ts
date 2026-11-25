import { ALL_SITES } from "@/src/frames/protocol";
import type { FrameMessage } from "@/src/frames/protocol";

const ask = async (button: Element) => {
  if (await browser.permissions.request(ALL_SITES)) {
    button.textContent = "Allowed";
    button.setAttribute("disabled", "");
    const allow: FrameMessage = { type: "allow-frames" };
    await browser.runtime.sendMessage(allow);
  }
};

const button = document.querySelector("#allow");

button?.addEventListener("click", () => {
  ask(button).catch(reportError);
});
