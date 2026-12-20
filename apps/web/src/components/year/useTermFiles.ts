"use client";

import { useEffect, useState } from "react";
import { loadTerm } from "@/lib/data/load";
import type { TermFile } from "@/lib/data/types";

export function useTermFiles(
  ids: readonly string[],
): Record<string, TermFile | "error"> {
  const [files, setFiles] = useState<Record<string, TermFile | "error">>({});
  const key = ids.join(" ");

  useEffect(() => {
    let live = true;
    for (const id of key.split(" ").filter(Boolean)) {
      const keep = (file: TermFile | "error") => {
        if (live) setFiles((all) => ({ ...all, [id]: file }));
      };
      loadTerm(id).then(keep, () => keep("error"));
    }
    return () => {
      live = false;
    };
  }, [key]);

  return files;
}
