export type PreTaskHazard = { hazard: string; risk: string; controls: string };
export type PreTaskMember = { id: string; name: string; signInAt: string | null; signOutAt: string | null; signInRecordedBy?: string; signOutRecordedBy?: string };
export type PreTaskStatus = "draft" | "awaiting_verification" | "verified" | "authorized" | "in_progress" | "completed" | "cancelled";
export type PreTask = {
 id: string; number: number; creator_id: string; creator_name: string; task_at: string;
 task_description: string; responsible_name: string; hazards: PreTaskHazard[]; team: PreTaskMember[];
 permit_required: boolean; permit_number: string; job_card_done: boolean; job_card_number: string;
 supervisor_id: string; supervisor_name: string; supervisor_verified_by: string | null; supervisor_verified_name: string | null; supervisor_verified_at: string | null;
 authorized_by: string | null; authorized_name: string | null; authorized_at: string | null;
 status: PreTaskStatus; version: number; history: { action: string; actor: string; role: string; at: string; note?: string; teamMember?: string }[];
 created_at: string; updated_at: string;
};
export type PreTaskInput = {
 taskAt: string; taskDescription: string; responsibleName: string; supervisorId: string;
 hazards: PreTaskHazard[]; team: { name: string }[]; permitRequired: boolean; permitNumber: string; jobCardDone: boolean; jobCardNumber: string;
};
export const preTaskStatusLabels: Record<PreTaskStatus,string> = {
 draft:"Draft",awaiting_verification:"Awaiting supervisor verification",verified:"Awaiting SHE/admin authorization",
 authorized:"Authorized",in_progress:"In progress",completed:"Completed",cancelled:"Cancelled",
};
export function validatePreTask(input: PreTaskInput) {
 if (!Number.isFinite(Date.parse(input.taskAt))) return "Enter a valid task date and time.";
 if (!input.taskDescription.trim() || input.taskDescription.length>4000) return "Enter a task description of up to 4,000 characters.";
 if (!input.responsibleName.trim() || input.responsibleName.length>160) return "Enter the responsible person’s name.";
 if (!input.supervisorId) return "Choose the supervisor who will verify this assessment.";
 if (!input.hazards.length || input.hazards.length>100 || input.hazards.some(h=>[h.hazard,h.risk,h.controls].some(v=>!v.trim()||v.length>2000))) return "Each hazard needs its corresponding risk and control measures (up to 2,000 characters each).";
 if (!input.team.length || input.team.length>100 || input.team.some(t=>!t.name.trim()||t.name.length>160)) return "Enter the name of each team member.";
 if ((input.permitRequired&&!input.permitNumber.trim())||input.permitNumber.length>120) return "Enter the permit number (up to 120 characters).";
 if ((input.jobCardDone&&!input.jobCardNumber.trim())||input.jobCardNumber.length>120) return "Enter the job-card number (up to 120 characters).";
 return null;
}
export function preTaskDocument(record: PreTask): Record<string,unknown> {
 return {
  title:"PTA-"+record.number+" · "+record.task_description, status:preTaskStatusLabels[record.status],
  taskDateAndTime:record.task_at,taskDescription:record.task_description,responsiblePerson:record.responsible_name,
  hazardsRisksAndControls:record.hazards,teamSignInAndSignOut:record.team.map(({name,signInAt,signOutAt,signInRecordedBy,signOutRecordedBy})=>({name,signInAt,signOutAt,signInRecordedBy,signOutRecordedBy})),
  permitRequired:record.permit_required,permitNumber:record.permit_number||"Not applicable",
  jobCardDone:record.job_card_done,jobCardNumber:record.job_card_number||"Not applicable",
  nominatedSupervisor:record.supervisor_name,supervisorVerified:!!record.supervisor_verified_at,
  supervisorVerifiedBy:record.supervisor_verified_name,supervisorVerifiedAt:record.supervisor_verified_at,
  authorizedBy:record.authorized_name,authorizedAt:record.authorized_at,
  preparedBy:record.creator_name,createdAt:record.created_at,updatedAt:record.updated_at,
  revision:record.version,history:record.history.map(event=>({...event,action:({submit:"Submitted for verification",verify:"Supervisor verified",authorize:"Task authorized",revise:"Returned to draft",cancel:"Cancelled",sign_in:"Team sign-in",sign_out:"Team sign-out"} as Record<string,string>)[event.action]??event.action,role:event.role.replaceAll("_"," ")})),
 };
}
