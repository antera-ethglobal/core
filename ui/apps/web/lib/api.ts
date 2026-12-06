import { treaty } from "@elysiajs/eden";
import type { App } from "@repo/api";
import { webEnv } from "@repo/env/web";

export const api = treaty<App>(webEnv.NEXT_PUBLIC_API_URL);
