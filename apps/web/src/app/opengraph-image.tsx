import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt =
  "GoatPlan: build your WPI schedule in seconds. A week calendar with four courses.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The image renderer can't read CSS variables, so these copy the light theme in globals.css.
const color = {
  canvas: "#f7f8fb",
  surface: "#ffffff",
  line: "#e9ecf2",
  ink: "#20232b",
  inkSoft: "#525c70",
  onDark: "#ffffff",
  course1: "#30333a",
  course2: "#ffeadc",
  course3: "#f4f2cc",
  course4: "#eeebff",
};

const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const firstHour = 9;
const hours = 7;
const hourHeight = 62;

const courses: [string, string, number[], number, number][] = [
  ["PH 1120", color.course3, [0, 1, 2, 3, 4], 9, 50],
  ["CS 2303", color.course1, [0, 1, 3, 4], 10, 50],
  ["CS 2303", color.course1, [2], 11, 50],
  ["MA 1023", color.course2, [0, 1, 2, 3, 4], 12, 50],
  ["PH 1120", color.course3, [3], 13, 110],
  ["WR 1010", color.course4, [1, 4], 14, 110],
];
const blocks = courses.flatMap(([code, fill, onDays, start, minutes]) =>
  onDays.map((day) => ({ code, fill, day, start, minutes })),
);

const logo = `data:image/png;base64,${await readFile(join(process.cwd(), "public/brand/logo.png"), "base64")}`;

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        alignItems: "center",
        gap: 48,
        padding: "0 56px",
        background: color.canvas,
        color: color.ink,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", width: 440 }}>
        <img src={logo} width={360} height={120} alt="" />
        <div
          style={{
            marginTop: 40,
            fontSize: 60,
            lineHeight: 1.1,
            letterSpacing: -1.5,
          }}
        >
          Build your WPI schedule in seconds
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          padding: 20,
          borderRadius: 24,
          border: `2px solid ${color.line}`,
          background: color.surface,
        }}
      >
        <div
          style={{
            display: "flex",
            paddingBottom: 12,
            fontSize: 22,
            color: color.inkSoft,
          }}
        >
          {days.map((day) => (
            <div
              key={day}
              style={{ display: "flex", flex: 1, justifyContent: "center" }}
            >
              {day}
            </div>
          ))}
        </div>
        <div
          style={{
            display: "flex",
            position: "relative",
            height: hours * hourHeight,
            borderTop: `2px solid ${color.line}`,
          }}
        >
          {days.map((day, index) => (
            <div
              key={day}
              style={{
                display: "flex",
                flex: 1,
                borderLeft: index ? `2px solid ${color.line}` : "none",
              }}
            />
          ))}
          {blocks.map((block) => (
            <div
              key={`${block.code}-${block.day}-${block.start}`}
              style={{
                display: "flex",
                position: "absolute",
                left: `${block.day * 20 + 0.6}%`,
                width: "18.8%",
                top: (block.start - firstHour) * hourHeight + 4,
                height: (block.minutes / 60) * hourHeight - 4,
                padding: "6px 10px",
                borderRadius: 8,
                background: block.fill,
                color: block.fill === color.course1 ? color.onDark : color.ink,
                fontSize: 19,
              }}
            >
              {block.code}
            </div>
          ))}
        </div>
      </div>
    </div>,
    size,
  );
}
