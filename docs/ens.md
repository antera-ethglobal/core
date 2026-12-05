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

A new agent, once the parent exists:

```sh
ens subname create <agent>.antera.eth --owner <owner> > tx.json && node scripts/ens-send.js tx.json
ens set batch <agent>.antera.eth --data '[{"type":"text","key":"agent-context","value":"..."}]' > tx.json && node scripts/ens-send.js tx.json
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
| `agent-context` (ENSIP-26) | What the agent does and where it runs |
| `agent-registration[<registry>][<agentId>]` (ENSIP-25) | `1`. `<registry>` is the ERC-8004 IdentityRegistry on Hedera testnet in ERC-7930 form: `0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e` |

Only these two are set so far, and only on `trend.antera.eth`.

## Endpoints

- `https://ethereum-sepolia-rpc.publicnode.com` sends transactions and reads current state, but has no old logs.
- `https://sepolia.gateway.tenderly.co` serves old logs and the CLI's reads, but refused transactions sent through ethers.
