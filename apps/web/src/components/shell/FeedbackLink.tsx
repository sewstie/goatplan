import type { ReactNode } from "react";

const ISSUES = "https://github.com/sewstie/goatplan/issues/new";
const FEEDBACK_URL = process.env.NEXT_PUBLIC_FEEDBACK_URL;

export function FeedbackLink({
  topic,
  className,
  children = "Feedback",
}: {
  topic: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <a
      href={FEEDBACK_URL || `${ISSUES}?title=${encodeURIComponent(topic)}`}
      target="_blank"
      rel="noreferrer"
      className={className}
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
