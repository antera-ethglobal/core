const fs = require("node:fs");
const path = require("node:path");
const {
  AccountCreateTransaction,
  AccountId,
  Hbar,
  PrivateKey,
  TransferTransaction,
} = require("@hiero-ledger/sdk");
const { loadEnv, resolveOperator } = require("../src/config/env");
const { getNetworkConfig } = require("../src/config/networks");
const { buildHederaSdkClient } = require("../src/adapters/hedera/auditBus");

loadEnv();

const ROLES = ["quant", "meanrev", "reckless", "gen2", "wave", "judge", "basis"];
const TARGET_HBAR_BY_ROLE = {
  quant: 35,
  meanrev: 20,
  reckless: 35,
  gen2: 25,
  wave: 20,
  judge: 25,
  basis: 20,
};

async function fetchHbarBalance(mirrorUrl, accountId) {
  const res = await fetch(`${mirrorUrl}/accounts/${accountId}`);
  if (!res.ok) return 0;
  const data = await res.json();
  return Number(data.balance?.balance || 0) / 1e8;
}

async function provisionTestnetAccounts(only = []) {
  const net = getNetworkConfig("testnet");
  const operator = resolveOperator("testnet");
  if (!operator) {
    throw new Error("Missing HEDERA_TESTNET_ID or HEDERA_TESTNET_KEY in .env");
  }

  const outFile = path.join(__dirname, "..", ".accounts.testnet.json");
  const saved = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};

  const { sdk } = buildHederaSdkClient(net, operator);
  try {
    const opHbar = await fetchHbarBalance(net.mirrorUrl, operator.id);
    console.log(`Operator ${operator.id} balance: ${opHbar.toFixed(2)} HBAR`);

    const wanted = only.length ? ROLES.filter((role) => only.includes(role)) : ROLES;
    for (const role of wanted) {
      const targetHbar = TARGET_HBAR_BY_ROLE[role];
      if (saved[role]?.id && saved[role]?.key) {
        const currentHbar = await fetchHbarBalance(net.mirrorUrl, saved[role].id);
        if (currentHbar < targetHbar - 5) {
          const topUp = Math.ceil(targetHbar - currentHbar);
          const tx = await new TransferTransaction()
            .addHbarTransfer(AccountId.fromString(operator.id), new Hbar(-topUp))
            .addHbarTransfer(AccountId.fromString(saved[role].id), new Hbar(topUp))
            .execute(sdk);
          await tx.getReceipt(sdk);
          console.log(`Topped up ${role} (${saved[role].id}) by +${topUp} HBAR`);
        } else {
          console.log(`Reusing ${role}: ${saved[role].id} (${currentHbar.toFixed(2)} HBAR)`);
        }
        continue;
      }

      const key = PrivateKey.generateECDSA();
      const tx = await new AccountCreateTransaction()
        .setECDSAKeyWithAlias(key.publicKey)
        .setInitialBalance(new Hbar(targetHbar))
        .execute(sdk);
      const receipt = await tx.getReceipt(sdk);
      const id = receipt.accountId.toString();
      const rawHex = `0x${key.toStringRaw()}`;
      saved[role] = {
        id,
        key: rawHex,
        evmAddress: `0x${key.publicKey.toEvmAddress()}`,
      };
      fs.writeFileSync(outFile, JSON.stringify(saved, null, 2));
      console.log(`Created ${role}: ${id} (${saved[role].evmAddress})`);
    }
  } finally {
    sdk.close();
  }

  return saved;
}

if (require.main === module) {
  provisionTestnetAccounts(process.argv.slice(2)).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = {
  provisionTestnetAccounts,
};
