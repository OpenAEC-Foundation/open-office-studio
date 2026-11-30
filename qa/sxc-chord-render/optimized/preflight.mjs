/** Metadata-only guard before frontend build or browser factories. */
import { allocation } from "./contracts.mjs";
const a = await allocation(process.argv[2]);
console.log(JSON.stringify({ status: "allocated-clean-source-and-reviewed-files", source: a.value.source, tree: a.value.tree, allocationSha256: a.sha256 }));
