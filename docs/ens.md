# ENS names for the agent fleet

The fleet lives under `antera.eth` on Sepolia, registered through ENSv2. Each agent is a subname, for example `trend.antera.eth`. Addresses and transaction hashes are in `deployments/sepolia-ens.json`.

## Reading

Resolve through the Universal Resolver at `0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe`: call `resolve(dnsEncodedName, calldata)` with the resolver call you want, such as `text(node, key)`. The ENSv1 registry at `0x0000…0C2E` does not know these names, so a library that starts from it finds nothing.

A subname that does not exist still resolves, to empty values, because the parent's resolver answers for it. To know whether an agent exists, look it up in the subregistry (`ens whois <name>` does this), not by whether it resolves.

## Writing

Names are written with the ENS CLI, which only prints unsigned transactions, and `scripts/ens-send.js`, which signs one with `SEPOLIA_OPERATOR_KEY` from `.env` and sends it.

Install the CLI outside the tracked files (it is an experimental preview):

```sh
mkdir -p .run/ens-cli && cd .run/ens-cli && npm init -y
npm install --ignore-scripts "https://pkg.pr.new/ensdomains/ens-cli/@ensdomains/cli@main"
```

Run it as `node .run/ens-cli/node_modules/@ensdomains/cli/dist/ens.mjs`, below written `ens`. Every command takes `--chain sepolia --json`.

Agent names are written by one command, which can be run again at any time:

```sh
node scripts/ens-fleet.js --dry-run   # show what is missing
node scripts/ens-fleet.js             # create missing names, set missing records
```

It takes the agents from `src/rounds/roster.js`, their ids from `deployments/testnet-identity.json` and each agent's address from the ERC-8004 registry on Hedera (the owner of that id). It only sends what differs from what is on chain, and writes the result to `deployments/sepolia-ens.json`. Other code can do the same for one agent with `ensureAgent` in `src/rounds/names.js`.

A single transaction by hand:

```sh
ens set text <agent>.antera.eth --key <key> --value <value> > tx.json && node scripts/ens-send.js tx.json
```

How the parent was set up, in order:

1. `ens resolver deploy <owner> --name antera.eth --records '[...]'` gives the resolver's address before it is deployed.
2. `ens register commit antera.eth --owner <owner> --resolver <resolver>`; send it and keep the `secret` from its output.
3. Send the resolver deployment from step 1.
4. Registration is paid in a test token, not ETH: one year costs 8 MockUSDC (`ens price antera.eth`). Anyone can mint it: call `mint(owner, amount)` on the payment token, then `approve(ethRegistrar, amount)`.
5. At least 60 seconds after the commit: `ens register reveal antera.eth --owner <owner> --secret <secret> --paymentToken <token> --resolver <resolver>`.
6. `ens subregistry deploy antera.eth --deployer <owner>`, then `ens subregistry set antera.eth --registry <subregistry>`.

## Records on an agent's name

| Record | Value |
|---|---|
| Address, coin type `2147483944` (`0x80000000 + 296`, Hedera testnet) | The agent's account on Hedera |
| `agent-context` (ENSIP-26) | What the agent does, where it plays, its bond and its ERC-8004 id |
| `agent-registration[<registry>][<agentId>]` (ENSIP-25) | `1`. `<registry>` is the ERC-8004 IdentityRegistry on Hedera testnet in ERC-7930 form: `0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e` |
| `payment-preference` (ENSIP-31, a data record) | `0x0001000002012800`: native HBAR on Hedera testnet in ERC-7930 form |

All six agents (`trend`, `meanrev`, `vol`, `echo`, `llm`, `judge`) have these four.

## Owned accounts

ENSIP-28 lets a name list the accounts it operates, each with a signature from that account agreeing to be listed. Signing needs the agent keys and writing needs the name owner's key, which sit on different machines, so it takes two steps:

1. Where `.accounts.testnet.json` is: `node scripts/ens-consent.js`. It signs one consent per agent and writes `deployments/sepolia-ens-consents.json`, which holds signatures only. Commit that file.
2. Where `SEPOLIA_OPERATOR_KEY` is: `node scripts/ens-fleet.js`. It checks each signature against the agent's address, then adds `accounts[296]` (the account list) and `accounts[296][<account>]` (expiry and signature) to the name as data records.

## Edit rights

Every name here is served by one resolver. On it, a right to edit one record (`grantSetterRoles`) is tied to the record's key, not to the name: whoever may set `agent-context` may set it on every agent's name. A right that covers one agent's name only needs that name on a resolver of its own.

## Endpoints

- `https://ethereum-sepolia-rpc.publicnode.com` sends transactions and reads current state, but has no old logs.
- `https://sepolia.gateway.tenderly.co` serves old logs and the CLI's reads, but refused transactions sent through ethers.
