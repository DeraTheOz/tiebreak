// Node's --require preloader runs as CommonJS before the Next server starts.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Agent, setGlobalDispatcher } = require("undici");

setGlobalDispatcher(new Agent({ connect: { family: 4 } }));
