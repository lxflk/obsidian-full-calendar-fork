import { EventApi, EventInput } from "@fullcalendar/core";
import { DayOfWeek, OFCEvent, RecurrenceUnit } from "../types";

import { DateTime, Duration } from "luxon";
import { Options, RRule, Weekday, rrulestr } from "rrule";

/*
 * Functions for converting between the types used by the FullCalendar view plugin and types used internally by Obsidian Full Calendar.
 */

const parseTime = (time: string): Duration | null => {
    let parsed = DateTime.fromFormat(time, "h:mm a");
    if (parsed.invalidReason) {
        parsed = DateTime.fromFormat(time, "HH:mm");
    }
    if (parsed.invalidReason) {
        parsed = DateTime.fromFormat(time, "HH:mm:ss");
    }

    if (parsed.invalidReason) {
        console.error(
            `FC: Error parsing time string '${time}': ${parsed.invalidReason}'`
        );
        return null;
    }

    return Duration.fromISOTime(
        parsed.toISOTime({
            includeOffset: false,
            includePrefix: false,
        })
    );
};

const normalizeTimeString = (time: string): string | null => {
    const parsed = parseTime(time);
    if (!parsed) {
        return null;
    }
    return parsed.toISOTime({
        suppressMilliseconds: true,
        includePrefix: false,
        suppressSeconds: true,
    });
};

const add = (date: DateTime, time: Duration): DateTime => {
    let hours = time.hours;
    let minutes = time.minutes;
    return date.set({ hour: hours, minute: minutes });
};

const getTime = (date: Date): string =>
    DateTime.fromJSDate(date).toISOTime({
        suppressMilliseconds: true,
        includeOffset: false,
        suppressSeconds: true,
    });

const getDate = (date: Date): string => DateTime.fromJSDate(date).toISODate();

const combineDateTimeStrings = (date: string, time: string): string | null => {
    const parsedDate = DateTime.fromISO(date);
    if (parsedDate.invalidReason) {
        console.error(
            `FC: Error parsing time string '${date}': ${parsedDate.invalidReason}`
        );
        return null;
    }

    const parsedTime = parseTime(time);
    if (!parsedTime) {
        return null;
    }

    return add(parsedDate, parsedTime).toISO({
        includeOffset: false,
        suppressMilliseconds: true,
    });
};

const DAYS: DayOfWeek[] = ["U", "M", "T", "W", "R", "F", "S"];
const DEFAULT_REPEAT_EVERY = 1;
const DEFAULT_REPEAT_UNIT: RecurrenceUnit = "week";
const RRULE_FREQUENCIES: Record<RecurrenceUnit, Options["freq"]> = {
    day: RRule.DAILY,
    week: RRule.WEEKLY,
    month: RRule.MONTHLY,
    year: RRule.YEARLY,
};
const RRULE_FREQUENCY_NAMES: Record<RecurrenceUnit, string> = {
    day: "daily",
    week: "weekly",
    month: "monthly",
    year: "yearly",
};
const RRULE_WEEKDAYS: Record<DayOfWeek, Weekday> = {
    U: RRule.SU,
    M: RRule.MO,
    T: RRule.TU,
    W: RRule.WE,
    R: RRule.TH,
    F: RRule.FR,
    S: RRule.SA,
};
const RRULE_WEEKDAY_NAMES: Record<DayOfWeek, string> = {
    U: "SU",
    M: "MO",
    T: "TU",
    W: "WE",
    R: "TH",
    F: "FR",
    S: "SA",
};

const recurringEventProps = (
    frontmatter: Extract<OFCEvent, { type: "recurring" }>
) => ({
    isTask: false,
    daysOfWeek: frontmatter.daysOfWeek?.map((c) => DAYS.indexOf(c)),
    startRecur: frontmatter.startRecur,
    endRecur: frontmatter.endRecur,
    repeatEvery: frontmatter.repeatEvery || DEFAULT_REPEAT_EVERY,
    repeatUnit: frontmatter.repeatUnit || DEFAULT_REPEAT_UNIT,
});

const getRecurringStart = (
    frontmatter: Extract<OFCEvent, { type: "recurring" }>
): DateTime | null => {
    if (!frontmatter.startRecur) {
        return null;
    }
    if (frontmatter.allDay) {
        return DateTime.fromISO(frontmatter.startRecur);
    }
    const start = combineDateTimeStrings(
        frontmatter.startRecur,
        frontmatter.startTime
    );
    return start ? DateTime.fromISO(start) : null;
};

const getDuration = (frontmatter: OFCEvent): string | undefined => {
    if (frontmatter.allDay || !frontmatter.endTime) {
        return undefined;
    }
    const startTime = parseTime(frontmatter.startTime);
    const endTime = parseTime(frontmatter.endTime);
    const duration = startTime && endTime?.minus(startTime);
    return duration?.toISOTime({
        includePrefix: false,
        suppressMilliseconds: true,
        suppressSeconds: true,
    });
};

const datePropToIsoDate = (value: unknown): string | undefined => {
    if (value instanceof Date) {
        return getDate(value);
    }
    if (typeof value === "string") {
        return value.slice(0, 10);
    }
    return undefined;
};

const getAllDayRRule = (
    frontmatter: Extract<OFCEvent, { type: "recurring" }>,
    repeatEvery: number,
    repeatUnit: RecurrenceUnit,
    daysOfWeek: DayOfWeek[]
) => {
    const rrule: {
        freq: string;
        interval: number;
        dtstart: string;
        until?: string;
        byweekday?: string[];
    } = {
        freq: RRULE_FREQUENCY_NAMES[repeatUnit],
        interval: repeatEvery,
        dtstart: frontmatter.startRecur as string,
    };
    if (repeatUnit === "week" && daysOfWeek.length > 0) {
        rrule.byweekday = daysOfWeek.map((day) => RRULE_WEEKDAY_NAMES[day]);
    }
    if (frontmatter.endRecur) {
        rrule.until =
            DateTime.fromISO(frontmatter.endRecur)
                .minus({ days: 1 })
                .toISODate() || undefined;
    }
    return rrule;
};

export function dateEndpointsToFrontmatter(
    start: Date,
    end: Date,
    allDay: boolean
): Partial<OFCEvent> {
    const date = getDate(start);
    const endDate = getDate(end);
    return {
        type: "single",
        date,
        endDate: date !== endDate ? endDate : undefined,
        allDay,
        ...(allDay
            ? {}
            : {
                  startTime: getTime(start),
                  endTime: getTime(end),
              }),
    };
}

export function toEventInput(
    id: string,
    frontmatter: OFCEvent
): EventInput | null {
    let event: EventInput = {
        id,
        title: frontmatter.title,
        allDay: frontmatter.allDay,
    };
    if (frontmatter.type === "recurring") {
        const repeatEvery = frontmatter.repeatEvery || DEFAULT_REPEAT_EVERY;
        const repeatUnit = frontmatter.repeatUnit || DEFAULT_REPEAT_UNIT;
        const daysOfWeek = frontmatter.daysOfWeek || [];
        const shouldUseSimpleRecurring =
            repeatEvery === DEFAULT_REPEAT_EVERY &&
            repeatUnit === DEFAULT_REPEAT_UNIT;

        if (shouldUseSimpleRecurring) {
            event = {
                ...event,
                daysOfWeek: daysOfWeek.map((c) => DAYS.indexOf(c)),
                startRecur: frontmatter.startRecur,
                endRecur: frontmatter.endRecur,
                extendedProps: recurringEventProps(frontmatter),
            };
        } else {
            const dtstart = getRecurringStart(frontmatter);
            if (dtstart === null) {
                return null;
            }

            const options: Partial<Options> = {
                freq: RRULE_FREQUENCIES[repeatUnit],
                interval: repeatEvery,
                dtstart: dtstart.toJSDate(),
            };
            if (repeatUnit === "week" && daysOfWeek.length > 0) {
                options.byweekday = daysOfWeek.map(
                    (day) => RRULE_WEEKDAYS[day]
                );
            }
            if (frontmatter.endRecur) {
                options.until = DateTime.fromISO(frontmatter.endRecur)
                    .minus({ millisecond: 1 })
                    .toJSDate();
            }

            event = {
                ...event,
                rrule: frontmatter.allDay
                    ? getAllDayRRule(
                          frontmatter,
                          repeatEvery,
                          repeatUnit,
                          daysOfWeek
                      )
                    : new RRule(options).toString(),
                extendedProps: recurringEventProps(frontmatter),
            };
        }
        if (!frontmatter.allDay) {
            event = {
                ...event,
                startTime: normalizeTimeString(frontmatter.startTime || ""),
                endTime: frontmatter.endTime
                    ? normalizeTimeString(frontmatter.endTime)
                    : undefined,
                duration: shouldUseSimpleRecurring
                    ? undefined
                    : getDuration(frontmatter),
            };
        }
    } else if (frontmatter.type === "rrule") {
        const dtstart = (() => {
            if (frontmatter.allDay) {
                return DateTime.fromISO(frontmatter.startDate);
            } else {
                const dtstartStr = combineDateTimeStrings(
                    frontmatter.startDate,
                    frontmatter.startTime
                );

                if (!dtstartStr) {
                    return null;
                }
                return DateTime.fromISO(dtstartStr);
            }
        })();
        if (dtstart === null) {
            return null;
        }
        // NOTE: how exdates are handled does not support events which recur more than once per day.
        const exdate = frontmatter.skipDates
            .map((d) => {
                // Can't do date arithmetic because timezone might change for different exdates due to DST.
                // RRule only has one dtstart that doesn't know about DST/timezone changes.
                // Therefore, just concatenate the date for this exdate and the start time for the event together.
                const date = DateTime.fromISO(d).toISODate();
                const time = dtstart.toJSDate().toISOString().split("T")[1];

                return `${date}T${time}`;
            })
            .flatMap((d) => (d ? d : []));

        event = {
            id,
            title: frontmatter.title,
            allDay: frontmatter.allDay,
            rrule: rrulestr(frontmatter.rrule, {
                dtstart: dtstart.toJSDate(),
            }).toString(),
            exdate,
        };

        if (!frontmatter.allDay) {
            const duration = getDuration(frontmatter);
            if (duration) {
                event.duration = duration;
            }
        }
    } else if (frontmatter.type === "single") {
        if (!frontmatter.allDay) {
            const start = combineDateTimeStrings(
                frontmatter.date,
                frontmatter.startTime
            );
            if (!start) {
                return null;
            }
            let end = undefined;
            if (frontmatter.endTime) {
                end = combineDateTimeStrings(
                    frontmatter.endDate || frontmatter.date,
                    frontmatter.endTime
                );
                if (!end) {
                    return null;
                }
            }

            event = {
                ...event,
                start,
                end,
                extendedProps: {
                    isTask:
                        frontmatter.completed !== undefined &&
                        frontmatter.completed !== null,
                    taskCompleted: frontmatter.completed,
                },
            };
        } else {
            event = {
                ...event,
                start: frontmatter.date,
                end: frontmatter.endDate || undefined,
                extendedProps: {
                    isTask:
                        frontmatter.completed !== undefined &&
                        frontmatter.completed !== null,
                    taskCompleted: frontmatter.completed,
                },
            };
        }
    }

    return event;
}

export function fromEventApi(event: EventApi): OFCEvent {
    const isRecurring: boolean =
        event.extendedProps.repeatUnit !== undefined ||
        event.extendedProps.daysOfWeek !== undefined;
    const startDate = getDate(event.start as Date);
    const endDate = getDate(event.end as Date);
    const daysOfWeek = event.extendedProps.daysOfWeek as number[] | undefined;
    return {
        title: event.title,
        ...(event.allDay
            ? { allDay: true }
            : {
                  allDay: false,
                  startTime: getTime(event.start as Date),
                  endTime: getTime(event.end as Date),
              }),

        ...(isRecurring
            ? {
                  type: "recurring",
                  ...(daysOfWeek
                      ? {
                            daysOfWeek: daysOfWeek.map((i: number) => DAYS[i]),
                        }
                      : {}),
                  repeatEvery:
                      event.extendedProps.repeatEvery || DEFAULT_REPEAT_EVERY,
                  repeatUnit:
                      event.extendedProps.repeatUnit || DEFAULT_REPEAT_UNIT,
                  startRecur: datePropToIsoDate(event.extendedProps.startRecur),
                  endRecur: datePropToIsoDate(event.extendedProps.endRecur),
              }
            : {
                  type: "single",
                  date: startDate,
                  ...(startDate !== endDate ? { endDate } : { endDate: null }),
                  completed: event.extendedProps.taskCompleted,
              }),
    };
}
