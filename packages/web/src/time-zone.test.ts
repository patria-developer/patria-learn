import { expect, test } from "vitest";
import { knownZone, zoneChoices, zoneName } from "./time-zone";

const [winter, summer] = [new Date("2026-12-01T00:00Z"), new Date("2027-07-01T00:00Z")];

test("a zone goes by its name in the time zone database, and nothing else is one", () => {
  expect(["Asia/Jakarta", "asia/jakarta", "America/New_York", "UTC"].map(knownZone)).toEqual(["Asia/Jakarta", "Asia/Jakarta", "America/New_York", "UTC"]);
  for (const no of ["", " ", "+07:00", "-0300", "Jakarta", "Asia/Nowhere", "Asia/Jakarta; drop"]) expect(knownZone(no), no).toBeUndefined();
});

test("a page names the city and how far it is from UTC, as the clocks stand", () => {
  expect(["Asia/Jakarta", "Asia/Kathmandu", "America/New_York", "UTC"].map((zone) => zoneName(zone, winter))).toEqual(["Jakarta (UTC+7)", "Kathmandu (UTC+5:45)", "New York (UTC-5)", "UTC"]);
  expect(zoneName("Europe/London", winter)).toMatch(/^London \(UTC(\+0)?\)$/);
  expect(zoneName("Europe/London", summer)).toBe("London (UTC+1)");
});

test("the zones to pick from have each city once, in order, and keep the one that was picked before", () => {
  const all = zoneChoices(undefined, winter);
  const labels = all.map(({ label }) => label);
  expect(labels).toContain("Jakarta (UTC+7)");
  expect(labels).toContain("UTC");
  expect(new Set(labels).size).toBe(labels.length);
  expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "en")));
  for (const { value } of all) expect(knownZone(value), value).toBeDefined();
  expect(zoneChoices("Etc/GMT+5", winter).length).toBe(all.length + 1);
  expect(zoneChoices("Asia/Jakarta", winter)).toEqual(all);
});
