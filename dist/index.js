import { z } from "zod";
//#region src/constants.ts
const LAST_TURN_AT = "dshRecentLastTurnAt";
//#endregion
//#region src/index.ts
const inject = ["sessionProjections"];
async function apply(ctx) {
	const timestamp = z.number();
	await ctx.sessionProjections.register({
		key: LAST_TURN_AT,
		stateVersion: 1,
		stateSchema: timestamp,
		init: () => 0,
		apply: (time, event) => event.type === "turn/start" ? Math.max(time, event.time) : time,
		wire: {
			viewSchema: timestamp,
			view: (time) => time
		}
	});
}
//#endregion
export { apply, inject };
