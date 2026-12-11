"use client";
import { useEffect } from "react";

/** Inside the website's iframe: tell the page (public/embed.js) how tall the form is, so it never scrolls inside the frame. */
export function EmbedResize() {
  useEffect(() => {
    if (window.parent === window) return;
    let last = 0;
    const send = () => {
      const h = Math.ceil(document.documentElement.getBoundingClientRect().height);
      if (h !== last) { last = h; window.parent.postMessage({ type: "quickwash-booking:height", height: h }, "*"); }
    };
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    send();
    return () => ro.disconnect();
  }, []);
  return null;
}

/** Ask the website to scroll the frame so this element is in view (new step, or the done screen). */
export function scrollParentTo(el: Element | null) {
  if (!el || window.parent === window) return;
  window.parent.postMessage({ type: "quickwash-booking:scroll", top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - 16) }, "*");
}
