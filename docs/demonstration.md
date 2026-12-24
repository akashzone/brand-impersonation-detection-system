# Demonstration

About ten minutes. Try it once on the same computer beforehand.

## Preparation

Start Docker Desktop, then:

```
npm run services:up
npm run db:deploy
npm run sandbox:up
npm run moderator:create -- demo
```

Save the password that the last command shows. Then start `npm run dev`, `npm run worker:dev` and `npm run dev:client` in three terminals, and open http://localhost:5173.

## Steps

1. **A scam without a link.** Paste:

   > Hi! We are Nike Partnerships and loved your videos. To confirm your collab, pay a refundable deposit of ₹1,499 within 24 hours. Write to nike.deals@gmail.com or WhatsApp us.

   Show the reasons behind each point. The result is still "Unverified". Explain why: without a link, the text and the sender can only add a limited number of points ([known limits](architecture.md#known-scoring-limits)).

2. **A lookalike domain.** Paste:

   > Campaign brief for Nike: https://nike-creators-deals.example.com/

   Then change the link to another brand and point out what the domain check says. Use only `example.com` addresses. Never open a real scam link for a demonstration.

3. **A screenshot.** Upload a screenshot of the first message.
4. **Missing checks.** Stop the sandbox with `npm run sandbox:down` and check a message with a link again. The report says "Incomplete analysis" instead of calling the link clean.
5. **Community.** Report `@demo_deals`, sign in at `/moderation`, start the review and publish it. Then check a message that contains `@demo_deals`: the score stays the same and the level goes up.
6. **Sharing.** Download the PDF, create a link, open it in a private window, then stop all links and reload.

## Likely questions

| Question | Where the answer is |
|---|---|
| Why does it never say "safe"? | README, "What the result means" |
| Can a message trick the AI? | [ADR-012](decisions/012-untrusted-llm-extraction.md) |
| What if a link attacks your server? | [Security design](security-design.md), [ADR-013](decisions/013-external-requests-and-pipeline-order.md) |
| How good is it? | Not measured yet. See the [evaluation](../evaluation/README.md) |
