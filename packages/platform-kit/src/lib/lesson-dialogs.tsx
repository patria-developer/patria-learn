"use client";

/** What the lesson editor asks for: a link, a video, a picture and its words. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "#parts/button";
import { Field } from "#parts/field";
import { Input } from "#parts/input";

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

export function VideoForm({ read, onDone, onCancel }: { read: (address: string) => string | undefined; onDone: (videoId: string) => void; onCancel: () => void }) {
  const [address, setAddress] = useState("");
  const [wrong, setWrong] = useState(false);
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
      <Buttons onCancel={onCancel} confirm="Add video" />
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
