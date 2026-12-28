// Runs every 15 minutes (see netlify.toml). Sends the report when one of the times you set in the dashboard has arrived.
const core = require("./mail-core.js");
exports.handler = async () => {
  try {
    const r = await core.tick();
    console.log("scheduled report:", JSON.stringify(r));
    return { statusCode: 200, body: JSON.stringify(r) };
  } catch (e) {
    console.error("scheduled report failed:", e.message);
    return { statusCode: 500, body: e.message };
  }
};
