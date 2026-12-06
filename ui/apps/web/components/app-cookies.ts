
export const sidebarCookie = "sidebar";
export const agentCardCookie = "agent-card";

export function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}
