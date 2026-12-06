import assert from "node:assert/strict";
import test from "node:test";
import {validatePreTask,type PreTaskInput} from "../src/lib/pre-task";
const valid:PreTaskInput={taskAt:"2026-12-06T07:00:00Z",taskDescription:"Task",responsibleName:"Responsible person",supervisorId:"supervisor",hazards:[{hazard:"Dust",risk:"Inhalation",controls:"Extraction"}],team:[{name:"Member"}],permitRequired:false,permitNumber:"",jobCardDone:false,jobCardNumber:""};
test("pre-task entry requires corresponding risk/control entries and applicable references",()=>{
 assert.equal(validatePreTask(valid),null);
 assert.ok(validatePreTask({...valid,hazards:[{hazard:"Dust",risk:"",controls:"Extraction"}]}));
 assert.ok(validatePreTask({...valid,permitRequired:true}));
 assert.ok(validatePreTask({...valid,jobCardDone:true}));
 assert.equal(validatePreTask({...valid,permitRequired:true,permitNumber:"PTW-1",jobCardDone:true,jobCardNumber:"JC-1"}),null);
});
