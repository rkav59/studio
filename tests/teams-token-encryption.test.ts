import assert from "node:assert/strict";
import test from "node:test";
import { seal, unseal } from "../src/lib/teams/server";
test("stored Microsoft credentials are encrypted and tamper protected",()=>{
  const previous=process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY;
  try {
    process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY=Buffer.alloc(32,7).toString("base64");
    const encrypted=seal("example-refresh-token");
    assert.ok(!encrypted.includes("example-refresh-token"));
    assert.equal(unseal(encrypted),"example-refresh-token");
    assert.notEqual(seal("example-refresh-token"),encrypted);
    const changed=Buffer.from(encrypted,"base64");changed[changed.length-1]^=1;
    assert.throws(()=>unseal(changed.toString("base64")));
  } finally {if(previous===undefined) delete process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY;else process.env.MICROSOFT_TEAMS_ENCRYPTION_KEY=previous;}
});
