export default {
  cacheDir: ".local/caldav444-review/vite",
  test: {
    environment: "node",
    maxWorkers: 1,
    include: [
      "packages/email/src/agenda/caldav.test.ts",
      "packages/email/src/agenda/kalenders.test.ts",
      "docs/tests/caldav444-review-20261215/independent.test.ts",
    ],
  },
};
