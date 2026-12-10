// Own synthetic module contract fixture; never start any real tool.
const api = {};
api.preview = () => { throw new Error('Synthetic preview must not start'); };
api.chromium = { launch() { throw new Error('Synthetic chromium must not launch'); } };
module.exports = api;
