import { RRule, RRuleSet, rrulestr } from "rrule";
import { getRRuleSetDtstart } from "./calendar";

describe("getRRuleSetDtstart", () => {
    it("reads dtstart from string-parsed rrule sets", () => {
        const rruleSet = rrulestr(
            "DTSTART:20260504T081500Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH",
            { forceset: true }
        );

        expect(getRRuleSetDtstart(rruleSet)?.toISOString()).toBe(
            "2026-05-04T08:15:00.000Z"
        );
    });

    it("reads dtstart from object-parsed rrule sets", () => {
        const rruleSet = new RRuleSet();
        rruleSet.rrule(
            new RRule({
                freq: RRule.WEEKLY,
                interval: 2,
                dtstart: new Date(Date.UTC(2026, 4, 4)),
                byweekday: [RRule.MO, RRule.TH, RRule.SA],
            })
        );

        expect(getRRuleSetDtstart(rruleSet)?.toISOString()).toBe(
            "2026-05-04T00:00:00.000Z"
        );
    });
});
