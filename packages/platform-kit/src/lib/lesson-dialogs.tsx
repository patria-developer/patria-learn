"use client";

/** What the lesson editor asks for: a link, a video, a picture and its words, a card that leads to another site. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "#parts/button";
import { Field } from "#parts/field";
import { Input } from "#parts/input";
import { referenceKinds, type Reference, type ReferenceKind } from "#parts/lesson-reference";
import { Select } from "#parts/select";
import { Textarea } from "#parts/textarea";

export type UploadedImage = { id: string; width: number; height: number };

function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        // A dialog opens outside the page's own form, but React still hands its events up to it.
        event.stopPropagation();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

function Buttons({ onCancel, confirm, busy, extra }: { onCancel: () => void; confirm: string; busy?: boolean; extra?: ReactNode }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2">
      {extra && <span className="mr-auto">{extra}</span>}
      <Button onClick={onCancel}>Cancel</Button>
      <Button type="submit" variant="primary" loading={busy}>
        {confirm}
      </Button>
    </div>
  );
}

export type LinkFormProps = {
  /** The link that is there now. */
  href?: string;
  /** The words that become the link. Left out when the typed address becomes the words. */
  words?: string;
  namesAnotherSite?: (words: string, href: string) => boolean;
  /** The address to lead to, or undefined when it can't be one. */
  read: (address: string) => string | undefined;
  onDone: (href: string, typed: string) => void;
  onRemove: () => void;
  onCancel: () => void;
};

export function LinkForm({ href, words, namesAnotherSite, read, onDone, onRemove, onCancel }: LinkFormProps) {
  const [address, setAddress] = useState(href ?? "");
  const [wrong, setWrong] = useState(false);
  /** The address the author was told about, and may add all the same. */
  const [told, setTold] = useState<string>();
  const warned = told !== undefined && told === read(address);
  return (
    <Form
      onSubmit={() => {
        const found = read(address);
        if (!found) setWrong(true);
        else if (found !== told && (words ?? address.trim()).split("\n").some((line) => namesAnotherSite?.(line, found))) setTold(found);
        else onDone(found, address.trim());
      }}
    >
      <Field label="Link address" error={wrong ? "Use a web address, such as https://example.com, or an email address after mailto:." : undefined}>
        <Input autoFocus autoComplete="off" value={address} onValueChange={setAddress} placeholder="https://" />
      </Field>
      {warned && (
        <p role="alert" className="text-ui font-semibold">
          Readers will see these words without the link, because they name another site.
        </p>
      )}
      <Buttons onCancel={onCancel} confirm={`${href ? "Change link" : "Add link"}${warned ? " anyway" : ""}`} extra={href ? <Button variant="ghost" onClick={onRemove}>Remove link</Button> : undefined} />
    </Form>
  );
}

export type VideoFormProps = {
  /** The video in a YouTube address, or undefined. */
  read: (address: string) => string | undefined;
  /** The web address in what was typed, or undefined. */
  readAddress: (typed: string) => string | undefined;
  onDone: (videoId: string) => void;
  /** Only a YouTube video plays in a lesson. Any other address can still go in, as a reference that leads to it. */
  onElsewhere: (url: string) => void;
  onCancel: () => void;
};

export function VideoForm({ read, readAddress, onDone, onElsewhere, onCancel }: VideoFormProps) {
  const [address, setAddress] = useState("");
  const [wrong, setWrong] = useState(false);
  const elsewhere = wrong && !read(address.trim()) ? readAddress(address) : undefined;
  return (
    <Form
      onSubmit={() => {
        const found = read(address.trim());
        if (found) onDone(found);
        else setWrong(true);
      }}
    >
      <Field label="YouTube link" error={wrong ? "That isn't a YouTube video link. Copy the address of one video and paste it here." : undefined}>
        <Input autoFocus autoComplete="off" value={address} onValueChange={setAddress} placeholder="https://youtu.be/…" />
      </Field>
      {elsewhere && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-ui">Only single YouTube videos play inside a lesson. This address can go in as a reference: a card that leads to it.</p>
          <Button size="sm" onClick={() => onElsewhere(elsewhere)}>
            Add a reference instead
          </Button>
        </div>
      )}
      <Buttons onCancel={onCancel} confirm="Add video" />
    </Form>
  );
}

export type ReferenceFormProps = {
  /** What is filled in when the dialog opens. With an address and no kind, the author has to pick one. */
  start?: Partial<Reference>;
  /** The reference is there already, and is being changed. */
  editing?: boolean;
  /** The most letters of each. */
  max: { title: number; description: number };
  /** The web address in what was typed, or undefined. */
  readAddress: (typed: string) => string | undefined;
  /** The reference as it may be saved, or undefined when its words hold the address of another site. */
  referenceOf: (card: unknown) => Reference | undefined;
  onDone: (card: Reference) => void;
  onCancel: () => void;
};

const kinds = Object.entries(referenceKinds).map(([value, { name }]) => ({ value, label: name }));
const otherSite = "These words hold the address of another site. Change them, or the web address.";

export function ReferenceForm({ start, editing, max, readAddress, referenceOf, onDone, onCancel }: ReferenceFormProps) {
  const [address, setAddress] = useState(start?.url ?? "");
  const [title, setTitle] = useState(start?.title ?? "");
  const [kind, setKind] = useState<ReferenceKind | null>(start ? (start.kind ?? null) : "article");
  const [description, setDescription] = useState(start?.description ?? "");
  const [wrong, setWrong] = useState<{ address?: string; title?: string; kind?: string; description?: string }>({});

  function submit() {
    const url = readAddress(address);
    const card = { url, title, description, kind: kind ?? "article" };
    // Without its words an address that is refused is refused for itself.
    const found = {
      address: url && referenceOf({ ...card, title: "", description: "" }) ? undefined : "Use a web address, such as https://example.com.",
      title: title.trim() ? undefined : "Give the reference a title. Readers press it to go there.",
      kind: kind ? undefined : "Choose what it is. Readers see it on the card.",
      description: undefined as string | undefined,
    };
    if (!found.address) {
      if (!found.title && !referenceOf({ ...card, description: "" })) found.title = otherSite;
      if (!referenceOf({ ...card, title: "" })) found.description = otherSite;
    }
    setWrong(found);
    const done = referenceOf(card);
    if (done && !Object.values(found).some(Boolean)) onDone(done);
  }

  return (
    <Form onSubmit={submit}>
      <Field label="Web address" error={wrong.address}>
        <Input autoFocus={!start?.url || editing} autoComplete="off" value={address} onValueChange={setAddress} placeholder="https://" />
      </Field>
      <Field label="Title" error={wrong.title}>
        <Input autoFocus={Boolean(start?.url) && !editing} autoComplete="off" value={title} onValueChange={setTitle} maxLength={max.title} />
      </Field>
      <Field label="What it is" error={wrong.kind}>
        <Select options={kinds} value={kind} onValueChange={(next) => setKind(next as ReferenceKind)} />
      </Field>
      <Field label="Description" help="Optional. Why it's worth opening." error={wrong.description}>
        <Textarea oneLine rows={2} value={description} onValueChange={setDescription} maxLength={max.description} />
      </Field>
      <Buttons onCancel={onCancel} confirm={editing ? "Change reference" : "Add reference"} />
    </Form>
  );
}

export type ImageFormProps = {
  /** A picture that was dropped or pasted. */
  file?: File;
  /** Something the author should know about what was dropped or pasted. */
  note?: string;
  /** The words of the picture that is being changed. There's no file to pick then. */
  editing?: { alt: string; caption: string };
  /** The most letters a caption can have. */
  maxCaption: number;
  onUpload: (file: File) => Promise<UploadedImage | { problem: string }>;
  /** False once the dialog was closed, so a picture that arrives later goes nowhere. */
  stillOpen: () => boolean;
  onDone: (alt: string, caption: string, image?: UploadedImage) => void;
  onCancel: () => void;
};

const needed = 'Describe the picture, or tick "Only decoration".';

export function ImageForm({ file: given, note, editing, maxCaption, onUpload, stillOpen, onDone, onCancel }: ImageFormProps) {
  const [file, setFile] = useState(given);
  const [alt, setAlt] = useState(editing?.alt ?? "");
  const [decoration, setDecoration] = useState(editing ? editing.alt === "" : false);
  const [caption, setCaption] = useState(editing?.caption ?? "");
  const [missing, setMissing] = useState<{ file?: boolean; alt?: boolean }>({});
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) return;
    const address = URL.createObjectURL(file);
    setPreview(address);
    return () => URL.revokeObjectURL(address);
  }, [file]);

  async function submit() {
    if (uploading) return;
    const without = { file: !editing && !file, alt: !decoration && !alt.trim() };
    setMissing(without);
    if (without.file || without.alt) return;
    const words = decoration ? "" : alt.trim();
    const line = caption.replace(/\s+/g, " ").trim();
    if (editing) return onDone(words, line);
    setUploading(true);
    setProblem(undefined);
    let answer: UploadedImage | { problem: string };
    try {
      answer = await onUpload(file!);
    } catch {
      answer = { problem: "The picture couldn't be uploaded. Check your connection and try again." };
    }
    if (!stillOpen()) return;
    setUploading(false);
    if ("problem" in answer) setProblem(answer.problem);
    else onDone(words, line, answer);
  }

  return (
    <Form onSubmit={submit}>
      {note && <p role="status" className="text-ui font-semibold">{note}</p>}
      {!editing && (
        <div className="flex flex-col items-start gap-2">
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label="Picture file"
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              if (!picked) return;
              setFile(picked);
              setProblem(undefined);
              setMissing({});
            }}
          />
          {preview && <img src={preview} alt="" className="max-h-40 max-w-full rounded-lg border" />}
          {file && <p className="max-w-full text-ui break-all text-muted-foreground">{file.name}</p>}
          <Button disabled={uploading} onClick={() => picker.current?.click()}>
            {file ? "Choose another picture" : "Choose a picture"}
          </Button>
          {missing.file && <p role="alert" className="text-meta font-semibold text-destructive">Choose a picture first.</p>}
        </div>
      )}
      <Field label="Describe the picture" help="Read out to people who can't see it." error={missing.alt ? needed : undefined}>
        <Input autoFocus={Boolean(given || editing)} autoComplete="off" value={decoration ? "" : alt} onValueChange={setAlt} disabled={decoration} maxLength={500} />
      </Field>
      <label className="flex cursor-pointer items-center gap-2.5 text-ui pointer-coarse:min-h-11">
        <input
          type="checkbox"
          checked={decoration}
          onChange={(event) => {
            setDecoration(event.target.checked);
            setMissing((now) => ({ ...now, alt: false }));
          }}
          className="size-[18px] shrink-0 accent-primary"
        />
        Only decoration
      </label>
      <Field label="Caption" help="Optional. Shown under the picture, to everyone.">
        <Input autoComplete="off" value={caption} onValueChange={setCaption} maxLength={maxCaption} />
      </Field>
      <p role="status" className="text-ui font-semibold empty:hidden">{uploading ? "Uploading the picture…" : ""}</p>
      {problem && <p role="alert" className="text-ui font-semibold text-destructive">{problem}</p>}
      <Buttons onCancel={onCancel} confirm={editing ? "Change description and caption" : "Add picture"} busy={uploading} />
    </Form>
  );
}
