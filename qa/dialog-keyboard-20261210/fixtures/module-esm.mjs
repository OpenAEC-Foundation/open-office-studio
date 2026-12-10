// Own synthetic module contract fixture; never start any real tool.
export const preview = () => { throw new Error('Synthetic preview must not start'); };
export const chromium = { launch() { throw new Error('Synthetic chromium must not launch'); } };
