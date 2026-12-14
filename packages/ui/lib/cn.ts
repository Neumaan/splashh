import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const mergeClasses = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "tiny",
            "overline",
            "help",
            "control",
            "body",
            "body-lg",
            "card",
            "h2",
            "public",
            "h1",
            "display",
          ],
        },
      ],
      rounded: [{ rounded: ["xs", "sm", "md", "lg", "xl", "2xl", "pill"] }],
      shadow: [{ shadow: ["sm", "frame", "none"] }],
      "font-family": [{ font: ["sans", "heading"] }],
    },
  },
});

/**
 * Combines conditional class names and resolves Tailwind v4 utility conflicts
 * with custom `@theme` font-size, radius, shadow, and font-family scales.
 */
export function cn(...inputs: readonly ClassValue[]): string {
  return mergeClasses(clsx(inputs));
}
