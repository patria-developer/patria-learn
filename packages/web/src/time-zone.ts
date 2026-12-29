/** Time zones. We store the IANA name, such as "Asia/Jakarta", and a page shows the city and how far it is from UTC. */

/** The name as the time zone database writes it, or undefined when there is no such zone. "+07:00" is an offset and no zone. */
export function knownZone(name: string) {
  if (!/^[a-z]/i.test(name)) return undefined;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: name }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** "Jakarta (UTC+7)". The clocks may change there, so it is what holds at `now`. */
export function zoneName(zone: string, now = new Date()) {
  const offset = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(now).find(({ type }) => type === "timeZoneName")!.value.replace("GMT", "UTC");
  const city = zone.split("/").at(-1)!.replaceAll("_", " ");
  return city === "UTC" ? city : `${city} (${offset})`;
}

/** Every zone to pick from, by the name of its city, and `own` when it isn't one of those. */
export function zoneChoices(own?: string, now = new Date()) {
  const zones = new Set(["UTC", ...Intl.supportedValuesOf("timeZone").filter((zone) => !zone.startsWith("Etc/")), ...(own ? [own] : [])]);
  return [...zones].map((zone) => ({ value: zone, label: zoneName(zone, now) })).sort((a, b) => a.label.localeCompare(b.label, "en"));
}
