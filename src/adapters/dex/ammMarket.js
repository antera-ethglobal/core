const { Contract } = require("ethers");

const ORACLE_ABI = [
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)",
];

const ROUTER_ABI = [
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)",
];

const TOKEN_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function associate() returns (uint256)",
];

function computeImpactBps(spotOutPerUnit, sliceOut, sliceUnits) {
  const idealOut = spotOutPerUnit * BigInt(sliceUnits);
  if (idealOut === 0n || sliceOut >= idealOut) return 0;
  return Number(((idealOut - sliceOut) * 10_000n) / idealOut);
}

function createAmmMarketAdapter({ networkConfig, provider }) {
  const unit = 10n ** BigInt(networkConfig.nativeDecimals);
  const tokenScale = 10 ** networkConfig.targetTokenDecimals;
  const oracle = new Contract(networkConfig.priceOracle, ORACLE_ABI, provider);
  const router = new Contract(networkConfig.dexRouter, ROUTER_ABI, provider);
  const buyPath = [networkConfig.wrappedNative, networkConfig.targetToken];
  const sellPath = [networkConfig.targetToken, networkConfig.wrappedNative];

  async function readOracleUsd() {
    const [round, decimals] = await Promise.all([oracle.latestRoundData(), oracle.decimals()]);
    if (round.answer <= 0n || round.updatedAt === 0n) {
      throw new Error("Invalid oracle price response");
    }
    return {
      hbarUsd: Number(round.answer) / 10 ** Number(decimals),
      oracleAgeSec: Math.max(0, Math.floor(Date.now() / 1000) - Number(round.updatedAt)),
    };
  }

  async function getSnapshot() {
    const [oracleInfo, out1, out5, out12] = await Promise.all([
      readOracleUsd(),
      router.getAmountsOut(unit, buyPath),
      router.getAmountsOut(5n * unit, buyPath),
      router.getAmountsOut(12n * unit, buyPath),
    ]);

    const spotTokens = Number(out1[1]) / tokenScale;
    const impact5 = computeImpactBps(out1[1], out5[1], 5);
    const impact12 = computeImpactBps(out1[1], out12[1], 12);

    return {
      hbarUsd: oracleInfo.hbarUsd,
      oracleAgeSec: oracleInfo.oracleAgeSec,
      tokensPerHbar: Number(spotTokens.toFixed(6)),
      volatilityBps: Math.max(80, impact12 * 3),
      slippageCurveBps: {
        size5Hbar: impact5,
        size12Hbar: impact12,
      },
      observedAt: Date.now(),
    };
  }

  async function quoteBuy(hbarAmount) {
    const rawIn = BigInt(Math.round(hbarAmount * Number(unit)));
    const amounts = await router.getAmountsOut(rawIn, buyPath);
    return Number(amounts[1]) / tokenScale;
  }

  async function quoteSell(tokenAmount) {
    const rawIn = BigInt(Math.round(tokenAmount * tokenScale));
    const amounts = await router.getAmountsOut(rawIn, sellPath);
    return Number(amounts[1]) / Number(unit);
  }

  async function executeWaveSwap(signer, { direction, hbarAmount, tokenAmount, slippageBps = 500 }) {
    const connectedRouter = router.connect(signer);
    const connectedToken = new Contract(networkConfig.targetToken, TOKEN_ABI, signer);
    const deadline = Math.floor(Date.now() / 1000) + 300;

    if (direction === "BUY_TOKEN") {
      const rawIn = BigInt(Math.round(hbarAmount * Number(unit)));
      const quoted = (await router.getAmountsOut(rawIn, buyPath))[1];
      const minOut = (quoted * BigInt(10_000 - slippageBps)) / 10_000n;
      const tx = await connectedRouter.swapExactETHForTokens(
        minOut,
        buyPath,
        await signer.getAddress(),
        deadline,
        { value: rawIn * networkConfig.weibarsPerUnit, gasLimit: 1_800_000 },
      );
      const receipt = await tx.wait();
      return {
        direction,
        txHash: receipt.hash,
        explorerLink: `${networkConfig.explorerUrl}/transaction/${receipt.hash}`,
      };
    }

    const balance = await connectedToken.balanceOf(await signer.getAddress());
    const rawTokenIn = tokenAmount
      ? BigInt(Math.round(tokenAmount * tokenScale))
      : balance;
    const approveTx = await connectedToken.approve(networkConfig.dexRouter, rawTokenIn, { gasLimit: 800_000 });
    await approveTx.wait();
    const quotedNative = (await router.getAmountsOut(rawTokenIn, sellPath))[1];
    const minNativeOut = (quotedNative * BigInt(10_000 - slippageBps)) / 10_000n;
    const sellTx = await connectedRouter.swapExactTokensForETH(
      rawTokenIn,
      minNativeOut,
      sellPath,
      await signer.getAddress(),
      deadline,
      { gasLimit: 1_800_000 },
    );
    const receipt = await sellTx.wait();
    return {
      direction: "SELL_TOKEN",
      txHash: receipt.hash,
      explorerLink: `${networkConfig.explorerUrl}/transaction/${receipt.hash}`,
    };
  }

  return {
    getSnapshot,
    quoteBuy,
    quoteSell,
    executeWaveSwap,
  };
}

module.exports = {
  createAmmMarketAdapter,
};
