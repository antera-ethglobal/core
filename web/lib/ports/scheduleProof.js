function entityIdFromAddress(address) {
  return `0.0.${BigInt(address).toString()}`;
}

function seconds(timestamp) {
  return timestamp ? Number(String(timestamp).split(".")[0]) : null;
}

async function getJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Mirror HTTP ${res.status}`);
  return res.json();
}

export async function fetchContractEntityId(mirrorBaseUrl, evmAddress) {
  const data = await getJson(`${mirrorBaseUrl}/contracts/${evmAddress}`);
  return data.contract_id || null;
}

export async function fetchScheduleExecution(mirrorBaseUrl, scheduleAddress, expectedPayerId) {
  const data = await getJson(`${mirrorBaseUrl}/schedules/${entityIdFromAddress(scheduleAddress)}`);
  const executedAtSec = seconds(data.executed_timestamp);
  return {
    scheduleId: data.schedule_id,
    executedAtSec,
    payerId: data.payer_account_id || null,
    executedByNetwork: Boolean(executedAtSec) && data.payer_account_id === expectedPayerId,
  };
}
