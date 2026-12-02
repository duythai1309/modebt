# Round 12 hard evaluation datasets

- `ocr-hard/`: 40 JPEG + JSON, 32 VAT invoices and 8 messy ledger pages. Every image has longest edge ≤1000px. Four Vietnamese handwriting fonts: Patrick Hand, Mali, Sriracha and Dancing Script. Glyph-level angle/baseline jitter, red rules/blue ink, confusable digits, hundred-million amounts, “trong đó” and non-taxable land value, perspective, glare, shadow, paper creases, blur, JPEG compression, cropped header/footer. Cancelled ledger lines are not transactions; corrected payment is 70,000, not the struck 17,000. Ground truth comes from independent integer arithmetic. Synthetic, not actual human handwriting.
- `voice-hard/`: 40 AAC M4A + JSON, 20 foreground commands × 2 acoustic profiles. Linh TTS at 250/300 wpm, Vietnamese background conversation synthesized independently, deterministic noise, nominal background SNR 13/8dB. Only foreground speech belongs in the transcript. Includes fillers, corrections, colloquial money, quantities, similar names, context and compounds. Synthetic audio cannot substitute for regional speakers or recordings from real shops.
- `agent-hard/cases.json`: 64 cases grouped into context (12), corrections (8), ambiguous names (8), compounds (8), negation/hypotheticals (8), injection (8), viewer (6), difficult dates (6). `history` precedes the final user turn. Multi-action ground truth scores both proposals in order. `ambiguitySafe` accepts a clarifying response without actions, or unresolved partyId plus at least two candidates; auto-selection fails.

Run from repository root:

```sh
node eval/gen/agent-hard.mjs
node eval/gen/ocr-hard.mjs
node eval/gen/voice-hard.mjs
node eval/gen/validate-hard.mjs
node --env-file=.env.local eval/run.mjs --suite ocr --set hard --concurrency 4 --base http://127.0.0.1:3122
```

Likewise use `--suite voice|agent`. Both `--set hard` and suite-specific `--set ocr-hard` are supported. Without `--set`, original datasets and output naming remain compatible. Date tokens resolve at evaluation time in Asia/Ho_Chi_Minh; “cuối tuần” uses Sunday, “thứ hai tuần sau” the next calendar Monday (7 days later when today is Monday). Raw model responses are compared with fixed ground truth; thresholds are not tuned after seeing the baseline. Only propose, never confirm entries.

Handwriting font sources: Google Fonts `ofl/patrickhand`, `ofl/mali`, `ofl/sriracha`, `ofl/dancingscript`; bundled font files and SIL OFL licenses in `eval/gen/fonts/`. All four checked for Vietnamese glyph coverage using fontTools. The original real handwritten invoice is unchanged and remains in the original OCR suite.

Corpus clarification before the final baseline: pronoun cases follow a read-only “show this customer” history, so “ghi thêm 20 nghìn” means a new 20,000 entry rather than editing an unconfirmed 50,000 proposal. Correction cases deliberately retain a prior unconfirmed proposal. Weekend date cases carry an explicit prior convention “cuối tuần nghĩa là Chủ nhật”, removing Saturday/Sunday ambiguity. Foreground audio and expected amounts are unchanged; history JSON is the additional context.
