"use client";

import { useSyncExternalStore } from "react";

const PHONE = "(max-width: 47.99rem)";
let phone = false;

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function snapshot() {
  if (typeof window.matchMedia !== "function") return false;
  // A full-page screenshot reports a 1px window for a moment. Swapping layouts for it would wipe the search box.
  if (window.innerWidth > 1) phone = window.matchMedia(PHONE).matches;
  return phone;
}

/**
 * True while the viewport is below the tablet breakpoint (768px), the phone layout. It reads the
 * same `--breakpoint-tablet` token the CSS uses, so the JS and the Tailwind `tablet:` prefix agree.
 * Hydration starts false to match the server. Anything mounted later is right on its first render,
 * so a phone sheet never starts as a desktop popover.
 */
export function usePhoneViewport(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
