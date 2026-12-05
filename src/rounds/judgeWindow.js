const LEAD_SEC = 60;
const MARGIN_SEC = 8;
const REVEAL_GRACE_SEC = 3;

function isJudgeTime(now, revealEnd, decideAt) {
  return now >= Math.max(revealEnd + REVEAL_GRACE_SEC, decideAt - LEAD_SEC) && now < decideAt - MARGIN_SEC;
}

module.exports = { isJudgeTime, LEAD_SEC };
