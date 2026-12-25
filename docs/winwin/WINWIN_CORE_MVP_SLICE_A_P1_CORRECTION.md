# Slice A P1 correction — Auth mutation serialization

Scope: fix the rejected Auth race, necessary family-facing wording and repeatable acceptance evidence. No Slice B, schema or authorization expansion.

## Root cause and red evidence

The installed Supabase Auth SDK saves a successful login Session before resolving `signInWithPassword`. Workspace refresh previously reset the UI `busy` flag, admitting B while A was still pending. B could complete first, then A could overwrite both SDK storage and the displayed account. Request-generation checks after `await` do not undo SDK storage mutation.

Two real-SDK tests first reproduced the failure (focus and visibility-refresh paths) before changing production code. The red JSON and pre-fix source hashes are saved under `/private/tmp/winwin-slice-a-p1-evidence/red/`. Their transport is synthetic and never sends credentials to a real server; SDK Session storage is real in-memory SDK storage.

## Correction

`session.ts` owns a WeakMap coordinator per shared Auth client. Login and signup acquire a mutation lock that Workspace refresh cannot change. The lock outlives controller/component unmount. Auth events during a mutation clear protected content but do not load a provisional account. Completion reconciles by reading the actual SDK Session. Failure and exception release the mutation lock after the SDK call settles.

Logout clears content immediately and, if necessary, queues behind a pending login/signup. This prevents a late SDK login from saving a Session after logout. Failed logout stays locked with an executable retry. Merely racing an SDK promise against an application timer would be unsafe: it does not abort the underlying SDK request. A genuine SDK timeout/rejection releases the lock; a still-unsettled call is not falsely declared cancelled. No separate client or shared Auth configuration was introduced.

This protects Core-owned mutations through the shared coordinator, not arbitrary calls made by unrelated runtimes or another browser profile. Existing SDK account events remain authoritative once no Core mutation is pending. Protected data is still request-generation isolated.

## UX

Use 電子郵件驗證 and 此功能尚未開放. The first-account screen explains that setup does not join a Case or grant access. Recovery provides 登出並切換帳號 and explicitly says recovery service is not available. RECORD-only entries describe shared records, never permission to view Case basics. Entry pages distinguish the basic-information entrance from shared-record access; internal revoke/capability terminology is no longer a family-facing operation.

## Evidence and independent validation

Run `app/integration/coreMvpSliceA.acceptance.mjs` with a new absolute `CORE_A_EVIDENCE_ROOT`, `CORE_A_PLAYWRIGHT_MODULE` and optionally `CORE_A_BROWSER_EXECUTABLE`.

The runner exports HEAD `91d053207215f36ec19873ade3b236384374c7f1` and overlays only its explicit Slice A allowlist. It never copies the original 34 dirty Prototype changes or either director report. Installed dependencies are copied as a declared dependency, with a full dependency-file hash inventory; package manifests/lockfile come from HEAD. The exact original 23-file migration manifest is exported as a hashed verifier input because the archive has no Git directory.

Evidence includes the complete exported source inventory, dependency hashes, tool versions, exact commands and cwd, JSON unit results, typecheck/build logs, database snapshots/SQL output hashes, fresh-install/upgrade/Auth/Workspace/Prototype assertions, browser request-lock and actual-storage checks, final exit status, cleanup records and a post-run source recheck. Original logs containing platform startup keys are not published. Only synthetic local test data is used.

The database verifier creates uniquely named temporary local projects and stops only its own stacks. Exported source and non-secret evidence are retained for review. No commit, push, merge, deploy, public confirmation-policy change, frozen Migration edit or production data operation is part of this correction.

Public deployment still requires real email-confirmation/callback delivery, password reset/account recovery, operational settings and separately reviewed system-wide Session revocation guarantees. A passed isolated acceptance run is not a public-deployment claim.
