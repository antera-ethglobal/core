// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IScheduleEngine} from "../interfaces/IScheduleEngine.sol";

contract MockScheduleEngine is IScheduleEngine {
    struct Entry {
        address target;
        uint256 expirySecond;
        uint256 gasLimit;
        bytes callData;
        bool active;
    }

    int64 public constant SUCCESS = 22;
    uint256 private nonce;
    int64 public forcedScheduleCode = SUCCESS;
    int64 public forcedDeleteCode = SUCCESS;
    mapping(uint256 => bool) public busySeconds;
    mapping(address => Entry) public entries;

    function setBusySecond(uint256 expirySecond, bool busy) external {
        busySeconds[expirySecond] = busy;
    }

    function setForcedCodes(int64 scheduleCode, int64 deleteCode) external {
        forcedScheduleCode = scheduleCode;
        forcedDeleteCode = deleteCode;
    }

    function hasScheduleCapacity(uint256 expirySecond, uint256) external view returns (bool) {
        return !busySeconds[expirySecond];
    }

    function scheduleCall(
        address to,
        uint256 expirySecond,
        uint256 gasLimit,
        uint64,
        bytes calldata callData
    ) external returns (int64 responseCode, address scheduleAddress) {
        if (forcedScheduleCode != SUCCESS) {
            return (forcedScheduleCode, address(0));
        }
        if (busySeconds[expirySecond]) {
            return (int64(278), address(0));
        }
        nonce += 1;
        scheduleAddress = address(uint160(uint256(keccak256(abi.encode(msg.sender, nonce, expirySecond)))));
        entries[scheduleAddress] = Entry({
            target: to,
            expirySecond: expirySecond,
            gasLimit: gasLimit,
            callData: callData,
            active: true
        });
        return (SUCCESS, scheduleAddress);
    }

    function deleteSchedule(address scheduleAddress) external returns (int64 responseCode) {
        if (forcedDeleteCode != SUCCESS) {
            return forcedDeleteCode;
        }
        if (!entries[scheduleAddress].active) {
            return int64(158);
        }
        entries[scheduleAddress].active = false;
        return SUCCESS;
    }

    function executeScheduled(address scheduleAddress) external {
        Entry storage item = entries[scheduleAddress];
        require(item.active, "Schedule inactive");
        require(block.timestamp >= item.expirySecond, "Schedule not due");
        item.active = false;
        (bool ok, bytes memory reason) = item.target.call{gas: item.gasLimit}(item.callData);
        if (!ok) {
            assembly {
                revert(add(reason, 32), mload(reason))
            }
        }
    }
}
