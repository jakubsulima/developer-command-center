import { describe, expect, it } from "vitest";
import { emptyState } from "../data/empty";
import { inboxReturnDates, inboxReturnTime, releaseDueInboxItems, tomorrowAtLocalTime } from "./inbox";

describe("Inbox lifecycle", () => {
  it("uses the Workspace day and offset across DST changes", () => {
    expect(tomorrowAtLocalTime(new Date("2026-03-28T22:00:00Z"), "Europe/Warsaw")).toBe("2026-03-29T07:00:00.000Z");
    expect(tomorrowAtLocalTime(new Date("2026-10-23T22:00:00Z"), "Europe/Warsaw")).toBe("2026-10-25T08:00:00.000Z");
    expect(tomorrowAtLocalTime(new Date("2026-08-05T22:00:00Z"), "America/Los_Angeles")).toBe("2026-08-06T16:00:00.000Z");
  });

  it("releases a due item in place exactly once", () => {
    const state = { ...emptyState, inbox: [{ id: "one", kind: "text" as const, content: "x", status: "snoozed" as const, createdAt: "2026-08-01T00:00:00Z", snoozedUntil: "2026-08-05T07:00:00Z" }] };
    const released = releaseDueInboxItems(state, new Date("2026-08-05T07:00:00Z"));
    expect(released.inbox).toEqual([{ id: "one", kind: "text", content: "x", status: "unprocessed", createdAt: "2026-08-01T00:00:00Z", snoozedUntil: undefined }]);
    expect(releaseDueInboxItems(released, new Date("2026-08-05T08:00:00Z"))).toBe(released);
  });
});

it("deduplicates Sunday and Monday shortcuts and respects the Workspace year boundary", () => {
  expect(inboxReturnDates("2026-12-27")).toEqual(["2026-12-28", "2027-01-03"]);
  expect(inboxReturnDates("2026-12-28")).toEqual(["2026-12-29", "2027-01-04"]);
  expect(inboxReturnDates("2026-12-31")).toEqual(["2027-01-01", "2027-01-04", "2027-01-07"]);
  expect(tomorrowAtLocalTime(new Date("2026-12-30T12:00Z"), "Pacific/Kiritimati")).toBe("2026-12-31T19:00:00.000Z");
  expect(inboxReturnTime("2027-01-01", "Europe/Warsaw")).toBe("2027-01-01T08:00:00.000Z");
});
