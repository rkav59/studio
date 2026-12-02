// Node's test runner executes server modules outside Next.js's server compiler.
// Replace only the server-only marker in this test process. Production imports
// retain the real marker so Next.js still rejects client-side server imports.
const Module = require('node:module');
const marker = require.resolve('server-only');
const stub = new Module(marker);
stub.filename = marker;
stub.exports = {};
stub.loaded = true;
require.cache[marker] = stub;
