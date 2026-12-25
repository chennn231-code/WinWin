# Invitation Grant Profile / Delegation Ceiling Review

Date: 2026-10-09, Asia/Taipei. Recommendation: **OPTION A - INVITATION-SAFE PROFILES**. Gate: **READY FOR HUMAN PROFILE REVIEW**, not implementation approval. Accepted two-party invitation materialization model remains unchanged. No 021, schema, permission, RPC, UI or production modification.

## A. Preflight

Branch `codex/winwin-next-development`; HEAD `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`. Staging clean. Four expected untracked reviews at start; no unexpected tracked change. All 001-020 manifest hashes PASS. Review documents preserved. This round inspects contracts/tests; no runtime regression.

## B. Existing Authority Bundle Inventory

| Finding | Classification | Evidence / boundary |
| --- | --- | --- |
| `winwin_grants`, capability/scope mapping rows and complete-path resolver | CANONICAL | 009 defines individual Grant paths, not reusable approved profiles or delegation authority |
| `v2_grant_templates`, template capabilities, version/status/immutability | LEGACY | Migration 008:276-555; role/purpose-aligned older v2 model, not canonical WinWin profile permission |
| v2 invitation role-derived Grant materialization | LEGACY | Migration 007 accept_v2_invitation; never promote role classification into canonical authority |
| `MockRoleGrant`, Prototype proposedCapabilities and invitation state | PROTOTYPE | `app/src/v2/types/prototype.ts`, `state/invitationWorkspaceState.ts`; simulated state, not trusted policy |
| Fixture capability arrays and alternative Grants | TEST-ONLY | Canonical slice fixtures/security tests; establish behavior, not approved grant bundles |
| Typed invitation terms/authority ceiling and reviewed capability semantics | DOCUMENTATION-ONLY for formation/profile policy | Product contract invitation section; human-approved formation direction; canonical materialization/profiles not implemented |

No canonical approved invitation-profile registry or general delegation engine was found in 009-020. Possession, historical issuer and hard-coded fixtures do not establish profile proposal rights.

## C. Canonical Collaborative Operations

Normal exact assignee workflow: read CASE_SHARED source/work -> be separately assigned -> Accept -> Start -> Complete. Assignment requires a manager's ACTION_CREATE+ACTION_ASSIGN/CASE plus read; this does not belong in the invited worker profile. Assignee must have exact active Member and current ACCEPT/read, then START/read, then COMPLETE/read, independent of Relationship label. Contracts: Action assignment (target eligibility), acceptance, start, completion; SQL 013-016. Completion neither resolves a Question nor certifies care outcome. Invitation acceptance never auto-assigns/accepts/starts an Action.

## D. Minimum Capability / Scope Needs

Proposed worker operation matrix: RECORD_VIEW/RECORD; ACTION_ACCEPT/RECORD; ACTION_START/RECORD; ACTION_COMPLETE/RECORD. These support one full existing responsibility progression, not administration. No need derived from this flow for CARE_UPDATE_CREATE/CORRECT, QUESTION_ASK/ANSWER/RESOLVE, ACTION_CREATE/ASSIGN/REASSIGN, ACCESS_INVITE/REVOKE or CASE mutation scope. Other workflows need separate reviewed profiles, not automatic additions.

Critical privacy limitation: RECORD scope is not an object-ID or assigned-record-only scope. Current `winwin_list_actions` and care-update read APIs can expose authorized CASE_SHARED records in that Case; mutations remain exact-assignee guarded. This matrix must be approved with that real read surface disclosed. An assigned-only product requirement would not fit unchanged APIs and must not be advertised as satisfied.

## E. Option A Evaluation

Small centrally approved invitation-safe closed set. Authority basis would be a HUMAN-APPROVED rule that ANY current ACCESS_INVITE/CASE holder may propose ONLY designated invitation-safe versions, subject to current profile eligibility, periods and recipient acceptance. It is not true today merely because a profile is hard-coded. This rule replaces arbitrary delegation composition with a product-defined ceiling independent of proposer capability possession.

Benefits: least privilege, understandable recipient terms, direct auditing by immutable version, no recursive delegation, minimal new policy surface. Risk: a global safe designation distributes the profile's actual Case read/work surface to any exact approved invitee of any valid inviter; Human Review must explicitly accept that. Administrative or special-purpose profiles must not be silently added. Recommend this only for the narrow proposed worker profile, not an existing registry of supposedly safe bundles.

## F. Option B Evaluation

Closed profiles with explicit profile-specific proposal authority can restrict sensitive profile classes. Better isolation when different proposers should offer different access; needs new reviewed permissions/mappings and lifecycle checks. Appropriate future choice for higher-privilege profiles, but no present worker-flow contract demonstrates a need for those distinctions. Do not implement unused hierarchy or roles now.

## G. Option C Evaluation

General arbitrary delegation requires exact tuple/period evidence, lineage, issuance governance and potentially recursive limits. More flexible but larger correctness/audit burden and less understandable consent. Repository does not establish it as canonical architecture or a necessary normal worker requirement. Not recommended for this MVP.

## H. Recommended Delegation Model

**OPTION A - INVITATION-SAFE PROFILES**, CONDITIONAL on Human approval of both (1) the exact matrix/read surface and (2) who may propose it: every valid same-Case ACCESS_INVITE holder. This is a recommendation, not a declaration that the delegation blocker has already cleared. A closed server profile is sufficient only when its proposal-authority rule is explicitly approved. If Human rejects this global authority for the read surface, revisit B rather than clone proposer capabilities.

## I. Proposed Profile Matrix (Not Final Vocabulary Or Seed Data)

One candidate product-specific worker profile, working label 'responsibility collaborator'; final ID/version and any period limits are Human decisions.

| Operation | Capability | Scope | Actual boundary |
| --- | --- | --- | --- |
| View care/work information | RECORD_VIEW | RECORD | Current CASE_SHARED visibility; not assigned-only |
| Accept assigned responsibility | ACTION_ACCEPT | RECORD | Exact assignee Member/Identity/cycle/version |
| Start accepted responsibility | ACTION_START | RECORD | Persisted acceptance, exact current assignee |
| Complete started responsibility | ACTION_COMPLETE | RECORD | Persisted start, exact current assignee |

Proposer cannot add/remove arbitrary tuples, choose a hidden administrator expansion, or derive capabilities from type/purpose. No CASE scopes or authority-management capabilities in this candidate. No final profile contents implemented.

## J. Relationship Type Separation

FAMILY/PROFESSIONAL_SERVICE/OTHER are formation context, not permission role templates. The proposed worker profile may be selected only under its proposal rule, regardless of classification. SELF/bootstrap remain excluded. Professional verification is independently scoped and not asserted by this profile or recipient consent.

## K. Profile Versioning / Terms Binding

Bind immutable profile_id+profile_version+exact canonical expansion digest AND exact recipient/Case/type/purpose/period terms. A version change creates new terms requiring new proposal/acceptance; never recompute an old accepted version using today's contents. Pending invitations require a still-permitted version at acceptance; retirement may deny pending materialization but does not silently mutate existing Grants. Materialization retries return the original accepted result, with no duplicate facts; any future profile retirement effect on receipt replay needs an explicit retry contract, not retroactive rewriting.

Canonical capability/scopes tables currently express sets per Grant, whose combinations apply within that Grant. Future profile grouping must exactly preserve reviewed tuple expansion: do not combine multiple scopes/capabilities into an unintended Cartesian expansion. Candidate uses only RECORD, so this hazard is avoided. Other profiles must preserve exact proof grouping.

## L. Acceptance-Time Revalidation

Under Case-first stable locks and post-lock server time: current proposer selected-Identity/account proof; complete ACCESS_INVITE/CASE; current approved profile version and proposer permission to offer it; invitation availability; exact intended recipient ownership/credential; unchanged terms; lawful target Member/Relationship/Grant periods. Fail closed on any missing/expired/suspended authority or profile mismatch. Creation-time proof and valid token alone are insufficient. Recipient consent cannot override a revoked proposal privilege.

## M. Active Membership Collision Policy

Reuse is schema-compatible: one active Member projection per Identity/Case (`010:12-22`), multiple child Relationships allowed, no requirement that Relationship proposer equal Member issuer. Reusing exact Member must not overwrite 019 provenance or manufacture a new Member issuance record. 019 itself is create-only DIRECT_GRANT; an invitation materializer must not pretend it is that workflow.

- A No effective active Member: new accepted invitation Member generation is the candidate; no immediate access before timing/prerequisites. Pending-generation dedup policy still requires a specific invitation contract, not assumption that no active projection means no pending row exists.
- B Exact effective active Member: reuse only if its period supports the accepted terms; no extending immutable Member validity or silently shortening accepted service. If incompatible, candidate fail-closed conflict/new proposal, not second active Member.
- C Historical revoked/ended only: never revive; new generation. An expired stale projection must be distinguished from a currently effective active Member; existing activation helper handles stale-period cleanup, preserving history.
- D Concurrent acceptances: serialize Identity/Case/Case decisions, re-read current/pending state and preserve single active projection; one acceptance result per invitation. Do not promise all competing acceptances succeed. Distinct accepted contexts may share one eligible active Member only if duplicate-context/terms rules permit.
- E Existing proposed Relationship: same accepted invitation retry returns original result. A different invitation cannot blindly reuse legacy Relationship or create duplicate same-context active formation; recommend conflict for indistinguishable duplicate formation unless an explicit separate generation/context is approved. No canonical business-key equivalence currently exists; Human must approve the duplicate-context definition before implementation. Type alone is not a uniqueness key.

Future-start when no active Member may create WAITING_START, not a second active projection. If an existing Member is reused, new Relationship/Grants still cannot activate before their own valid_from. These are compatibility findings/proposed edge policies, not a materializer already implemented.

## N. Multiple Relationship Behavior

009 Relationship FK binds exact Member/Identity/Case, while its only path uniqueness includes relationship_id; no unique Member-only constraint. One active Member may therefore have multiple Relationship generations. Reuse Member does NOT imply reuse Relationship. Each valid distinct accepted Relationship needs its own lifecycle and formation evidence. Same-looking row/classification is not consent to a new proposal.

## O. Grant Overlap / Duplication

Canonical Grant schema permits multiple Grants, same capability/scope, different Relationship sources and overlapping periods; no semantic dedup constraint. 017 tests explicitly preserve work when a complete alternative Grant remains. Resolver chooses one qualifying Grant per proof; it forbids capability/scope stitching within an individual proof, but independent VIEW and mutation paths may use different Grants. Aggregate effective authority is not limited to the newest profile.

Proposed distinct-source behavior: when a genuinely separate accepted Relationship is approved, its own profile Grants carry that Relationship/formation attribution; do not relink or reuse another Relationship's Grant as if issued from this formation. Same-invitation retry creates no extra Grant. Within one materialization, no duplicate expansion rows/Grants. Conflicting duplicate contexts should reject before blind new authority, per section M.

Overlap is not harmless: it may prolong effective access after one source ends, preserve work on revocation, or combine independent existing read/mutation rights. Existing rights must not be revoked or rewritten by invitation acceptance. Recipient preview must distinguish new profile terms from existing permissions; profile acceptance does not cap all pre-existing authority. Revalidation must compare exact expansion, no broader scope, no role inference, no period extension, and audit every new source. Reject ambiguous duplicate formation rather than deduplicate by capability text while losing provenance.

## P. Security Analysis

Main gates: approved global proposal rule, version+exact-expansion integrity, actual CASE_SHARED read disclosure, current proposer proof at acceptance, exact recipient consent, immutable result tuple, single active Member, valid temporal bounds, genuine two-party provenance. Neither capability possession, family/service label, prior Member issuer nor trusted executor establishes proposal rights. No direct authenticated authority writes or general profile override. Legacy formation remains unknown; no backfill or inferred consent.

## Q. MVP Complexity Assessment

Recommendation avoids a general-purpose IAM delegation engine: one small centrally reviewed worker profile, explicit globally permitted proposal rule, immutable versions and existing complete-path validation. No arbitrary tuples, recursive delegation, role hierarchy or user-composed policies. Collision, retry and source-audit checks remain essential product consistency, not justification for general IAM.

## R. Decision Gate

**READY FOR HUMAN PROFILE REVIEW**, NOT READY FOR 021 implementation. Human must approve exact worker matrix/read surface, global ACCESS_INVITE proposal permission, periods, Member reuse compatibility and duplicate-context behavior. Existing delegation blocker is cleared only by that approval, not by hard-coding.

Proposer must already have a lawful active authority path. No evidence proves collaborative workflow requires a new SELF path; no bootstrap bypass or initial-admin creation is proposed. If implementation later needs unresolved bootstrap, stop separately. Previously settled durable-next-step stage semantics and two-party formation model remain unchanged.

## S. Git State

Only this new documentation file. Prior four reviews preserved unchanged; all five untracked/unstaged/uncommitted. HEAD/branch unchanged; tracked production SQL, migrations/manifest, capability vocabulary, RPC/RLS/ACL, invitation flow and UI unchanged. No runtime database/container work, commit, push/merge/tag/deploy, reset/clean/stash/checkout. Tests inspected, not rerun; 20/20 migration hashes PASS.
