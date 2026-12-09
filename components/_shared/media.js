"use client";
// Width / input media queries shared by components that re-compose on phones.
// PHONE: narrow screens. TOUCH: narrow screens or a coarse pointer (thumb-sized targets, no hover).
import { useCallback, useSyncExternalStore } from "react";

export const PHONE = "(max-width: 640px)";
export const TOUCH = "(max-width: 640px), (pointer: coarse)";

const never = () => false;
const none = () => {};

/** True while the media query matches; updates live. A server cannot know the screen, so it renders false, and the
 *  first render over server HTML says false too, then the real answer follows at once: the page hydrates as it was
 *  sent. A component mounted in the browser alone gets the real answer on its first render. */
export function useMedia(query) {
  const subscribe = useCallback((changed) => {
    const mq = window.matchMedia?.(query);
    if (!mq) return none;
    mq.addEventListener("change", changed);
    return () => mq.removeEventListener("change", changed);
  }, [query]);
  return useSyncExternalStore(subscribe, () => !!window.matchMedia?.(query).matches, never);
}
