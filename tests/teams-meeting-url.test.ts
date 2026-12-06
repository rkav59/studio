import assert from "node:assert/strict";
import test from "node:test";
import { teamsJoinUrl } from "../src/lib/teams/meeting-url";
test("only HTTPS Microsoft Teams meeting links are accepted",()=>{
  for(const url of ["https://teams.microsoft.com/l/meetup-join/19%3ameeting_123/0?context=%7B%7D","https://teams.microsoft.com/meet/123456?p=abc","https://teams.live.com/meet/abc123?p=secret"]) assert.ok(teamsJoinUrl(url));
  for(const url of ["javascript:alert(1)","http://teams.microsoft.com/meet/123","https://teams.microsoft.com.evil.test/meet/123","https://teams.microsoft.com@evil.test/meet/123","https://evil.test/","https://teams.microsoft.com/","https://teams.microsoft.com:8443/meet/123","https://teams.microsoft.com/meet/123#script"]) assert.equal(teamsJoinUrl(url),null,url);
});
