import { providerEmbedFrameOrigins } from "@saas/config/provider-embeds";

/**
 * Fail-closed provider embed activation (D20, D224, D236, T06.07). The script
 * swaps the local stand-in panel for the official iframe only after a visitor
 * action and only when the host supplied `data-consent="granted"`. Production
 * keeps consent denied until O-S6-02 approves the consent contract.
 */

const VIDEO_CLASS = "aspect-video h-auto w-full rounded-sm border-0";
const MUSIC_CLASS = "h-96 w-full rounded-sm border-0";

function activateEmbed(root: HTMLElement): void {
  if (root.dataset["consent"] !== "granted") {
    return;
  }
  if (root.dataset["activated"] === "true") {
    return;
  }
  const embedUrl = root.dataset["embedUrl"];
  const frameOrigin = root.dataset["frameOrigin"];
  const title = root.dataset["embedTitle"];
  const kind = root.dataset["kind"];
  if (
    embedUrl === undefined ||
    frameOrigin === undefined ||
    title === undefined ||
    kind === undefined
  ) {
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(embedUrl);
  } catch {
    return;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.origin !== frameOrigin ||
    !providerEmbedFrameOrigins.includes(frameOrigin)
  ) {
    return;
  }
  const mount = root.querySelector("[data-embed-frame-mount]");
  if (!(mount instanceof HTMLElement)) {
    return;
  }
  const placeholder = root.querySelector("[data-embed-placeholder]");
  const activation = root.querySelector("[data-embed-activate]");
  const frame = document.createElement("iframe");
  frame.src = parsed.toString();
  frame.title = title;
  frame.className = kind === "music" ? MUSIC_CLASS : VIDEO_CLASS;
  frame.setAttribute("data-embed-frame", "");
  frame.setAttribute("loading", "lazy");
  frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  frame.setAttribute(
    "allow",
    "encrypted-media; fullscreen; picture-in-picture",
  );
  mount.replaceChildren(frame);
  if (placeholder instanceof HTMLElement) {
    placeholder.hidden = true;
  }
  if (activation instanceof HTMLElement) {
    activation.hidden = true;
  }
  root.dataset["activated"] = "true";
  frame.focus();
}

export function installEmbedActivation(doc: Document): void {
  doc.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const control = event.target.closest("[data-embed-activate]");
    if (!(control instanceof HTMLElement)) {
      return;
    }
    const root = control.closest("[data-embed-activation]");
    if (root instanceof HTMLElement) {
      activateEmbed(root);
    }
  });
}
