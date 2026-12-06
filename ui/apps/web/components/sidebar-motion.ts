
const ease = "ease-[cubic-bezier(0.23,1,0.32,1)]";

export const sidebarLabel = `whitespace-nowrap transition-opacity duration-200 delay-50 ${ease} group-data-folded/side:opacity-0 group-data-folded/side:delay-0 group-data-folded/side:duration-100 motion-reduce:transition-none`;

export const sidebarBlock = `transition-[opacity,scale,visibility] duration-250 delay-50 ${ease} group-data-folded/side:invisible group-data-folded/side:scale-97 group-data-folded/side:opacity-0 group-data-folded/side:delay-0 group-data-folded/side:duration-150 motion-reduce:transition-[opacity,visibility]`;
