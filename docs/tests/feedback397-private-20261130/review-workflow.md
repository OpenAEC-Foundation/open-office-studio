# Manual review before any GitHub publication

Office submits only to the private review inbox. The steps below are the
existing human workflow, not an implemented backend link/append feature.

1. An authorized reviewer opens the authenticated Feedback Studio dashboard,
   reads the report and optional contact information privately, and marks it
   `read`. Assess what the user reported versus what is independently
   reproduced; redact confidential details before sharing anything externally.
2. Search both open and closed issues in the relevant repository, reading titles
   and descriptions. Choose one independently reproducible/fixable/testable
   problem per issue. Respect existing claims, labels and priorities.
3. If a suitable issue exists, manually add only relevant, reviewed evidence to
   that issue. Return its issue/comment URL to the same private triage task with
   the review-item ID. The current dashboard cannot attach that existing URL
   through a verified append/link API. Its new-issue button is not used for this
   case.
4. If no suitable issue exists, deliberately create one bounded issue after
   review, using the repository's language, component/type/UI labels,
   reproduction, expected/actual behavior and acceptance criteria. The dashboard
   has a `create_issue` admin action for a new issue, but it does not perform
   this duplicate review or apply all Office component-label conventions. A
   reviewer may instead create the properly scoped issue manually. Return the
   resulting URL to the same private triage task.
5. Mark the review item `resolved` only when its review work is actually
   complete. This status does not close the product issue or claim a fix. Keep
   private contact details out of the public issue.

At the inspected source point, authenticated `PATCH /api/feedback` supports
status values `new`, `read`, `resolved` and `action: create_issue`. The latter
creates a new issue for one stored feedback ID, rejects a record that already
has `github_issue_url`, then stores the newly created URL. There is no existing-
issue target/comment/append/link operation in that contract. No admin key or
dashboard control is exposed by Office, and no such operation was executed
during this task. Backend implementation/migration/deployment is a separate
future scope, not a prerequisite silently added to this client feature.
