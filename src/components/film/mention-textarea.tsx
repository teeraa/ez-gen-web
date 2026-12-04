"use client";

import { useId, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { KIND_LABEL, type FilmElement } from "@/lib/film-api";
import m from "./mention-textarea.module.css";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onValueChange: (text: string) => void;
  elements: FilmElement[];
};

/** The "@query" the caret is in: "@" at the start or after a space, then no space up to the caret. */
function atQuery(text: string, caret: number): { start: number; query: string } | null {
  const hit = /(^|\s)@([^\s@]*)$/.exec(text.slice(0, caret));
  return hit ? { start: caret - hit[2].length - 1, query: hit[2] } : null;
}

const MAX_ITEMS = 8;

/** A textarea where typing "@" lists the episode's elements; picking one inserts "@name ". */
export function MentionTextarea({ value, onValueChange, elements, onKeyDown, onBlur, ...rest }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [at, setAt] = useState<{ start: number; query: string } | null>(null);
  const [pick, setPick] = useState(0);

  const q = at?.query.toLowerCase() ?? "";
  const items = at ? elements.filter((e) => e.name.toLowerCase().includes(q)).sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q))).slice(0, MAX_ITEMS) : [];
  const open = at !== null && items.length > 0;

  const sync = (el: HTMLTextAreaElement) => {
    const next = el.selectionStart === el.selectionEnd ? atQuery(el.value, el.selectionStart) : null;
    setAt(next);
    if (next?.query !== at?.query) setPick(0);
  };

  const insert = (el: FilmElement) => {
    const area = box.current;
    if (!at || !area) return;
    const caret = area.selectionStart;
    const after = value.slice(caret);
    const text = `${value.slice(0, at.start)}@${el.name}${/^\s/.test(after) ? "" : " "}${after}`;
    const pos = at.start + el.name.length + 2;
    onValueChange(text.slice(0, rest.maxLength ?? text.length));
    setAt(null);
    requestAnimationFrame(() => { area.focus(); area.selectionStart = area.selectionEnd = Math.min(pos, area.value.length); });
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open && !e.nativeEvent.isComposing) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setPick((p) => (p + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        insert(items[Math.min(pick, items.length - 1)]);
        return;
      }
      if (e.key === "Escape") {
        // Close the list only, not the popover around the field.
        e.preventDefault();
        e.stopPropagation();
        setAt(null);
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className={m.wrap}>
      <textarea
        {...rest}
        ref={box}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${pick}` : undefined}
        onChange={(e) => { onValueChange(e.target.value); sync(e.target); }}
        onKeyDown={keyDown}
        onKeyUp={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") sync(e.currentTarget); }}
        onClick={(e) => sync(e.currentTarget)}
        onBlur={(e) => { setAt(null); onBlur?.(e); }}
      />
      {open && (
        <ul id={listId} role="listbox" className={m.list} aria-label="องค์ประกอบ">
          {items.map((el, i) => (
            <li
              key={el.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === pick}
              className={m.item}
              // mousedown, not click: the textarea must keep focus (blur would close the list first).
              onMouseDown={(e) => { e.preventDefault(); insert(el); }}
              onMouseEnter={() => setPick(i)}
            >
              {el.imageUrl ? <img src={el.imageUrl} alt="" className={m.thumb} /> : <span className={m.thumb} aria-hidden />}
              <span className={m.name}>@{el.name}</span>
              <span className={m.kind}>{KIND_LABEL[el.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
