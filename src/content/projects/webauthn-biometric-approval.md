---
title: WebAuthn Biometric Approval Workflow
tagline: WebAuthn · Biometric Security · Enterprise SaaS
summary: Passwordless biometric authentication securing high-stakes document approvals in production.
featured: true
order: 4
span: "2"
row: "1"
glow: rose
icons: ["scan-face", "shield-check", "clipboard-check"]
---

## Problem
High-stakes document approvals — purchase orders, payments, goods-received
notes — were protected by nothing stronger than a password. Anyone holding
an approver's login could approve a six-figure payment; there was no proof
that the specific human clicking "Approve" was actually present and
consenting to that specific decision.

## Architecture
Two distinct moments, two distinct WebAuthn ceremonies:

**Enrollment** happens once, outside the approval flow entirely. A user
registers a device through the authorization server's own portal; their
browser triggers the OS-level biometric prompt (fingerprint, face, Windows
Hello), and what comes back isn't the biometric itself — it's a
public/private key pair scoped to that device. Only the public half is ever
stored, and biometric approval can't be used by anyone who hasn't enrolled
first.

**Verification** happens per-decision, not per-login. Someone can log into
the system with a plain password all day and never see a biometric prompt —
each approval workflow (PO, GRN, Payment, etc.) carries its own "requires
biometric approval" setting. When an approver acts on a document under one
of those workflows, the system triggers a second WebAuthn ceremony bound to
that specific document, not the general session. It gets one attempt: a
failed biometric scan doesn't retry, it falls back immediately to a real
password challenge against the person's actual credentials. A successful
check produces a short-lived, single-use proof — "this exact person verified
for this exact document, moments ago" — that expires within about two
minutes.

## Key engineering decisions
- **Step-up auth scoped to the action, not the session.** Binding the
  biometric check to login only proves someone was present when they signed
  in, not when they clicked Approve. Binding it per-document, per-decision
  closes that gap — the point of the feature is non-repudiation for one
  specific decision, not general access control.
- **Real re-authentication on biometric failure, not a silent bypass.** A
  failed fingerprint scan falls through to a genuine password challenge
  rather than blocking the user outright or quietly waving the approval
  through — keeps the flow usable on a bad-hardware day without weakening
  the guarantee.
- **Short-lived, single-use proof tokens.** A ~2-minute expiry and one-time
  use mean a captured or replayed proof is worthless almost immediately —
  the token is a claim about a moment, not a durable credential.

## Result
Live in production with one customer on document-approval workflows
(purchase orders, payments, goods-received notes), with a second customer's
rollout in progress. Owned solution design, testing, and the customer-facing
demos.
