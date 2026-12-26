/** The body of an upload, or undefined once it's longer than `most`. Counts what arrives: the length a request claims can be wrong. */
export async function readUpTo(request: Request, most: number) {
  const parts: Uint8Array[] = [];
  let length = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      length += part.value.byteLength;
      if (length > most) {
        await reader.cancel();
        return undefined;
      }
      parts.push(part.value);
    }
  }
  return Buffer.concat(parts, length);
}
