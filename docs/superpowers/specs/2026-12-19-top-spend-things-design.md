# SpendWise Top Spend Things

Date: 2026-12-19

## Intent

The owner wants SpendWise to show the actual thing money went to, not only the category. Notes are short phrases such as `مواصلات`, `اكل`, `عرفة`, `طلبات من عرفة`, `credit`, `Vodafone Red`, `هدية`, and `لبس`. AI should treat `عرفة` and `طلبات من عرفة` as one thing, and keep `اكل` separate from `طلبات من عرفة`. Distinct notes such as `credit`, `Vodafone Red`, `هدية`, and `لبس` stay separate unless the wording is clearly the same item.

## Why

Category totals hide the real leak. The owner wants to see the named place, item, or habit, both as a ranking on Analytics and when asking Ask SpendWise.

## Goals

1. On Analytics, show the top 5 spend things for the selected period, with amounts.
2. Group descriptions with Gemini, then add amounts on the phone.
3. Let Ask SpendWise answer from the same grouped totals.
4. Keep working with no key, no network, timeout, or quota: group only identical descriptions.
5. Keep amounts exact, in the same EGP conversion Analytics already uses.

## Non-goals

- No new Gemini key flow, model, or paid plan.
- No labeling of each expense at save time.
- No asking Gemini to compute the ranking amounts.
- No change to categories, tags, or how descriptions are typed.
- No SMS import or voice add in this work.

## Anti-goals

- Do not merge a general note with a named place (`اكل` stays separate from `طلبات من عرفة`).
- Do not let Gemini invent or add money totals.
- Do not send photos, notes, account names, or full transaction rows for grouping.
- Do not call Gemini on every Analytics visit when the description set has not changed.

## Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR with RTL.
- AI: existing Gemini client, `gemini-3.5-flash-lite`, owner key on device, 8 second timeout.
- Free-tier Gemini content may be used by Google. Grouping sends unique expense descriptions only.
- Dates use the local calendar day. Amounts convert to EGP; missing USD rate skips that amount.
- Wallet-linked expenses stay out of Analytics totals, same as today.
- All user-facing strings go through `t()`.
- Existing AI coach privacy note still applies; grouping is another short summary sent to Google.

## Approaches considered

1. **Group unique descriptions, add money on the phone (picked).** One Gemini call per new description set. Totals stay exact. Cache on the phone. Matches the existing Gemini client and free-tier limits.
2. **Label each expense at save time.** Instant later ranking, including offline. Rejected: one AI call per expense, slower save or background wait, and a backfill of old expenses.
3. **Ask Gemini for names and amounts.** Rejected: the model can mis-add money.

## What the owner decided

- Show this on Analytics and in Ask SpendWise.
- `اكل` and `طلبات من عرفة` are different things.
- `عرفة` and `طلبات من عرفة` are the same thing.
- AI should understand that wording.
- Other real notes include `credit`, `Vodafone Red`, `هدية`, and `لبس`; those stay their own things unless the wording is clearly the same item.
- Use batch grouping, not per-expense labels.

## Design

### Analytics ranking

Place a card on Analytics under Spending Insights and above the category chart.

It follows the existing period chips: 7 days, 2 weeks, this month.

Each row shows rank, the thing name, and the amount in the display currency.

The name is the clearest version of the owner's wording, preferring the short place or item name such as `عرفة`.

Show at most 5 things, highest amount first.

If there are no expenses in the period, hide the card.

If grouping used the identical-description fallback, the card still shows, using the raw descriptions as names.

### Grouping

Collect unique trimmed expense descriptions for the period.

Send only that list of descriptions to Gemini. Ask for JSON groups: a display name plus the original descriptions that belong to it.

Rules in the prompt:

- Same place or item with different wording is one group.
- A general note stays separate from a named place.
- Do not invent descriptions that were not sent.
- Every sent description must appear in exactly one group.
- Display names stay in the owner's language and wording.

The phone maps each expense to its group, converts to EGP, and sums. Gemini never returns amounts.

If the reply is missing, invalid, incomplete, or Gemini fails, fall back to one group per identical description.

### Cache

Save the last successful groups on the phone, keyed by the sorted unique description list.

Reuse the cache when that list is unchanged, even if amounts or the period changed.

Call Gemini again only when a new description appears, a description disappears from the set being grouped, or there is no usable cache.

A failed call does not overwrite a good cache.

### Ask SpendWise

Keep the current month snapshot, and add `topThings`: the top grouped things for this month, with names and EGP amounts.

Chat still uses this month, matching today's Ask SpendWise copy.

Suggested prompts can include a question about the top thing.

Chat still needs a key. The Analytics card does not: without a key it uses the identical-description fallback.

### Privacy and quota

Grouping sends unique descriptions, not amounts, photos, notes, or account names.

Grouping calls do not count against the 30 daily chat messages. They still use the same Gemini key and must survive `429`.

## What's left to the builder

- File names, cache key format, and JSON parse details.
- Exact card styling, matching existing Analytics cards.
- Tests for grouping fallback, local sums, cache reuse, and the chat snapshot field.

## Success

- `عرفة` 50 and `طلبات من عرفة` 70 show as one thing totaling 120.
- `اكل` 40 stays a separate row from that place.
- `credit`, `Vodafone Red`, `هدية`, and `لبس` stay separate rows from each other and from food or transport notes.
- Analytics amounts match the phone's EGP math, not a number written by Gemini.
- With no key or no network, identical descriptions still group and the card still appears.
- Ask SpendWise can name the top thing for this month when Gemini works.
