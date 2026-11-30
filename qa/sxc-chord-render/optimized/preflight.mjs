/** Metadata-only split-checkout guard; no resource factories. */
import { allocation } from "./contracts.mjs";
const ctx = await allocation(process.argv[2]);
console.log(JSON.stringify({ status: "allocated-clean-C3-and-producer", application: ctx.application, producer: ctx.producer, allocationSha256: ctx.sha256 }));
