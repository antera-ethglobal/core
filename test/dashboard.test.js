const assert = require("node:assert/strict");
const { startDashboardServer } = require("../src/dashboard/server");

describe("Control Tower Web Dashboard and API", () => {
  let instance;

  before(async () => {
    instance = await startDashboardServer(0);
  });

  after(async () => {
    if (instance) await instance.close();
  });

  it("serves initial vault state, runs adverse and profitable rounds, and records x402 revenue", async () => {
    const initial = await fetch(`${instance.url}/api/state`).then((r) => r.json());
    assert.equal(initial.vault.vaultPrincipalHbar, 50);
    assert.equal(initial.ensFleet.length, 3);

    const htmlRes = await fetch(`${instance.url}/`);
    assert.equal(htmlRes.status, 200);

    const adverse = await fetch(`${instance.url}/api/run-adverse`, { method: "POST" }).then((r) => r.json());
    assert.equal(adverse.ok, true);
    assert.equal(adverse.state.vault.vaultPrincipalHbar, 50);
    assert.equal(adverse.state.vault.totalProtectedLossesHbar > 0, true);
    assert.equal(adverse.state.ensFleet.length, 4);

    const profitable = await fetch(`${instance.url}/api/run-profitable`, { method: "POST" }).then((r) => r.json());
    assert.equal(profitable.ok, true);
    assert.equal(profitable.state.vault.vaultPrincipalHbar > 50, true);

    const sold = await fetch(`${instance.url}/api/buy-alpha`, { method: "POST" }).then((r) => r.json());
    assert.equal(sold.ok, true);
    assert.equal(sold.state.x402Books.totalRevenueHbar > 0, true);
  });
});
