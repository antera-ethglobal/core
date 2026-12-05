const LEAD_SEC = 60;
const MARGIN_SEC = 8;
const REVEAL_GRACE_SEC = 3;

const WINDOW_SEC = LEAD_SEC - MARGIN_SEC;

const canStillSend = (now, decideAt) => now < decideAt - MARGIN_SEC;

function isJudgeTime(now, revealEnd, decideAt) {
  return now >= Math.max(revealEnd + REVEAL_GRACE_SEC, decideAt - LEAD_SEC) && canStillSend(now, decideAt);
}

module.exports = { isJudgeTime, canStillSend, LEAD_SEC, WINDOW_SEC };
