# Coding rewards and community progress

This is the Nov22 review batch: coding XP/mastery, then leaderboard and learning habits. Reports, presentations and deployment remain deferred.

## Reward rules

| Activity | Account reward |
| --- | --- |
| Complete chapter reading and MCQs | Existing 40 XP |
| First successful Check code without recorded CodeQuest help | 30 XP |
| First successful Check code after a written or AI hint | 25 XP |
| First successful Check code after requesting the reference | 5 learning XP |
| Repeat an already rewarded exercise | 0 additional XP |
| Merely view a hint/reference, sign in, or run the visible example | 0 XP |

All three public cases must pass. The API recomputes matches against server-owned expected output and awards XP in a serialized SQLite transaction, not from submitted XP/passed fields. Concurrent successes cannot duplicate an award.

Written hint requests, successful AI replies (including written-clue substitutions) and reference requests are recorded per signed-in user/exercise. The highest help level seen before the first successful check determines its reward. Closing/resetting the editor, signing out or requesting a smaller hint does not clear that history. Failed provider requests do not count as received AI help. A help request that finishes after the learner edits/navigates can still be recorded when a valid reply was issued.

The first earned reward and solve category are permanent. Reviewing hints/reference afterward does not reduce it. An exercise completed with a reference cannot later receive another independent bonus for the same question; the second chapter exercise, another chapter or a weekly quest offers a fresh opportunity.

Guest practice and guest lesson progress remain available, separately from account rewards. Coding XP, streaks and rankings require an account; guest work is not silently imported. Existing lesson XP and accounts are preserved. Past coding runs are not retrospectively scored because their help history was not recorded.

These are transparent learning checks, not a proctored assessment. Cases are public, may be hard-coded, and code inside a container can deliberately tamper with its harness. Help outside the signed-in CodeQuest flow cannot be detected. “Without hints” means without recorded CodeQuest help, not proof of unaided work. Isolation protects the host; it does not make these checks cheating-proof.

## Personal progress and mastery

Home base shows total/lesson/coding XP, completed coding exercises by help category, a daily goal, streak and chapter mastery.

A chapter mastery badge requires its existing reading/MCQ completion plus both chapter exercises passing all cases. Assisted/reference-supported work counts toward this practice badge; solve categories remain visible separately. Mastery here is an educational completion badge, not measured learning efficacy.

Suggested concepts to revisit come from unfinished chapter practice and exercises completed with help. Previously independent achievements are not downgraded just because the learner reviews a reference later.

## Daily goal and streak

The daily goal is one completed chapter or one fully returned coding check. A valid check can count even when Python reports an error or output is wrong, because debugging is practice. An infrastructure failure, malformed result, wall/CPU stop with no complete case results, a login or hint view does not complete the goal.

Only one activity entry per exercise/day is stored. Repeated practice can maintain a habit without earning repeat XP. Current streak counts consecutive calendar days ending today or yesterday, allowing the learner to practise later today. Longest streak persists. Boundaries use fixed IST (UTC+05:30), not browser-supplied dates. Historical completed lessons receive no invented activity dates or streak backfill.

## Leaderboard display names

Leaderboard participation is enabled automatically. After creating an account, learners complete a separate display-name step using 2–24 letters, numbers, spaces, underscores or hyphens. Email-like names are rejected. There is no participation toggle. The chosen name can be changed later on the leaderboard.

Only chosen display names, XP, level, rank and an is-me marker appear in the response. Account IDs, sign-in names, emails, code and help history are excluded. Equal XP shares a competition rank (for example 1,1,3). Name/internal ID only provide stable ordering within ties, not a higher rank. The API returns at most three learners, with the viewer's own rank returned separately even when outside the top three. There is no additional top-ten/top-twenty list.

The three learners receive podium cards; ties can share a medal/rank. No fake learners are inserted into the real database. The leaderboard is all-time, not a weekly competition.

Home base includes the same standings beside the recommended lesson on wide screens, stacking below it on mobile. A raised champion podium, gold/silver/bronze styling, initial avatars, medals and ordinal places replace plain rank labels. A separate Your standing card remains visible even outside the podium. The full leaderboard uses the same shared presentation; its display-name settings remain available below the standings.

Existing accounts without a ready public name receive the display-name step on their next sign-in/reload. Existing chosen public names are preserved. Previously hidden/unconfigured profiles remain unnamed in the public response until the learner confirms a valid name; the system never invents an alias from an account name or email. Incomplete setup survives refresh without recreating the account or resetting XP.

## Weekly quests

One authored quest becomes active each Monday at midnight IST. Four types rotate: variable bonus, conditional gate, loop total and dictionary counts. Starting values vary. Each weekly ID has its own three public cases, hints, reference and once-only 30/25/5 reward.

Only the active week's quest can receive new submissions/help. Past earned XP remains. Reload when a quest changes; old drafts remain stored but the old weekly quest is no longer available for new grading. Rotation requires no scheduler, provider call or generated content.

## Architecture and checks

- Additive tables in the existing account DB: coding_progress, learning_activity and public_profiles. No user/session/progress reset.
- backend/app/engagement.py owns reward transactions, summaries, streaks and ranking privacy; weekly.py owns trusted quest variants.
- Practice identity headers must match the current authenticated cookie. Stale/mismatched identities cannot credit a different account. Authenticated state changes require a trusted Origin. Expired cookies without an identity header do not block guest practice.
- Help-bearing responses and private/community responses use no-store caching. A reference GET records issuance before returning code; the app fetches it only after an explicit reveal action.
- The API and worker still never execute learner code on the host. All parsing/substitution/execution remains in the restricted Docker container. Existing limits and fixed private transport stay unchanged.
- The leaderboard aggregates local SQLite records in memory; production scale, moderation, stronger competition integrity and shared rate limiting need separate review.

Run normal backend/frontend suites and the isolated account browser helper as documented in README. New unit checks: backend unittest discover -s tests -p test_engagement.py -v. Optional live evidence: set RUN_LIVE_EXECUTION_TESTS=1 and run test_engagement_live.py while Docker/API/worker are ready. It executes all four authored weekly templates in Docker and feeds captured real case results into reward transactions in a temporary account database. It neither executes source on the host nor writes test users into the real database.
