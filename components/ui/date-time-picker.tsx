"use client";

import { DayPicker } from "@daypicker/react";
import { CalendarDays, Clock3, Minus, Plus } from "lucide-react";

function localValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Calendar and minute-precise time controls keep the existing local-wall-time validation boundary. */
export function DateTimePicker({
  value,
  onChange,
  timezone,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  timezone: string;
  error?: string | null;
}) {
  const selected = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    ? new Date(value)
    : undefined;
  const validDate =
    selected && Number.isFinite(selected.getTime()) ? selected : undefined;

  function chooseDay(date: Date | undefined) {
    if (!date) return;
    const next = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      validDate?.getHours() ?? 12,
      validDate?.getMinutes() ?? 0,
    );
    onChange(localValue(next));
  }

  function adjust(unit: "hour" | "minute", amount: number) {
    if (!validDate) return;
    const next = new Date(validDate);
    if (unit === "hour") next.setHours(next.getHours() + amount);
    else next.setMinutes(next.getMinutes() + amount);
    onChange(localValue(next));
  }

  return (
    <div
      className="mt-2 rounded-control border border-control-border bg-surface-elevated p-3 sm:p-5"
      aria-invalid={!!error}>
      <p className="flex items-center gap-2 font-bold">
        <CalendarDays size={18} aria-hidden="true" />
        Choose a closing date
      </p>
      <div className="mt-3 max-w-full overflow-x-auto">
        <DayPicker
          mode="single"
          selected={validDate}
          onSelect={chooseDay}
          disabled={{ before: new Date(new Date().setHours(0, 0, 0, 0)) }}
          captionLayout="label"
          aria-label="Closing date"
          className="tiebreak-calendar"
        />
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <p className="flex items-center gap-2 font-bold">
          <Clock3 size={18} aria-hidden="true" />
          Closing time{" "}
          <span className="font-normal text-muted">({timezone})</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {(["hour", "minute"] as const).map((unit) => (
            <div
              key={unit}
              className="flex items-center gap-1 rounded-control border border-control-border bg-surface px-1 py-1">
              <button
                type="button"
                aria-label={`Earlier ${unit}`}
                disabled={!validDate}
                onClick={() => adjust(unit, -1)}
                className="flex size-11 items-center justify-center rounded-control hover:bg-surface-elevated disabled:opacity-40">
                <Minus size={18} aria-hidden="true" />
              </button>
              <span
                className="min-w-10 text-center font-bold tabular-nums"
                aria-label={unit}>
                {validDate
                  ? String(
                      unit === "hour"
                        ? validDate.getHours()
                        : validDate.getMinutes(),
                    ).padStart(2, "0")
                  : "--"}
              </span>
              <button
                type="button"
                aria-label={`Later ${unit}`}
                disabled={!validDate}
                onClick={() => adjust(unit, 1)}
                className="flex size-11 items-center justify-center rounded-control hover:bg-surface-elevated disabled:opacity-40">
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!validDate}
            onClick={() => adjust("minute", -15)}
            className="min-h-11 rounded-control border border-control-border px-3 font-bold disabled:opacity-40">
            −15 minutes
          </button>
          <button
            type="button"
            disabled={!validDate}
            onClick={() => adjust("minute", 15)}
            className="min-h-11 rounded-control border border-control-border px-3 font-bold disabled:opacity-40">
            +15 minutes
          </button>
        </div>
        <p className="mt-2 text-sm text-muted">
          Choose a date, then adjust hours and minutes. Times use a 24-hour
          clock.
        </p>
      </div>
    </div>
  );
}
