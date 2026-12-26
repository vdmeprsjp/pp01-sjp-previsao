import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmt, parseNumberInput } from "@/lib/format";

interface NumberFieldProps {
  value: number | null | undefined;
  onCommit: (value: number | null) => Promise<unknown> | unknown;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  compact?: boolean;
}

type Status = "idle" | "saving" | "saved" | "error";

export function NumberField({
  value,
  onCommit,
  ariaLabel,
  placeholder = "—",
  className,
  inputClassName,
  disabled,
  compact,
}: NumberFieldProps) {
  const [text, setText] = useState(value === null || value === undefined ? "" : fmt(value));
  const [focused, setFocused] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (focused || dirty) return;
    setText(value === null || value === undefined ? "" : fmt(value));
  }, [value, focused, dirty]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  async function commit() {
    if (!dirty) {
      setText(value === null || value === undefined ? "" : fmt(value));
      return;
    }
    const parsed = parseNumberInput(text);
    const current = value === null || value === undefined ? null : Number(value);
    if (parsed === null && text.trim() !== "") {
      setStatus("error");
      setText(current === null ? "" : fmt(current));
      setDirty(false);
      return;
    }
    if (parsed !== null && current !== null && Math.abs(parsed - current) < 0.0005) {
      setDirty(false);
      setStatus("idle");
      return;
    }
    setStatus("saving");
    try {
      await onCommit(parsed);
      setStatus("saved");
      setDirty(false);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setStatus("idle"), 1600);
    } catch {
      setStatus("error");
      setText(current === null ? "" : fmt(current));
      setDirty(false);
    }
  }

  return (
    <div className={cn("relative flex items-center", className)}>
      <input
        ref={inputRef}
        aria-label={ariaLabel}
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={() => {
          setFocused(true);
          requestAnimationFrame(() => inputRef.current?.select());
        }}
        onChange={event => {
          setText(event.target.value.replace(/[^\d.,]/g, ""));
          setDirty(true);
          setStatus("idle");
        }}
        onBlur={() => {
          setFocused(false);
          void commit();
        }}
        onKeyDown={event => {
          if (event.key === "Enter") {
            event.preventDefault();
            inputRef.current?.blur();
          }
          if (event.key === "Escape") {
            setDirty(false);
            setText(value === null || value === undefined ? "" : fmt(value));
            inputRef.current?.blur();
          }
        }}
        className={cn(
          "num w-full rounded-lg border border-line bg-white text-right font-semibold text-ink transition",
          "placeholder:font-normal placeholder:text-ink-soft/50",
          "hover:border-navy/30 focus:border-green focus:outline-none focus:ring-2 focus:ring-green/25",
          compact ? "px-2 py-1.5 text-[13px]" : "px-2.5 py-2 text-sm",
          status === "error" && "border-destructive focus:border-destructive focus:ring-destructive/20",
          disabled && "bg-mist text-ink-soft",
          inputClassName
        )}
      />
      <span className="pointer-events-none absolute -right-0.5 -top-0.5">
        {status === "saving" && <Loader2 className="h-3 w-3 animate-spin text-ink-soft" />}
        {status === "saved" && <Check className="h-3 w-3 text-green-dark" />}
        {status === "error" && <AlertCircle className="h-3 w-3 text-destructive" />}
      </span>
    </div>
  );
}
