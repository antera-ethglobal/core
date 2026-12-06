import type { MDXComponents } from "mdx/types";
import { components } from "./components/docs/mdx";

export function useMDXComponents(): MDXComponents {
  return components;
}
