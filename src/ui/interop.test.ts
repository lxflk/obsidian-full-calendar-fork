import { OFCEvent } from "../types";
import { toEventInput } from "./interop";

describe("toEventInput", () => {
    it("keeps simple weekly recurring events on FullCalendar's native recurrence fields", () => {
        const event = toEventInput("event-id", {
            title: "Weekly sync",
            allDay: true,
            type: "recurring",
            daysOfWeek: ["M"],
            repeatEvery: 1,
            repeatUnit: "week",
            startRecur: "2023-01-05",
        } as OFCEvent) as any;

        expect(event.rrule).toBeUndefined();
        expect(event.daysOfWeek).toEqual([1]);
        expect(event.extendedProps).toMatchObject({
            repeatEvery: 1,
            repeatUnit: "week",
        });
    });

    it("uses rrule for recurring events with a custom interval", () => {
        const event = toEventInput("event-id", {
            title: "Fortnightly sync",
            allDay: false,
            startTime: "09:00",
            endTime: "10:30",
            type: "recurring",
            daysOfWeek: ["M", "R"],
            repeatEvery: 2,
            repeatUnit: "week",
            startRecur: "2023-01-05",
        } as OFCEvent) as any;

        expect(event.rrule).toContain("FREQ=WEEKLY");
        expect(event.rrule).toContain("INTERVAL=2");
        expect(event.rrule).toContain("BYDAY=MO,TH");
        expect(event.duration).toBe("01:30");
        expect(event.extendedProps).toMatchObject({
            daysOfWeek: [1, 4],
            repeatEvery: 2,
            repeatUnit: "week",
        });
    });

    it("uses the start date as the anchor for monthly recurring events", () => {
        const event = toEventInput("event-id", {
            title: "Monthly review",
            allDay: true,
            type: "recurring",
            repeatEvery: 1,
            repeatUnit: "month",
            startRecur: "2023-01-05",
        } as OFCEvent) as any;

        expect(event.rrule).toMatchObject({
            freq: "monthly",
            interval: 1,
            dtstart: "2023-01-05",
        });
        expect(event.rrule.byweekday).toBeUndefined();
        expect(event.extendedProps).toMatchObject({
            repeatEvery: 1,
            repeatUnit: "month",
        });
    });

    it("uses floating date-only rrule values for all-day custom weekly recurrences", () => {
        const event = toEventInput("event-id", {
            title: "Fortnightly all-day sync",
            allDay: true,
            type: "recurring",
            daysOfWeek: ["M", "R", "S"],
            repeatEvery: 2,
            repeatUnit: "week",
            startRecur: "2026-05-04",
            endRecur: "2026-05-30",
        } as OFCEvent) as any;

        expect(event.rrule).toEqual({
            freq: "weekly",
            interval: 2,
            dtstart: "2026-05-04",
            until: "2026-05-29",
            byweekday: ["MO", "TH", "SA"],
        });
    });

    it("does not render custom intervals without a start date anchor", () => {
        const event = toEventInput("event-id", {
            title: "Every other week",
            allDay: true,
            type: "recurring",
            daysOfWeek: ["M"],
            repeatEvery: 2,
            repeatUnit: "week",
        } as OFCEvent);

        expect(event).toBeNull();
    });
});
