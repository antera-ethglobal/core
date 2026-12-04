// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IDexRouter} from "../interfaces/IDexRouter.sol";
import {MockToken} from "./MockToken.sol";

contract MockDexRouter is IDexRouter {
    uint256 public constant SCALE = 10_000;
    MockToken public immutable token;
    address public immutable wrappedNative;
    uint256 public rateScaled;

    constructor(address token_, address wrappedNative_, uint256 initialRateScaled_) {
        token = MockToken(token_);
        wrappedNative = wrappedNative_;
        rateScaled = initialRateScaled_;
    }

    receive() external payable {}

    function setRateScaled(uint256 nextRateScaled) external {
        rateScaled = nextRateScaled;
    }

    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts) {
        require(path.length == 2, "Invalid path");
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        if (path[0] == wrappedNative) {
            amounts[1] = (amountIn * rateScaled) / SCALE;
        } else {
            amounts[1] = (amountIn * SCALE) / rateScaled;
        }
    }

    function swapExactETHForTokens(
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external payable returns (uint256[] memory amounts) {
        require(block.timestamp <= deadline, "Expired swap");
        require(path.length == 2 && path[0] == wrappedNative, "Invalid buy path");
        uint256 out = (msg.value * rateScaled) / SCALE;
        require(out >= amountOutMin, "Slippage exceeded");
        token.mint(to, out);
        amounts = new uint256[](2);
        amounts[0] = msg.value;
        amounts[1] = out;
    }

    function swapExactTokensForETH(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts) {
        require(block.timestamp <= deadline, "Expired swap");
        require(path.length == 2 && path[1] == wrappedNative, "Invalid sell path");
        require(token.transferFrom(msg.sender, address(this), amountIn), "Token pull failed");
        uint256 out = (amountIn * SCALE) / rateScaled;
        require(out >= amountOutMin, "Slippage exceeded");
        (bool ok,) = to.call{value: out}("");
        require(ok, "Native send failed");
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = out;
    }
}
