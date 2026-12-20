export function CalendarCaption({ left }: { left: string }) {
  return (
    <div className="flex shrink-0 gap-12 pt-3 pr-12 pb-10 pl-(--size-time-axis) text-8 leading-11-6 text-ink-muted">
      <p>{left}</p>
    </div>
  );
}
