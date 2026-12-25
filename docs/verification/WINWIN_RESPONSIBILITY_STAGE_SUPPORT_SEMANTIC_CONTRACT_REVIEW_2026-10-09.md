# Responsibility Stage Support Semantic Contract Review

Date: 2026-10-09, Asia/Taipei. Documentation-only semantic review. Recommendation: **HYBRID - DURABLE NEXT-STEP LOSS**. Narrow gate: **STAGE SEMANTICS RESOLVED**. This is not implementation approval, a 021 contract, or evidence that all authority-loss sources already close cycles. No runtime tests were executed this round.

## A. Preflight

Branch `codex/winwin-next-development`; HEAD `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`; staging clean. Only the two explicitly permitted untracked audit documents existed initially. All 001-020 migration hashes passed; 020 remains unchanged. Resolver finding remains NOT A DEFECT; no repair slice is proposed.

## B. Canonical Responsibility Lifecycle

Canonical progression is ASSIGNED/1 -> ACCEPTED/2 -> IN_PROGRESS/3 -> COMPLETED/4. Base `winwin_responsibility_cycles` stores immutable ASSIGNED/1 and ended_at constrained NULL (`013:24-40`); typed immutable acceptance/start/completion tables derive later stages. Stored base ASSIGNED is not an assertion that the effective stage never advances.

`winwin_responsibility_cycle_ends` is a separate irreversible terminal fact for unfinished versions 1-3; current reason is ACCESS_REVOKED. It does not delete or update the old work facts. Ended cycles project NEEDS_REASSIGNMENT; that display can also arise from an unended authority gap, so the label is not an end fact. `winwin_responsibility_successors` explicitly links an ended predecessor to a new ASSIGNED/1 cycle; current listing selects the leaf, history retains predecessors. No canonical cancellation, relinquish, active takeover, mutable REASSIGNED cycle state or generic supersession command exists. ACTION_REASSIGNED is an event/edge operation, not a new progression stage. COMPLETED is terminal and cannot reopen or receive an access-loss end.

## C. Stage -> Next Required Transition Matrix

| Effective stage | Next progression | Required current authority | State prerequisites |
| --- | --- | --- | --- |
| ASSIGNED/1 | Accept | ACTION_ACCEPT/RECORD + independent RECORD_VIEW/RECORD | Exact current assignee, expected version 1, no acceptance/end |
| ACCEPTED/2 | Start | ACTION_START/RECORD + independent RECORD_VIEW/RECORD | Same exact assignee and persisted acceptance, expected version 2, no start/end |
| IN_PROGRESS/3 | Complete | ACTION_COMPLETE/RECORD + independent RECORD_VIEW/RECORD | Same exact assignee, persisted acceptance/start, expected version 3, no completion/end |
| COMPLETED/4 | None | Reader authority for visibility only | Immutable terminal history |
| Explicit end/1-3 | No further work on old cycle | Separate current caller reassignment and new-target eligibility | Explicit successor workflow, never old-cycle revival |

Evidence: acceptance SQL `014:113-128`; start SQL `015:120-142`; completion SQL `016:127-146`; corresponding contracts. The authenticated account must own the selected Identity for commands. Versions/exact participant/cycle and end guards are separate from capabilities. Replay can return a previous operation but cannot constitute a new progression; new-key repeat work conflicts. ACCEPT cannot start an ACCEPTED cycle; START cannot complete an IN_PROGRESS cycle.

## D. Visibility Semantics

Viewer visibility is its own current account/Actor/Identity ownership plus complete RECORD_VIEW/RECORD path for CASE_SHARED content. It is NOT derived from historical participation, assignee next-step capability, or prior audit proof. An authorized different reader may see an unsupported/ended cycle; a former participant without current read authority may not. See `016:76-78`, history RPC `018:160-174`, and start/completion contracts.

## E. Listing Retention Semantics

All unfinished listing eligibility also requires the assignee's exact Membership VIEW/RECORD path and no explicit end: ASSIGNED uses ACCEPT; ACCEPTED uses ACCEPT OR START; IN_PROGRESS uses START OR COMPLETE (`016:63-75`, patched by 017). It controls projected stage versus NEEDS_REASSIGNMENT, not row existence or historical retention. Loss of assignee eligibility does not delete the Action from an otherwise authorized viewer's query; completion remains COMPLETED even after assignee authority loss. History has its own reader gate and retains all attributed facts.

The same `eligible.valid` is also combined into can_accept/can_start/can_complete; start/complete independently require their own capability. This couples projected continuity and control hints, but does not bypass command authority. `ActionAcceptanceButton.tsx:31` selects the corresponding server can* field; frontend flags are additional gates, never permission.

## F. Operational Support Semantics

For unfinished stage s, define NextCap(s)={1:ACTION_ACCEPT,2:ACTION_START,3:ACTION_COMPLETE}. Supported(c,t) means at least one currently valid complete NextCap(s)/RECORD path AND one independently valid complete VIEW/RECORD path for the exact assignee Identity/Membership/Case. Each proof is internally correlated to one Grant; different Grants may supply the independent proofs. Every Member/Relationship/Grant period, active Member projection and latest Relationship/Grant activation is checked. A login/session need not be presently open for a responsibility to be supported; caller authentication/ownership is re-proved when executing work.

Past ACCEPT on stage 2 and START on stage 3 cannot satisfy Supported. Persisted earlier facts satisfy historical progression prerequisites, not current authority. A valid new exact-Membership START/read or COMPLETE/read path need not retain earlier capabilities (start/completion contracts; replacement-path tests).

## G. Existing Semantic Drift: Evidence And Correction

Not LEGACY / UNEXPLAINED: `WINWIN_ACTION_START_SLICE_CONTRACT_V1.md:27` explicitly calls its broader predicate a supported-stage continuity projection, says retaining ACCEPT alone never permits starting, and explains preserving prior accepted projections. The completion contract at line 19 explicitly allows START OR COMPLETE continuity while requiring COMPLETE/read for completion. `git show 9cff952:<start contract>` and `git show 1abfb55:<completion contract>` confirm these explanations were present at introduction, not retrospective inference.

ASSIGNED has no capability discrepancy. ACCEPTED and IN_PROGRESS intentionally distinguish retained-stage projection from next-step executability. The word 'supported' has been used for both, creating naming/interpretation drift, not a proven security defect. The prior closure review's claim of no explanatory contract evidence was incorrect and is corrected there.

017 Grant revocation contract expressly uses next mutation per stage after a revoke; SQL implements ACCEPT/START/COMPLETE plus VIEW and checks alternatives. This is a documented durable-source workflow, distinct from a passive list query. Tests verify replacement START without ACCEPT, replacement COMPLETE without old capabilities, stage preservation, alternative support, no revival after end and all three old commands denied after regrant. Some copied test assertion strings say 'start' in completion tests; actual commands/can_complete assertions and contract, not the wording alone, establish coverage. No inspected test asserts that passive loss of next capability must itself persist an end. UI reassignment is gated by NEEDS_REASSIGNMENT but backend still requires an end fact: display alone is insufficient.

## H. Option A - Listing Retention

Benefit: matches passive existing stage-continuity projection, avoids irreversible ends on transient unavailability and preserves prior stages. Risk: ACCEPTED with ACCEPT+VIEW but no START and IN_PROGRESS with START+VIEW but no COMPLETE remain visibly staged yet cannot progress. Such a cycle can stall indefinitely if capability never returns. It is not necessarily 'forever' unable merely because it is blocked now; restoration may occur. Using this broader predicate for durable closure would diverge from 017 and leave its documented recovery purpose unresolved.

## I. Option B - Next-Step Executable

Benefit: matches actual transition guards and 017's next-mutation survival rule. Residual old capabilities cannot conceal inability to proceed. Risk if treated as an unconditional trigger: a passive query gap, temporary binding/session issue or failure to fetch authority could create an irreversible end, even when authority is restored shortly. No absence inferred from network/error results is a valid negative authority proof. False closure is also possible if alternatives are not checked, wrong stage is used, or time/locks are stale. Evaluate at a valid serialized database snapshot, not frontend state.

## J. Temporary Versus Durable Loss

Existing source lifecycles distinguish named SUSPENDED from ENDED, REVOKED and validity expiry. IMPORTANT: `010:306-307` permits Relationship absent->ACTIVATED and ACTIVATED->SUSPENDED/ENDED only; SUSPENDED cannot reactivate through this helper. Member and Grant helpers likewise do not implement resume. Therefore 'temporarily SUSPENDED then resume the same generation' is NOT a current feature. Do not invent a resume transition or claim suspension is time-bounded.

Nonetheless source lifecycle invalidity and responsibility closure are separate: trusted private helpers write source events/receipts, not cycle ends; public issuer Grant/Member revoke workflows deliberately create irreversible end facts. This gives evidence for explicit-trigger versus passive-gap separation. For this contract, exclude SUSPENDED as an automatic persistent-closure trigger EVEN THOUGH the current generation cannot resume; this is a clearly stated conservative policy exclusion, not a claim that suspension is automatically recoverable. A new valid Relationship/Grant on the same active Membership may restore next-step support; suspended Membership itself cannot support the old cycle via another Membership.

Eligible durable trigger kinds are explicit Membership REVOKED, Grant REVOKED, Relationship ENDED, and Relationship valid_until expiry. 'Durable' describes the lost source fact/generation, not a promise that the person can never obtain another path. Query/transport errors, logout, unavailable UI flags, no assignee session and SUSPENDED are not those triggers. Member/Grant expiry and other lifecycle kinds are not silently added to scope; they need separately approved integration. Existing public 017/020 implement only their revoke causes; trusted private revoke helpers and Relationship expiry do not yet supply the same atomic guarantee.

If next capability temporarily disappears without a qualified terminal-source trigger, work denies but no irreversible closure is inferred. Restoring a same-Membership complete path can allow progression on an unended cycle. If a qualified durable-source workflow closes the cycle, later regrant cannot resurrect it; explicit successor reassignment is necessary. This irreversible trade-off is already documented/tested for 017/020, and is chosen for future qualified endings, not for every observed gap.

## K. Multi-Path Behavior

All valid exact-Membership alternatives must be considered. After R1 ends, R2 supplying START/RECORD plus an independent complete VIEW path preserves an ACCEPTED cycle; a START Grant lacking read support is insufficient. Another Membership of the same Identity never substitutes. Resolver's one-active-Member invariant remains intact; historical assignment proof Relationship is not a perpetual exclusive source. Missing old capabilities do not matter when next-step proof succeeds.

Source targeting and current support are distinct: target only exact affected Member/Identity/Case candidate cycles, then evaluate remaining support. Do not use unrelated Relationship ending to indiscriminately reconcile the entire Case or Identity. 017 currently checks target-member unfinished cycles without storing a before/after dependency comparison; this review does not claim it proves a unique historical causal source. Future Relationship integration must retain genuine exact cause linkage and avoid opportunistically attributing unrelated pre-existing gaps to R. Source-evidence/causal selection is an implementation prerequisite, not a reason to replace the settled next-step predicate with listing retention.

## L. Reassignment Consequence

Closure preserves assignment/work/audit and creates one immutable end, not a successor. 018 requires end at exact version 1-3, no successor, no completion anywhere on Action, caller current ACTION_REASSIGN+VIEW and target exact ACCEPT+VIEW. Only that separately authorized command creates the unique edge, new ASSIGNED/1 cycle, events/audit/receipt. New assignee must Accept, Start and Complete again. Never auto-select, transfer, accept or start. Completed, pre-ended, predecessor history, another Membership and historical audit proofs remain untouched.

## M. Recommended Semantic Contract

**HYBRID - DURABLE NEXT-STEP LOSS**. Operational support is next-step executable authority plus required read support. Passive listing continuity is not an operational support declaration and is not a closure trigger. A qualified durable source-loss workflow may persist closure only for its exact affected unfinished participant cycles with no remaining operational support after the loss, under locked current-state validation. No automatic closure on SUSPENDED or transient failures. Once created, end is irreversible even if new capability later returns.

Evidence supports this combination rather than blindly adopting the proposed principle: actual stage progression guards establish next capability; intentional broader list contracts establish retention's different purpose; 017 establishes qualified durable revoke + next-step evaluation + alternative paths; 020 and 018 establish irreversible history-preserving closure and explicit recovery. Relationship ENDED/expiry extension and suspension exclusion are proposed policy boundaries consistent with that pattern, not claims of existing implementation.

## N. Exact Proposed Invariant

For an exact affected Identity/Membership/Case cycle at unfinished version 1/2/3, persistent closure is eligible only in a qualified durable-source-loss workflow when locked post-loss validation proves no pair of complete current paths provides RECORD_VIEW/RECORD and respectively ACTION_ACCEPT/ACTION_START/ACTION_COMPLETE/RECORD for that same Membership, with no completion, existing end or superseding successor; passive failures and SUSPENDED alone never satisfy this eligibility.

This is eligibility, not sufficient authorization or permission to write an end. Known cause evidence, executor authority, safe time and transaction/source guards remain necessary. Test cases: stage-old-only => operationally unsupported; next-only+VIEW => supported; alternate exact-Member paths => preserve; other-Member-only => unsupported; transient/SUSPENDED => no new end; qualified durable loss+no support => candidate; completed/pre-ended/history => untouched; regrant-after-end => no revival.

## O. Relationship-Termination Impact

An authorized explicit ENDED workflow would target exact Relationship Member/Identity/Case candidates, preserve any remaining next-step+VIEW support, and end only qualified unsupported unfinished cycles. It must not use the broader list predicate or close all Case work. Expiry truth remains valid_until; system reconciliation must not fake revoke/manual ENDED/human actor. No expiry worker or attribution/schema design is approved by this stage review.

## P. Remaining Prerequisite

Trustworthy prospective Relationship issuer provenance and target-specific termination policy remain a separate prerequisite; existing origin remains unknown. Never infer from Member issuer, Grant issuer, activation actor or Case creator. Also pending: genuine cause linkage/source extension, explicit versus expiry attribution, cutoff/recording-time semantics and trusted executor/reconciliation transaction contract. 021 is not ready merely because stages are settled.

## Q. Decision Gate

**STAGE SEMANTICS RESOLVED** for this review's recommended contract. No production listing rewrite or broad lifecycle change is authorized. No resolver repair. Further policy approval and prerequisites precede any 021 implementation; the resolution is deliberately narrow.

## R. Git State

Only one new semantic review and a corrective note in the permitted prior closure review; the first audit is unchanged this round. All three documents remain untracked/unstaged/uncommitted. HEAD/branch unchanged; tracked production implementation, migrations, manifest, frontend, RPCs, RLS/ACL and tests unchanged. No database/container execution this round, commit, remote operation, reset/clean/stash/checkout or deployment.
