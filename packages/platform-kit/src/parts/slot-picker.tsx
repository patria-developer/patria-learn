"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { datesOf, monthOf, monthSaid, monthsBetween } from "#lib/calendar";
import { dateSaid, weekdayOf, weekdays } from "#lib/dates";
import { Icon } from "#lib/icons";
import { cn } from "#lib/utils";
import { IconButton } from "#parts/button";
import { StateMessage } from "#parts/state-message";

export type Slot = {
  /** What tells it from every other one, such as the moment it starts. */
  value: string;
  /** Such as "19:00". */
  from: string;
  to: string;
};
/** A date, such as "2027-01-14", and its free times in order. */
export type SlotDay = { date: string; slots: Slot[] };

export type SlotPickerProps = {
  /** Only the days with a free time, in order. Dates and times are those of `zone`. */
  days: SlotDay[];
  /** The time zone in words, such as "Jakarta (UTC+7)". It is always on screen. */
  zone: string;
  value: string | null;
  onValueChange: (value: string) => void;
  /** While the choice is being sent. */
  disabled?: boolean;
  /** What to do instead when there is no free time, such as a link to other mentors. */
  none?: ReactNode;
};

/** A choice that is a day or a time. The chosen one is filled, and underlined where colors are taken away. */
const choice =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border-2 border-secondary bg-secondary font-semibold text-secondary-foreground tabular-nums select-none hover:border-primary data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50 pointer-coarse:min-h-11 forced-colors:data-checked:underline";

/**
 * A free time for a session: first the day, in a calendar, then the time. The first day with a free time is open from
 * the start, and no time is picked. Both are one stop for the Tab key, and the arrow keys go through what is free.
 */
export function SlotPicker({ days, zone, value, onValueChange, disabled, none }: SlotPickerProps) {
  const id = useId();
  const [opened, setOpened] = useState<string>();
  const [turned, setTurned] = useState<string>();
  const turners = useRef<HTMLDivElement>(null);
  const picked = days.flatMap((day) => day.slots.filter((slot) => slot.value === value).map((slot) => ({ day, slot })))[0];
  // The free times can change while someone looks at them, so what was opened may be gone.
  const day = days.find(({ date }) => date === opened) ?? picked?.day ?? days[0];
  const months = day ? monthsBetween(days[0]!.date, days.at(-1)!.date) : [];
  const month = months.find((one) => one === turned) ?? monthOf(day?.date ?? "");
  const at = months.indexOf(month);

  // At the last month the pressed button goes off, and would take the focus with it. So the other one gets it.
  useLayoutEffect(() => {
    const pressed = document.activeElement;
    if (!(pressed instanceof HTMLButtonElement) || !pressed.disabled || !turners.current?.contains(pressed)) return;
    turners.current.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [turned]);

  if (!day) return <StateMessage kind="empty" headingLevel={3} title="No free times" description="Nothing can be booked in the coming days. Look again later." action={none} />;

  const dates = datesOf(month);
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <p>
        All times are in <span className="font-semibold">{zone}</span>.
      </p>
      <div className="grid min-w-0 grid-cols-1 items-start gap-x-10 gap-y-6 @[40rem]:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex max-w-[24rem] min-w-0 flex-col gap-2">
          <div ref={turners} className="flex min-w-0 items-center justify-between gap-2">
            <IconButton icon="arrow-left" label="Earlier month" disabled={at <= 0} onClick={() => setTurned(months[at - 1])} />
            <p id={`${id}-month`} aria-live="polite" className="text-center font-extrabold">
              {monthSaid(month)}
            </p>
            <IconButton icon="arrow-right" label="Later month" disabled={at >= months.length - 1} onClick={() => setTurned(months[at + 1])} />
          </div>
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-meta text-muted-foreground">
            {weekdays.map((name) => (
              <span key={name}>{name.slice(0, 2)}</span>
            ))}
          </div>
          <RadioGroup aria-label={`Day in ${monthSaid(month)}`} value={monthOf(day.date) === month ? day.date : null} onValueChange={(next) => setOpened(String(next))} disabled={disabled} className="grid grid-cols-7 gap-1">
            {dates.map((date, index) => {
              const free = days.find((one) => one.date === date)?.slots.length;
              return (
                // The first of the month stands under its weekday, and the others follow.
                <div key={date} style={index ? undefined : { gridColumnStart: weekdayOf(date) + 1 }} className="relative flex min-w-0">
                  {free ? (
                    <Radio.Root value={date} aria-label={`${dateSaid(date)}, ${free === 1 ? "1 free time" : `${free} free times`}`} className={cn(choice, "min-h-10 w-full")}>
                      {index + 1}
                    </Radio.Root>
                  ) : (
                    <span aria-hidden="true" className="flex min-h-10 w-full items-center justify-center text-muted-foreground tabular-nums pointer-coarse:min-h-11">
                      {index + 1}
                    </span>
                  )}
                </div>
              );
            })}
          </RadioGroup>
          {!days.some(({ date }) => monthOf(date) === month) && <p className="text-muted-foreground">{`No free times in ${monthSaid(month)}.`}</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p id={`${id}-day`} className="font-extrabold">
            {dateSaid(day.date)}
          </p>
          <RadioGroup key={day.date} aria-labelledby={`${id}-day`} value={value} onValueChange={(next) => onValueChange(String(next))} disabled={disabled} className="grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
            {day.slots.map((slot) => (
              <div key={slot.value} className="relative flex min-w-0">
                <Radio.Root value={slot.value} aria-label={`${slot.from} to ${slot.to}`} className={cn(choice, "min-h-10 w-full px-2")}>
                  {slot === picked?.slot && <Icon name="check" />}
                  {slot.from}
                </Radio.Root>
              </div>
            ))}
          </RadioGroup>
        </div>
      </div>
      <p role="status">
        {picked ? (
          <>
            You picked{" "}
            <span className="font-semibold">
              {dateSaid(picked.day.date)}, {picked.slot.from} to {picked.slot.to}
            </span>
            .
          </>
        ) : (
          "Pick a time."
        )}
      </p>
    </div>
  );
}
