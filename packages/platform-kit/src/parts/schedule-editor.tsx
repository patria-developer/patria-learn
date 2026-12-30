"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { controlClasses } from "#lib/control-classes";
import { dateSaid, weekdays } from "#lib/dates";
import { useTypedEarly } from "#lib/early";
import { FieldContext } from "#lib/field-context";
import { addDay, dateProblem, ends, nextRange, rangeProblem, startAt, starts, type DifferentDay, type Schedule, type TimeRange } from "#lib/schedule";
import { cn } from "#lib/utils";
import { Button, IconButton } from "#parts/button";
import { Field } from "#parts/field";
import { SearchSelect, type SearchOption } from "#parts/search-select";
import { Select } from "#parts/select";

export type { DifferentDay, Schedule, TimeRange } from "#lib/schedule";

export type ScheduleEditorProps = {
  /** A range and a day keep their key for as long as they are on screen. */
  value: Schedule;
  onChange: (value: Schedule) => void;
  timeZones: SearchOption[];
  /** How long a session can be, in minutes. */
  lengths: number[];
  /** Today where the mentor is, such as "2027-01-14". An earlier day can't be added. */
  today: string;
  /** How many times of day the week can hold, and how many days can differ from it. */
  maxRanges: number;
  maxDays: number;
  /** A key for a new range or day. */
  newKey: () => string;
};

/** When a mentor has time: the time zone, how long a session is, the hours of each weekday, and the days that differ. */
export function ScheduleEditor({ value, onChange, timeZones, lengths, today, maxRanges, maxDays, newKey }: ScheduleEditorProps) {
  const root = useRef<HTMLDivElement>(null);
  /** Where the focus goes once the change is drawn: what was added, or the button beside what is gone. */
  const next = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (next.current === undefined) return;
    root.current?.querySelector<HTMLElement>(`[data-focus="${CSS.escape(next.current)}"] button`)?.focus();
    next.current = undefined;
  }, [value]);
  const change = (part: Partial<Schedule>, focus?: string) => {
    next.current = focus;
    onChange({ ...value, ...part });
  };

  const { week, days, minutes } = value;
  const weekFull = week.reduce((sum, ranges) => sum + ranges.length, 0) >= maxRanges;
  /** The hours of the nearest day before this one, or else of any day. */
  const like = (at: number) => [...week.slice(0, at).reverse(), ...week.slice(at)].find((ranges) => ranges.length)?.[0];
  const setWeek = (at: number) => (ranges: TimeRange[], focus?: string) => change({ week: week.map((old, index) => (index === at ? ranges : old)) }, focus);
  const setDay = (key: string) => (ranges: TimeRange[], focus?: string) => change({ days: days.map((day) => (day.key === key ? { ...day, ranges } : day)) }, focus);

  return (
    <div ref={root} className="@container flex min-w-0 flex-col gap-8">
      <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-5 @[36rem]:grid-cols-2">
        <Field label="Time zone" help="All hours here are in this time zone.">
          <SearchSelect options={timeZones} searchLabel="Find a time zone" value={value.timeZone} onValueChange={(timeZone) => change({ timeZone })} />
        </Field>
        <Field label="Length of a session">
          <Select options={lengths.map((length) => ({ value: String(length), label: `${length} minutes` }))} value={String(minutes)} onValueChange={(length) => change({ minutes: Number(length) })} />
        </Field>
      </div>

      <div className="min-w-0">
        <h2 className="text-card-title">Hours every week</h2>
        <ul className="mt-3 border-b">
          {week.map((ranges, at) => (
            <DayRow key={weekdays[at]} id={weekdays[at]!} name={weekdays[at]!} ranges={ranges} minutes={minutes} like={like(at)} full={weekFull} newKey={newKey} onChange={setWeek(at)} />
          ))}
        </ul>
        {weekFull && <p className="mt-2 text-meta text-muted-foreground">{`A week can hold at most ${maxRanges} ${maxRanges === 1 ? "time" : "times"}.`}</p>}
      </div>

      <div className="min-w-0">
        <h2 className="text-card-title">Days that differ</h2>
        <p className="mt-1 text-muted-foreground">On these days the hours above don't count. A day without hours is a day off.</p>
        {days.length > 0 && (
          <ul className="mt-3 border-b">
            {days.map((day) => (
              <DayRow key={day.key} id={day.key} name={dateSaid(day.date)} ranges={day.ranges} minutes={minutes} like={like(0)} newKey={newKey} onChange={setDay(day.key)}>
                <IconButton icon="delete" label={`Delete ${dateSaid(day.date)}`} size="sm" onClick={() => change({ days: days.filter((one) => one !== day) }, "add-day")} />
              </DayRow>
            ))}
          </ul>
        )}
        <AddDay
          days={days}
          today={today}
          full={days.length >= maxDays ? `At most ${maxDays} ${maxDays === 1 ? "day" : "days"} can differ.` : undefined}
          onAdd={(date) => {
            const key = newKey();
            change({ days: addDay(days, date, key) }, key);
          }}
        />
      </div>
    </div>
  );
}

type DayRowProps = {
  id: string;
  name: string;
  ranges: TimeRange[];
  minutes: number;
  /** What an empty day starts with. */
  like?: TimeRange;
  full?: boolean;
  newKey: () => string;
  /** The hours of this day, and where the focus goes. */
  onChange: (ranges: TimeRange[], focus?: string) => void;
  /** After "Add hours". */
  children?: ReactNode;
};

/** One day: its name, its hours below each other, and "Add hours". With little room the hours go under the name. */
function DayRow({ id, name, ranges, minutes, like, full, newKey, onChange, children }: DayRowProps) {
  const further = nextRange(ranges, "", like);
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 border-t py-3 @[42rem]:grid-cols-[13rem_minmax(0,1fr)_auto]">
      <h3 className="flex min-h-8 min-w-0 items-center text-ui font-semibold tracking-normal pointer-coarse:min-h-11 @[42rem]:min-h-[2.375rem]">{name}</h3>
      <div className="col-span-2 row-start-2 flex min-w-0 flex-col gap-2 @[42rem]:col-span-1 @[42rem]:col-start-2 @[42rem]:row-start-1">
        {ranges.length ? (
          ranges.map((range) => (
            <RangeRow
              key={range.key}
              day={name}
              range={range}
              problem={rangeProblem(ranges, range, minutes)}
              onChange={(changed) => onChange(ranges.map((one) => (one === range ? changed : one)))}
              onDelete={() => onChange(ranges.filter((one) => one !== range), id)}
            />
          ))
        ) : (
          <p className="flex items-center text-muted-foreground @[42rem]:min-h-[2.375rem]">Not available</p>
        )}
      </div>
      <div className="col-start-2 row-start-1 flex items-center gap-1 @[42rem]:col-start-3 @[42rem]:min-h-[2.375rem]">
        <span data-focus={id}>
          <Button
            size="sm"
            icon="plus"
            disabled={full || !further}
            onClick={() => {
              const key = newKey();
              onChange([...ranges, { ...further!, key }], key);
            }}
          >
            Add hours<span className="sr-only">{` on ${name}`}</span>
          </Button>
        </span>
        {children}
      </div>
    </li>
  );
}

/** From when until when. The ends offered are always after the start. */
function RangeRow({ day, range, problem, onChange, onDelete }: { day: string; range: TimeRange; problem?: string; onChange: (range: TimeRange) => void; onDelete: () => void }) {
  const id = useId();
  const said = `${day}, ${range.from} to ${range.to}`;
  const pick = (which: "from" | "to", label: string, times: string[], set: (time: string) => TimeRange) => (
    <div className="max-w-[7rem] min-w-[5.75rem] flex-1 whitespace-nowrap tabular-nums pointer-coarse:min-w-[6.25rem]">
      <span id={`${id}-${which}-label`} className="sr-only">
        {label}
      </span>
      <FieldContext value={{ controlId: `${id}-${which}`, labelId: `${id}-${which}-label`, describedBy: problem && `${id}-problem`, invalid: Boolean(problem) }}>
        <Select options={times.map((time) => ({ value: time, label: time }))} value={range[which]} onValueChange={(time) => onChange(set(time))} />
      </FieldContext>
    </div>
  );
  return (
    <div role="group" aria-label={said} data-focus={range.key} className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
        {pick("from", "From", starts(range), (from) => startAt(range, from))}
        <span aria-hidden="true">to</span>
        {pick("to", "Until", ends(range), (to) => ({ ...range, to }))}
        <IconButton icon="delete" label={`Delete ${said}`} size="sm" onClick={onDelete} />
      </div>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="mt-1 text-meta font-semibold text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Not a form: the page may be one. Enter adds too. */
function AddDay({ days, today, full, onAdd }: { days: DifferentDay[]; today: string; full?: string; onAdd: (date: string) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [date, setDate] = useState("");
  const [problem, setProblem] = useState<string>();
  useTypedEarly(id, date, setDate);

  function add() {
    if (full) return;
    const wrong = dateProblem(days, date, today);
    setProblem(wrong);
    if (wrong) return input.current?.focus();
    onAdd(date);
    setDate("");
  }

  return (
    <div className="mt-4 flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-ui font-semibold">
        A day that differs
      </label>
      <div className="flex min-w-0 flex-wrap gap-2">
        <div className="min-w-0 basis-[12rem]">
          <input
            ref={input}
            id={id}
            type="date"
            value={date}
            min={today}
            readOnly={Boolean(full)}
            autoComplete="off"
            aria-describedby={problem ? `${id}-problem` : full ? `${id}-full` : undefined}
            aria-invalid={Boolean(problem) || undefined}
            onChange={(event) => {
              setDate(event.target.value);
              setProblem(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              add();
            }}
            className={cn(controlClasses, "h-[2.375rem] px-3 read-only:bg-muted")}
          />
        </div>
        <span data-focus="add-day">
          <Button icon="plus" disabled={Boolean(full)} onClick={add}>
            Add day
          </Button>
        </span>
      </div>
      {problem && (
        <p id={`${id}-problem`} role="alert" className="text-meta font-semibold text-destructive">
          {problem}
        </p>
      )}
      {full && (
        <p id={`${id}-full`} className="text-meta text-muted-foreground">
          {full}
        </p>
      )}
    </div>
  );
}
