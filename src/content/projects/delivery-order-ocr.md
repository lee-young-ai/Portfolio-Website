---
title: Intelligent Delivery Order OCR & LLM Pipeline
tagline: Computer Vision · IDP · Data Engineering
summary: Telegram → Dify → Activepieces → SQL Accounting. Eliminated manual GRN & PI creation.
metric: "95%"
featured: true
order: 2
span: "1"
row: "1"
glow: amber
icons: ["send", "scan-text", "database"]
---

## Problem
Manufacturing clients manually created Goods Received Notes (GRN) and Purchase
Invoices (PI) from inbound delivery documents — slow and error-prone.

## What I built
A fully automated inbound delivery data-extraction pipeline: Telegram intake, Dify
for OCR/LLM processing, and Activepieces for real-time API synchronization with core
SQL Accounting software.

## Result
Reached **95%** data-extraction accuracy on highly complex PDFs and removed manual
GRN/PI creation entirely.
