import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSwipeDown } from "./useSwipeDown";

const at = (clientY: number, timeStamp: number) =>
  ({
    pointerType: "touch",
    pointerId: 1,
    clientY,
    timeStamp,
    currentTarget: { setPointerCapture() {} },
  }) as never;

function pull(from: number, to: number, ms: number) {
  const dismiss = vi.fn();
  const { result } = renderHook(() => useSwipeDown(dismiss));
  act(() => result.current.handlers.onPointerDown(at(from, 1000)));
  act(() => result.current.handlers.onPointerMove(at(to, 1000 + ms)));
  act(() => result.current.handlers.onPointerUp(at(to, 1000 + ms)));
  return dismiss;
}

describe("useSwipeDown", () => {
  it("closes after a long pull, however slow", () => {
    expect(pull(0, 90, 2000)).toHaveBeenCalledOnce();
  });

  it("closes after a short quick flick", () => {
    expect(pull(0, 40, 120)).toHaveBeenCalledOnce();
  });

  it("stays open after a short slow pull or a shaky tap", () => {
    expect(pull(0, 40, 1000)).not.toHaveBeenCalled();
    expect(pull(0, 8, 10)).not.toHaveBeenCalled();
  });
});
