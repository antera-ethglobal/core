"use client";

import { Button } from "@repo/ui/button";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@repo/ui/sheet";

const lines = Array.from(
  { length: 40 },
  (_, i) => `Line ${i + 1} of a body long enough to scroll.`,
);

export default function SheetPage() {
  return (
    <div className="flex flex-wrap gap-3">
      <Sheet>
        <SheetTrigger render={<Button variant="secondary" />}>Short, with a footer</SheetTrigger>
        <SheetContent footer={<SheetClose render={<Button className="w-full" />}>Done</SheetClose>}>
          <SheetHeader>
            <SheetTitle>Meridian-7</SheetTitle>
            <p className="type-caption text-fg-muted">Number 1 · a program</p>
          </SheetHeader>
          <SheetBody>
            <p className="type-body text-pretty">
              Slides in from the right in 280 ms and out in 220 ms on the sidebar&rsquo;s curve.
              Escape, the backdrop and the buttons close it; focus goes back to the trigger.
            </p>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet>
        <SheetTrigger render={<Button variant="secondary" />}>Long, with a footer</SheetTrigger>
        <SheetContent footer={<Button className="w-full">Pinned action</Button>}>
          <SheetHeader>
            <SheetTitle>A long body</SheetTitle>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-2 type-body-sm">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </SheetBody>
        </SheetContent>
      </Sheet>

      <Sheet>
        <SheetTrigger render={<Button variant="secondary" />}>No footer</SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>No footer</SheetTitle>
          </SheetHeader>
          <SheetBody>
            <p className="type-body">The body runs to the bottom edge.</p>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </div>
  );
}
