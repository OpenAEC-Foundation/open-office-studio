# Two A4 follow-up closures — peer review requested

- After all variant contexts finish, one clock-bounded `readMaterializedAB` rechecks the full baseline/candidate graphs and the actual qualified metadata. Completion is published only afterwards. The output audit requires this post-run proof. A regression executes the actual guard/completion tail with a failed verifier and confirms that completion cannot be published.
- Outside-build checks now recognize only `..` or `..` followed by the platform separator as a parent-relative path. Names such as `..receipt.json` and `..target` inside the baseline are refused. The target regression uses an outside receipt so it specifically exercises the target boundary. Rejection tests trap any copy attempt, so regressions cannot accidentally materialize a build.

All 19 guard/controller cases pass. No materialization or app measurement occurred. Historical E7/A4 findings remain preserved; independent closure is still required. No engine, vendor, workflow, application or release changes are included.
