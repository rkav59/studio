import assert from "node:assert/strict";
import test from "node:test";
import { standaloneWorkUrl } from "../src/lib/standalone-work-routes";
import { recordEditHref, reviewHref } from "../src/lib/resource-links";
import { preferenceSchema } from "../src/lib/workspace-preferences";
test("old work-module links keep record/review/asset query parameters",()=>{
 const result=new URL(standaloneWorkUrl("/permit-to-work",{record:"permit-1",mode:"review",filter:["active","requested"]}),"https://example.test");
 assert.equal(result.pathname,"/permit-to-work");
 assert.equal(result.searchParams.get("record"),"permit-1");assert.equal(result.searchParams.get("mode"),"review");
 assert.deepEqual(result.searchParams.getAll("filter"),["active","requested"]);
 const asset=new URL(standaloneWorkUrl("/job-cards/new",{asset:"asset-123"}),"https://example.test");
 assert.equal(asset.searchParams.get("asset"),"asset-123");
});
test("record actions and review links target standalone modules",()=>{
 assert.equal(recordEditHref("permitsToWork","permit-1"),"/permit-to-work/edit/permit-1");
 assert.equal(recordEditHref("jobCards","job-1"),"/job-cards/edit/job-1");
 assert.equal(reviewHref("permitsToWork","permit-1"),"/permit-to-work?record=permit-1&mode=review");
});
test("both standalone modules can be selected as landing pages or Quick Access",()=>{
 assert.equal(preferenceSchema.parse({landingPage:"/permit-to-work",favourites:["/permit-to-work","/job-cards"]}).landingPage,"/permit-to-work");
});
test("legacy redirects accept only the intended application modules",()=>{
 assert.throws(()=>standaloneWorkUrl("//example.test"));
 assert.throws(()=>standaloneWorkUrl("https://example.test"));
});
