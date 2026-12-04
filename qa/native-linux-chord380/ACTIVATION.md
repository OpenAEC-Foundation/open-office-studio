# Last execution boundary — review draft, no allocation

The reviewed native core is **825275f0e7fd9a595228812d2ceed1aade51a63f**.
Every existing file at that commit, including plan, metadata, source pins,
oracles, budgets and helpers, remains byte-identical in this guard preparation.
Only these new administrative-guard files are added. No `.github` registration,
installer download, host allocation, app build or native interaction is made.

The C2/C3 reviewed guard model is reused: exact immutable Git bytes, one
administrative activation commit, fresh single-issued request, source binding,
original host clock and bounded expiry. `activation.py` additionally qualifies
the actual GitHub push event and attempt-specific run, repository/branch/path,
actor and triggering actor **jungle-diff**, parent/before/after SHA and attempt1.

The frozen request has `approved=false`, `singleIssued=false` and all actual
authority/nonce/issued/expiry/code-inventory fields null. The workflow draft is
`activation-workflow.yml.disabled`, outside `.github`, with a false job condition
and four null execution-binding env fields. The original disabled draft is
preserved as historical preparation; only this new guarded draft can be used.

After **separate code-freeze review and one fresh root25min allocation**:

1. Recheck the critical Linux queue. Save its timestamped witness to
   `activation/queue-before.json`, with `criticalLinuxJobs=[]`, and bind its full
   SHA256 in the request. The check must be within5min before issuance.
2. Fill the root GO text/hash, unique32-hex nonce, issued UTC seconds and expiry
   (maximum35min later) and frozen guard commit/tree. Generate the **complete**
   immutable folder inventory directly from that Git tree, excluding only plan
   and request; each entry has path, byte count, SHA256 and Git blob SHA1.
3. Only plan `ready` and `allocation` may change; its entire application/release/
   fixture/source/timing metadata stays equal to the frozen plan. Its allocation
   has exactly approved, host`ubuntu-22.04`, token and exact workflowRef.
4. Generate the actual workflow from the parsed frozen draft: false job condition
   to true, and only the four null env bindings to code SHA, nonce, whole request
   SHA256 and request Git blob SHA1. No command, action, permission, timeout or
   other workflow change is accepted. `rendered_workflow()` is the concrete rule.
5. One own-branch activation commit must have the frozen guard commit as its only
   parent and change **exactly four** paths: plan, request, queue witness and
   `.github/workflows/linux496-chord380-20261204.yml`. Only the exact plan path on
   this exact branch triggers push execution. The actual event must have that
   same before SHA and one commit; replay via retry/force/deletion/new child is
   refused. Consumed requests cannot be automatically retried.

Before prepare/download, the guard compares every immutable working file against
frozen Git bytes and every administrative file against activation Git bytes and
mode, checks actual source checkout, and writes the small bound receipt. The
first absolute job clock is before checkout/dependencies. A full25min must fit
both the expiry and **15:40CET on2026-12-04**; preparation must still be inside
the original7min. Existing22/23/25min work/cleanup/upload limits are unchanged.

## Parser and offline checks

The new workflow is **JSON-form YAML**. All strings, including names with
`colon: space`, are explicitly quoted JSON strings; no ambiguous plain YAML is
accepted by the guard. The actual standard-library JSON parser rejects duplicate
keys at every nesting depth. The activated workflow must parse to exactly the
frozen template with the four substitutions above; JSON/YAML whitespace cannot
change the execution structure. No parser dependency installation is needed on
the runner before allocation verification.

`python3 -B qa/native-linux-chord380/review-activation.py` checks39 authority/time/
source/actor/attempt negatives, the actual workflow parser with colon-space and
duplicate-key controls, disabled entry rejection, and the **actual guard function**
against a temporary real Git history: positive, dirty immutable bytes, omitted
file inventory, wrong Git blob, changed workflow, wrong queue hash and a forbidden
fifth changed path. API/source-checkout observations in that fixture are synthetic;
no GitHub run or app is started. Existing native-core offline checks are reused.

A local Bash parser is unavailable on this Windows environment; no shell-script
execution or Linux-native result is claimed from the JSON/parser checks. All native
criteria and the mandatory post-run artifact/PNG audit remain unchanged.
