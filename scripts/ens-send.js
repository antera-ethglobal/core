const fs = require("node:fs");
const { loadEnv } = require("../src/config/env");
const { sepoliaWallet, sendCall } = require("../src/rounds/names");

async function main() {
  loadEnv();
  const source = process.argv[2];
  const call = JSON.parse(fs.readFileSync(source && source !== "-" ? source : 0, "utf8"));
  console.log(JSON.stringify(await sendCall(sepoliaWallet(), call)));
}

main().catch((err) => {
  console.error(`ens-send failed: ${err.shortMessage || err.message}`);
  process.exit(1);
});
