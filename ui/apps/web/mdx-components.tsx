import type { MDXComponents } from "mdx/types";
import { components } from "./components/docs/mdx";

// Required by @next/mdx: the components every .mdx file renders with. Only the docs use MDX.
export function useMDXComponents(): MDXComponents {
  return components;
}
