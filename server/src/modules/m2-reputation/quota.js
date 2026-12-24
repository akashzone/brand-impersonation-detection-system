// Counts requests to an outside service, so that we stop before its limit.
// The free VirusTotal key allows 4 requests a minute and 500 a day.
function createQuota({ redis, name, perMinute, perDay, now = () => Date.now() }) {
  return async function take() {
    const minute = Math.floor(now() / 60_000);
    const day = Math.floor(now() / 86_400_000);
    const replies = await redis
      .multi()
      .incr(`quota:${name}:minute:${minute}`)
      .expire(`quota:${name}:minute:${minute}`, 120)
      .incr(`quota:${name}:day:${day}`)
      .expire(`quota:${name}:day:${day}`, 172_800)
      .exec();
    for (const [error] of replies) if (error) throw error;
    return replies[0][1] <= perMinute && replies[2][1] <= perDay;
  };
}

module.exports = { createQuota };
