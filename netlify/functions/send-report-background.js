// "Send test now" button. A background function: it answers at once and keeps working for up to 15 minutes.
const core = require("./mail-core.js");
exports.handler = async (event) => {
  const pin = process.env.TEAM_PIN || "";
  if (pin && (event.headers["x-team-pin"] || "") !== pin) return { statusCode: 401, body: "Wrong or missing PIN" };
  let b = {};
  try { b = JSON.parse(event.body || "{}"); } catch (e) {}
  const r = await core.runReport({ to: b.to, cc: b.cc, source: "test", preparedBy: "Test email" , remarks: "Test email sent from the dashboard." });
  console.log("send now:", JSON.stringify(r));
  return { statusCode: 200, body: JSON.stringify(r) };
};
