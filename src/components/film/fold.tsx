"use client";
// A section of the shot sidebar whose bold heading opens and closes it.
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import x from "./film-work.module.css";

export function Fold({ title, count, preview, open, onToggle, hidden, children }: {
  title: string; count?: string;
  /** One line shown while closed, so the content is known without opening it. */
  preview?: string;
  open: boolean; onToggle: () => void; hidden: boolean; children: ReactNode;
}) {
  return (
    <section className={x.block} hidden={hidden}>
      <h4 className={x.foldHead}>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span>{title}</span>{count && <small>{count}</small>}
          <ChevronDown size={16} aria-hidden />
        </button>
      </h4>
      {!open && preview && <p className={x.foldPreview}>{preview}</p>}
      {open && children}
    </section>
  );
}
