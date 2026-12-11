# Historical stopped checkpoint8aafeb2a — not ready for main

This document records the earlier user-requested stop. The user subsequently explicitly resumed work. It is not the current candidate approval state; see CANDIDATE-C2.md and the integration PR evidence for later corrections and checks. The original stopped checkpoint remains unvalidated as stated below.

User requested an immediate safe stop on11December2026 to restart the laptop. No automatic continuation, new tests, builds, allocations, PR or merge is authorized by this checkpoint.

Base:6b3affdc39376ae0d99e43db52381f40e791bf4e. Root assembled only the product leaf92df2495 (#435) and frozen068b8595 (#433), as4d1a35bd andbd5b5494. The three shared effect conflicts preserve both paste guarding and single-use plain intent, including intent clearing on invalid target and cleanup. This combination has NOT been typechecked, tested, independently reviewed, built or accepted on any platform. Earlier author tests are not combined-candidate results. No diagnostic observer or private workflow was added to this product branch.

Known blocker reported by435author at stop: global keydown/beforeinput guarding can cancel pending rich formatting when the user types a Save-as filename. Preserve the existing immediate-paste/save consumer; do not hide the issue with waits, prefix Save or consumer workarounds. Later typing/multiple-rich-paste cancellation and operation-admission/range boundaries remain explicit gaps. Do not mark435 fixed or close it. The separate current-main baseline and instrumented trace prove the original wrong range but do not validate this candidate.

The branch is pushed only to preserve work. Main and release publication remain outside this checkpoint. The other computer owns releases.
