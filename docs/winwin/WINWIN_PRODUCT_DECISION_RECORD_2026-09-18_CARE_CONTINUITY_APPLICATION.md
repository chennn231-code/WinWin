# WinWin Product Decision Record Care Continuity Application

> **Decision date:** 2026-09-18
> **Authority:** Human Product Review
> **Status:** APPROVED FOR PRODUCT GOVERNANCE CORRECTION
> **Decision scope:** Product definition and documentation governance only

## 1. Decision

WinWin retains its core product identity as a cross-role care collaboration and responsibility-continuity platform. The product is governed as two related layers:

### Layer 1 WinWin Collaboration Core

Layer 1 contains the shared collaboration semantics used across WinWin: CareNeed, Care Structure, Membership and authorization, Care Update, Question and Action, Assignment, Acceptance, Completion, responsibility history and Timeline.

### Layer 2 Care Continuity Application

Layer 2 is an application use case built on Layer 1. It includes the question “如果明天我不能照顧呢？” and the related Interruption Scenario, Occurrence, Coverage, Care Gap, Derived Care Backup Plan, Backup Action, Acceptance and Re-analysis flow.

Layer 2 does not redefine the complete WinWin product identity. It must reuse Layer 1 membership, authorization, responsibility, Action lifecycle and Timeline semantics. It must not create a second membership model, authorization model, Action model, Timeline or authority truth.

## 2. Authority and derivation rules

- A Backup Action is a WinWin Action used for a Care Continuity purpose. It follows the ordinary Assignment, Acceptance, In Progress, Completion and outcome boundaries.
- Creating or assigning a Backup Action does not mean that the assignee has accepted responsibility.
- Completing a Backup Action does not by itself prove that the underlying care need was fulfilled or that a related Question was resolved.
- Care Gap and Derived Care Backup Plan are derived results from current authorized state and a specified scenario. They are not independent authority records.
- Re-analysis recalculates a derived view after relevant state changes. It does not prove that care was actually delivered.
- Layer 2 events may be projected into the existing Timeline, but event history does not replace current Membership, Grant, CareNeed, Action or responsibility authority.

## 3. Legacy 備份心 boundary

「備份心」remains an independent historical product and asset source. This decision does not automatically inherit, rename or reclassify its schema, migrations, authority model, UI, data model, data, routes or complete feature set as WinWin.

In particular:

- Migrations 001–006 remain part of the existing 備份心 baseline.
- Legacy Coverage Engine, Scenario, Backup Assignment and handoff assets remain historical or regression references.
- Similar terminology does not authorize direct mapping from legacy entities to WinWin CareNeed, Action, Responsibility Cycle, Outcome or authority entities.
- Any future Production persistence for the Care Continuity Application requires separate domain, authorization, schema, migration, RLS, RPC and operational review.

## 4. Effect on existing product governance

This decision is the authoritative interpretation of the Care Continuity boundary after Product Definition and Boundary v1.0. It is implemented through the accompanying formal boundary amendment and clarification notes; the frozen v1.0 file and historical design decisions are preserved as evidence of their original review context.

This decision does not authorize application implementation, Prototype changes, Production persistence, Supabase changes, migration changes, RLS or RPC changes.

## 5. Protected areas

This decision does not modify or reopen:

- the Frozen WinWin Usability Prototype v1;
- canonical demo-case content, fixtures, canonical clock, usability tasks or research results;
- existing application source, Coverage Engine, recurrence model or CareNeed model;
- Supabase, migrations 001–010, RLS, RPC or the Foundation authority model;
- AI Care Draft;
- Competition generators, deliverables, DOCX or PDF files.
