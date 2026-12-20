import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function guideTarget(id: string): HTMLElement | null {
  const target = document.getElementById(id);
  // The diagnosis panel can lag behind the zero result, or never come when the engine isn't sure why.
  if (id === "tutorial-diagnosis" && !target)
    return guideTarget("tutorial-schedules");
  if (id === "tutorial-term" || id === "tutorial-search")
    return target?.parentElement ?? null;
  if (
    id === "tutorial-schedules" &&
    !target?.querySelector('[role="group"], p')
  )
    return null;
  return target;
}

export function GuideTargetOutline({ targetId }: { targetId: string }) {
  const outline = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let target: HTMLElement | null = null;
    function update() {
      const next = guideTarget(targetId);
      if (target !== next) {
        if (target) resize.unobserve(target);
        target?.removeAttribute("data-guide-target");
        target = next;
        if (target) resize.observe(target);
        target?.setAttribute("data-guide-target", "");
      }
      const box = outline.current;
      if (!box) return;
      box.hidden = !target;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      // The term target is a plain wrapper, so its rounded corners come from the field inside.
      const radius = Math.max(
        ...[target, target.firstElementChild].map(
          (element) =>
            parseFloat(
              element ? getComputedStyle(element).borderTopLeftRadius : "",
            ) || 0,
        ),
      );
      // Under the sticky top bar (z-10), so a target scrolled beneath it isn't drawn over it, unless
      // the target is in that bar.
      const bar = target.closest("header, [data-phone-topbar]");
      const inBar = bar !== null && getComputedStyle(bar).position === "sticky";
      // Drawn like the focus ring: over the target's 1px border and 1px past it, so the two coincide.
      Object.assign(box.style, {
        zIndex: inBar ? "20" : "9",
        left: `${rect.left - 1}px`,
        top: `${rect.top - 1}px`,
        width: `${rect.width + 2}px`,
        height: `${rect.height + 2}px`,
        borderRadius: `${radius + 1}px`,
      });
    }
    const resize = new ResizeObserver(update);
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    resize.observe(document.body);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      resize.disconnect();
      target?.removeAttribute("data-guide-target");
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [targetId]);
  // In the body, because on a phone the tutorial sits in the schedule screen, which is hidden while
  // the guide points at the search screen.
  return createPortal(
    <div
      ref={outline}
      aria-hidden
      className="pointer-events-none fixed border-2 border-accent"
    />,
    document.body,
  );
}
