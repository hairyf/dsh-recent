import { z } from "zod";
//#region src/constants.ts
const LAST_ACTIVITY_AT = "dshRecentLastTurnAt";
const TURN_STARTED_AT = "dshRecentTurnStartedAt";
//#endregion
//#region src/index.ts
const inject = ["sessionProjections"];
async function apply(ctx) {
	const timestamp = z.number();
	await ctx.sessionProjections.register({
		key: TURN_STARTED_AT,
		stateVersion: 1,
		stateSchema: timestamp,
		init: () => 0,
		apply: (time, event) => event.type === "turn/start" ? Math.max(time, event.time) : time,
		wire: {
			viewSchema: timestamp,
			view: (time) => time
		}
	});
	await ctx.sessionProjections.register({
		key: LAST_ACTIVITY_AT,
		stateVersion: 2,
		stateSchema: timestamp,
		init: () => 0,
		apply(time, event) {
			switch (event.type) {
				case "turn/start":
				case "step/start":
				case "tool/call": return Math.max(time, event.time);
				case "agent/inbox/spliced": return event.data.inserted.length ? Math.max(time, event.time) : time;
				case "user/message":
				case "assistant/message":
				case "tool/result": return event.surfaceOp === "append" ? Math.max(time, event.time) : time;
				default: return time;
			}
		},
		wire: {
			viewSchema: timestamp,
			view: (time) => time
		}
	});
}
//#endregion
export { apply, inject };
