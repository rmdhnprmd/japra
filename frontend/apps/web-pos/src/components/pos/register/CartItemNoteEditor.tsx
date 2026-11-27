"use client";

import { usePosMessages } from "@/components/pos/usePosLocale";
import { Check, MessageSquarePlus, Pencil, X } from "lucide-react";
import { useState } from "react";

interface CartItemNoteEditorProps {
  note: string | null | undefined;
  productName: string;
  onSave: (note: string) => void;
}

export function CartItemNoteEditor({ note, productName, onSave }: CartItemNoteEditorProps) {
  const m = usePosMessages();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(draft.trim());
          setEditing(false);
        }}
        className="mt-1.5 flex items-center gap-1"
      >
        <input
          type="text"
          autoFocus
          maxLength={160}
          aria-label={`Catatan untuk ${productName}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={m.pos.register.itemNotePlaceholder}
          className="min-w-0 flex-1 rounded-full border border-accent-border bg-surface px-2.5 py-1 text-[11px] text-ink placeholder:text-muted/75 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Simpan catatan"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-contrast text-contrast-ink transition hover:bg-contrast-hover"
        >
          <Check className="size-3" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Hapus atau batal catatan"
          onClick={() => {
            if (draft) {
              setDraft("");
              onSave("");
            }
            setEditing(false);
          }}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface-2 text-muted transition hover:text-danger"
        >
          <X className="size-3" aria-hidden />
        </button>
      </form>
    );
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {note ? (
        <p className="max-w-full truncate text-[11px] italic text-accent-text">
          &ldquo;{note}&rdquo;
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => {
          setDraft(note ?? "");
          setEditing(true);
        }}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted transition hover:border-line-strong hover:text-ink"
      >
        {note ? <Pencil className="size-2.5" aria-hidden /> : <MessageSquarePlus className="size-2.5" aria-hidden />}
        <span>{note ? m.pos.register.itemNoteEdit : m.pos.register.itemNoteAdd}</span>
      </button>
    </div>
  );
}
