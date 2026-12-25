# Relationship Issuance Authority Contract Review

Date: 2026-10-09 (Asia/Taipei). Recommendation: **INVITATION MATERIALIZATION** for new collaborative participation. Gate: **READY FOR HUMAN AUTHORITY DECISION**, NOT implementation approval. Earlier BLOCKED - RELATIONSHIP ISSUANCE AUTHORITY remains an implementation gate until Human Review approves a formation contract. No 021 or production changes.

## A. Preflight

Branch `codex/winwin-next-development`, HEAD `4aa1666bc82b6adea1b95d8a98b9c44cfd72988d`. Staging clean; only three previously allowed untracked audit/review documents at start. All 001-020 SHA manifest checks PASS. Documents and implementation are preserved; no reset/clean/stash/checkout. This is source/test/document inspection, not runtime regression.

## B. Relationship Type Inventory

Canonical schema `supabase/migrations/20260830120000_winwin_authority_foundation.sql:188-211` defines SELF, FAMILY, PROFESSIONAL_SERVICE, OTHER. `service_purpose` is nonempty text of 1-500 characters, NOT a closed purpose vocabulary. There is no independent caregiver/coordination type, nor a type-specific consent/issuer policy in this table. Type and purpose never grant authority.

| Type | What existing evidence establishes | What cannot be inferred |
| --- | --- | --- |
| SELF | Canonical classification exists | Identity equals care recipient; unilateral self-provisioning permission; objective/legal self-relationship proof |
| FAMILY | Family participation classification/display context | Verified kinship, legal agency, or third-party right to assert another person's family relationship |
| PROFESSIONAL_SERVICE | Professional service participation context; verification is separate from access | Verified professional credentials, employment/organization authority, or automatically granted service permissions |
| OTHER | General context category | Specific caregiver/coordinator policy or unrestricted delegation |

Recommendation applies to consensual collaborative participation, including family and service participants. It does not redefine SELF as an invitation-only objective fact or invent OTHER subtype policies. Self/bootstrap/objective identity establishment remains excluded until separately specified. Insufficient evidence to justify HYBRID BY RELATIONSHIP TYPE merely from these labels.

## C. Existing Invitation Flow

Product evidence: `docs/winwin/WINWIN_PRODUCT_AUTHORIZATION_DOMAIN_CONTRACT_V1.md:100-104` explicitly defines typed proposal with recipient Identity, Case, Relationship type/label, purpose, scope, capabilities, acceptance window and proposed validity. Acceptance materializes exactly one Relationship, Membership and Grant; future service creates WAITING_START rather than early access. Invalid/declined/revoked/expired/identity-mismatched invitations materialize nothing. Its authority matrix (133-135) distinguishes inviting under typed terms, acceptance using credential+recipient Identity, and future direct Grant issuance capability.

Trace by model, without conflating implementation:

```text
Product contract: authorized proposal -> exact recipient -> explicit acceptance
                -> new Membership + Relationship + Grant from accepted terms
                -> activation/effective access only when prerequisites hold

Legacy v2 backend: issue_v2_invitation -> v2_invitations -> accept_v2_invitation
                -> v2_case_memberships.relationship_kind + v2_role_grants

Canonical WinWin 001-020: no invitation table/materialization command for
                         winwin_case_relationships; 019 direct Membership
                         provisioning explicitly creates NO Relationship/Grant
```

Legacy `20260824220000_v2_access_foundation.sql:314-350` stores inviter Actor/Grant, verified-email recipient binding, role_type, purpose, scope ceiling, starts/ends, credential hash, status, acceptance/expiry and service declarations. Its relationship_kind is derived from role during acceptance, not a separately stored immutable canonical Relationship proposal. 008 adds legacy alignment/templates, not canonical formation provenance. `accept_v2_invitation` authenticates confirmed recipient, token, current invitation and Case governance; it materializes legacy Member/Grant and records acceptance. These mechanisms are useful evidence of invitation intent, NOT interchangeable production rules for canonical Identity/Member/Relationship generations.

Prototype types retain recipient/terms/timing; preview displays inviter, invited role, purpose, scope summary and service dates, with accept/decline (`PrototypeInvitationPreviewPage.tsx:31-34`). Existing `app/tests/v2InvitationWorkspace.test.ts` covers invitation availability/acceptance, recipient binding, future timing and verification behavior. Prototype acceptance is simulated and is not a canonical receipt or credential implementation. Current preview evidence does not prove that every exact canonical Relationship classification/capability is already consented to; that remains a required formation-contract condition.

Conclusion: invitation materialization is explicitly described by product documentation, but canonical runtime has not implemented it. Legacy role-derived creation differs from the newer explicit-type/terms intent. Do not treat fixture inserts, Prototype state or activation events as trusted issuance evidence.

## D. Membership Versus Relationship Formation

019 contract expressly permits trusted DIRECT_GRANT Member provisioning using ACCESS_INVITE/CASE, creates WAITING_START and immutable issuer evidence, and explicitly excludes Relationship/Grant creation or invitation materialization. That actor is the Member provisioning issuer, not automatically a Relationship proposer/former.

One accepted invitation may produce both objects, yet their evidence differs: Membership participation generation comes from approved materialization; Relationship formation records proposed terms PLUS exact recipient acceptance. Copying a single Membership issuer into Relationship provenance would erase the acceptance distinction. Preserve common transaction/correlation where appropriate, not identical authority semantics by assumption.

## E. Direct Provisioning Evaluation

A would be the domain issuer only under a NEW explicitly approved direct-formation policy; service_role is merely executor. Existing ACCESS_INVITE does not establish unilateral Relationship creation, and ACCESS_GRANT does not exist in canonical vocabulary. Consent cannot be inferred from membership provisioning or activation.

Third-party creation could falsely attribute family/service participation, associate someone with sensitive Case context and imply obligations they never accepted. Future unilateral termination by that same actor is also unestablished. Supporting direct formation would need explicit type/target authority, consent exceptions and possibly new vocabulary/workflow; these cannot be derived from helper availability. No recommendation to bypass the accepted blocker with direct provisioning.

## F. Invitation Materialization Evaluation

Inviter proposes a Case participation context under authorized typed terms; exact recipient accepts those disclosed terms; trusted transaction forms the Relationship. The inviter is proposal author, recipient is consenting participant, and transaction is executor/materialization evidence, NOT a domain person. No one field called original issuer adequately describes all three roles.

Acceptance is formation consent only for the exact terms actually presented and bound to the acceptance; it does not verify objective kinship, professional qualifications, legal agency or an organization's endorsement. Changed terms require a fresh proposal/acceptance, not silent expansion. Identity-mismatched, unavailable or not-yet-acceptable invitations cannot form anything. Future service may be accepted now without immediate authority.

## G. Two-Party Provenance Evaluation

Recommend immutable formation evidence containing exact Relationship/Member/Identity/Case, proposal/invitation ID and terms version/digest, proposer Identity+Member and authorized Grant path/time, exact accepting recipient Identity and authenticated account/Actor evidence, acceptance server time, materialization server time, transaction correlation and receipt/result IDs. Acceptance need not require a pre-existing Case Membership; record the newly materialized recipient Member as result, never fabricate a prior one. Proposal receipt is not acceptance proof; activation receipt is not formation proof. No unnecessary email/raw token duplication in provenance; credentials remain controlled delivery/authentication material.

Reuse immutable typed FKs, ACL/RLS, server time, atomic receipt and replay patterns from 019, but NOT its single-issuer domain shape. The purpose is formation provenance, not guaranteeing a future original-issuer termination rule.

## H. Consent / Integrity Risks

Recommend explicit target control because third-party family/service assertions can be incorrect or sensitive. Minimize proposed data; recipient sees enough masked Case context and exact Relationship/purpose/period/permission terms to decide, without exposing unrelated Case records before authorization. Refuse/withdraw must not generate formation facts. Acceptance is not blanket consent to unknown future scopes or responsibility assignment. No legal conclusion is made.

## I. Capability Vocabulary And Decision

- ACCESS_INVITE is canonical; 019 currently uses CASE scope for direct pending Member provisioning. Product invitation semantics support proposing participation, but do not authorize arbitrary direct Relationship formation or delegation of every capability possessed by the inviter.
- ACCESS_REVOKE is canonical; 017/020 use CASE scope plus exact original issuer/current authority for Grant/Member revocation. It is not issuance permission or automatic Relationship ending permission.
- ACCESS_GRANT is NOT canonical; `WINWIN_IA3A_SCHEMA_DECISION_CLOSURE_V1.md:83` reserves it for separately reviewed vocabulary change. Old product spellings INVITE_MEMBER/REVOKE_ACCESS are not new storage aliases.
- RECORD_VIEW/CARE_UPDATE/QUESTION/ACTION capabilities authorize their own record/work operations, not Relationship formation. ACTION_ASSIGN creates responsibility, not participation or consent. No RELATIONSHIP_CREATE/ISSUE capability is implemented.

Recommend **capability decision Option 3: invitation acceptance workflow materializes formation**, not a single-actor direct authorization. Candidate proposal gate uses a current complete ACCESS_INVITE+CASE path, with an explicit reviewed allowable-terms/delegation ceiling; this is a proposed contract for invitation formation, NOT an automatic expansion of 019. Recipient acceptance uses current Account/Actor/Identity ownership plus exact bound invitation credential, not a pre-existing Case Grant. Human Review must approve proposal permissions and when inviter authority must be re-proved at acceptance. Recommend revalidation at acceptance to avoid stale invitations granting authority; a mere valid token is insufficient. No new vocabulary is suggested solely to make direct formation convenient.

## J. Creation Versus Activation

Candidate: PROPOSED is the invitation's conceptual stage, NOT a new canonical Relationship lifecycle event. Successful acceptance atomically materializes a NEW Relationship row, exact Membership and approved Grant facts plus immutable formation evidence. Bare row insertion is not trusted issuance; accepted materialization is the formation fact.

ACTIVATED remains a separate lifecycle transition requiring existing active Member/valid-period prerequisites. If eligible at acceptance, formation and activation may occur in the same transaction but remain distinct evidence. If start is future or other prerequisites are pending, form accepted context without activation/access, retain existing WAITING_START Member rules. Do not invent a Relationship WAITING_START/PROPOSED event or equate delayed executor activation with proposer identity. Exact pending/activation scheduling mechanism remains implementation design after authority approval; no worker is authorized here.

## K. Scenario Analysis

- A Family caregiver: A proposes family-care participation; B views exact terms and accepts; trusted materialization forms B's context. This does not certify kinship or assign an Action automatically.
- B Professional/service: same proposal+acceptance formation pattern; separately required verification/period/approved scope conditions still apply. Invitation acceptance alone does not confer professional status or organization authority. No evidence requires a different single-issuer model.
- C Incorrect classification: B must see classification/purpose before acceptance and can refuse; correction requires a new reviewed proposal, not mutating already accepted provenance. Prototype role preview is evidence of intent, not proof of exact canonical disclosure implementation.
- D Legacy: formation provenance unknown; future provenance-dependent policy denies/fails closed, with no inference from events/issuers. No backfill.
- E B wants to leave: recipient-initiated leave is distinct from proposer termination; current ACTION_RELINQUISH, if applicable to work, does not authorize ending Relationship. No new leave command or responsibility cascade is implied.

## L. Recommended Model

**INVITATION MATERIALIZATION**. Product typed-invitation contract directly supports it and consent avoids unsupported unilateral attribution. Recommend two-party formation provenance rather than force a single original Relationship issuer. SELF/bootstrap and unspecified OTHER exceptions remain out of scope; do not invent hybrid-by-type policies. Human Review can accept/reject this narrow collaborative-formation recommendation without approving all Relationship origins.

## M. Candidate Authority Contract For Human Review

| Item | Candidate decision |
| --- | --- |
| Formation trigger | Successful authenticated exact-recipient acceptance of current valid typed proposal |
| Domain actors | Authorized proposer Identity/Member; consenting recipient Identity; executor not issuer |
| Required capability | Proposer ACCESS_INVITE under explicitly approved terms/delegation ceiling; no unilateral Relationship authority |
| Required scope | Complete CASE path; accepted resulting Grants may not exceed reviewed ceiling |
| Consent | Explicit acceptance of exact displayed version/digest; no implicit consent from Member provisioning |
| Creation point | One atomic accepted materialization of Member/Relationship/approved Grants/provenance/receipt |
| ACTIVATED meaning | Separate authority prerequisite transition, not original formation identity |
| Provenance | Two-party proposal+acceptance evidence, exact resulting tuples, authority paths, server times, receipt/correlation |
| Legacy | Unknown remains unknown; no attach-existing inference or synthetic acceptance |

Additional required Human decisions: canonical invitation proposal field/permission ceiling, inviter revalidation at acceptance (recommended), professional gating and pending activation boundaries, and whether provenance-only implementation is feasible without first implementing approved invitation materialization. A new private direct helper alone would NOT implement this selected model. These are explicit implementation prerequisites, not a reason to fabricate authority now.

## N. Legacy Behavior

Every existing canonical Relationship without trustworthy formation evidence remains unknown. Never map old v2 accepted rows, Member/Grant issuer, activation actor, earliest event, Case creator or service-role logs to synthetic canonical consent/provenance. Two-party evidence must be prospective.

## O. Future Termination Implications

Single 'original issuer may terminate' is no longer automatically justified: proposal+acceptance creates two-party evidence, not unilateral ownership. Distinguish proposal withdrawal before acceptance, recipient leave, ending collaborative/service participation and revoking a particular access path. 017/020 revoke policies do not decide those rights. No termination, expiry or closure implementation/policy is approved by this review; HYBRID durable-next-step support remains independently settled.

## P. Decision Gate

**READY FOR HUMAN AUTHORITY DECISION**: sufficient product evidence for a clear invitation/materialization candidate. NOT READY FOR 021 IMPLEMENTATION. Await Human approval of the candidate and remaining terms/authority checks; the previous issuance implementation blocker is not bypassed. A provenance prerequisite may need to become an approved prospective formation workflow rather than a unilateral issuer table.

## Q. Git State

Only this new review is added; original three review documents unchanged this round. All four remain untracked/unstaged/uncommitted; HEAD/branch unchanged, no tracked production changes. No migration/schema/capability/RPC/ACL/RLS/UI/invitation modification, backfill or runtime database operation. No commit/push/merge/tag/deployment. Existing tests were inspected, not rerun; only 20 migration integrity checks executed and passed.
