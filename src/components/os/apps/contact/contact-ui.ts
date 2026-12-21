import { profile } from "@/data/profile";
import { channelById, type CardProfile, type ChannelId } from "@/os/contact-model";
import { placeNear, TITLE_H } from "@/os/window-manager";

import type { useDesktop } from "../../DesktopProvider";
import { DETAIL_WIDTH, detailHeight, setDetailBounds } from "../about/detail-size";

/** The verified profile fields the card and vCard use (no phone, no street). */
export const CARD: CardProfile = {
  name: profile.name,
  title: profile.primaryTitle,
  email: profile.email,
  location: profile.location,
  linkedin: profile.linkedin,
  github: profile.github,
  website: profile.website,
};

/**
 * Open a channel's popup beside its tile, inside the Contact window (the
 * About Me placement); full screen on phones.
 */
export function openChannel(desktop: ReturnType<typeof useDesktop>, id: ChannelId, el: Element) {
  let rect;
  if (!desktop.compact) {
    const a = el.getBoundingClientRect();
    const host = el.closest("[data-window]")?.getBoundingClientRect();
    if (host) {
      const within = { x: host.x + 8, y: host.y + TITLE_H, w: host.width - 16, h: host.height - TITLE_H - 8 };
      setDetailBounds(within);
      rect = placeNear({ x: a.x, y: a.y, w: a.width, h: a.height }, within, { w: DETAIL_WIDTH, h: detailHeight(`ct:${id}`) }, desktop.viewport(), 14, 0.5);
    }
  }
  desktop.launch("channel", { arg: id, opener: el, rect, title: channelById(id)?.label ?? "Contact" });
}

/** Clipboard write; false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Save a text file through a temporary object URL. */
export function downloadText(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
