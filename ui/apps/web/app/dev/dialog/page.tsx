"use client";

import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/dialog";

const lines = Array.from(
  { length: 60 },
  (_, i) => `Line ${i + 1} of a body long enough to scroll.`,
);

export default function DialogPage() {
  return (
    <div className="flex flex-wrap gap-3">
      <Dialog>
        <DialogTrigger render={<Button variant="secondary" />}>Short, with a footer</DialogTrigger>
        <DialogContent
          footer={<DialogClose render={<Button className="w-full" />}>Done</DialogClose>}
        >
          <DialogHeader>
            <DialogTitle>Deposit</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="type-body text-pretty">
              Rises in and fades in 220 ms, leaves in 150 ms; with reduced motion it only fades.
              Escape, the backdrop and the buttons close it; focus goes back to the trigger.
            </p>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog>
        <DialogTrigger render={<Button variant="secondary" />}>Long, with a footer</DialogTrigger>
        <DialogContent footer={<Button className="w-full">Pinned action</Button>}>
          <DialogHeader>
            <DialogTitle>A long body</DialogTitle>
            <p className="type-caption text-fg-muted">
              The body scrolls between header and footer.
            </p>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-2 type-body-sm">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog>
        <DialogTrigger render={<Button variant="secondary" />}>No footer</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>No footer</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="type-body">The body ends the dialog.</p>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
