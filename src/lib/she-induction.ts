export const inductionAudiences = ["New employee", "Visitor", "Contractor"] as const;
export const inductionBookingStatuses = ["Requested", "Acknowledged", "Confirmed", "Declined", "Cancelled", "Completed"] as const;
export const genericInductionVersion = "generic-1";
export const genericInductionGuide = `# SHE Induction: general workplace guide

This generic guide is available on every plan, including Starter. The instructor must explain the actual site's hazards, emergency arrangements and authorised ways of working before anyone starts work or enters a controlled area. Reading a guide or receiving a booking confirmation is not proof of attendance, competence or permission to work.

## 1. Arrival and responsibilities
Sign in using the site's access procedure. Meet your supervisor or host, confirm where you may go and ask who to contact with questions. Follow reasonable site instructions and report unsafe conditions. Stop and seek help if an activity or instruction is unclear or unsafe.

## 2. New employees, visitors and contractors
- New employees: confirm your supervisor, permitted duties, training needs and the tasks you may perform only under supervision.
- Visitors: stay with your host or escort where required. Do not operate equipment, enter restricted areas or start work without approval.
- Contractors: agree the work scope, site contact and interfaces with other work. Confirm required risk assessments, method statements, permits and competency evidence before starting the relevant task.

## 3. Emergency arrangements
Your instructor must identify the alarm signals, escape routes, assembly point, emergency contact method and first-aid arrangements. Keep exits and emergency equipment clear. On hearing an alarm, follow the site's procedure and report to the assembly point; do not re-enter until authorised. Use emergency equipment only within your training and site instructions.

## 4. Hazards and controls
Ask about the hazards in your actual work area: moving vehicles, lifting, electricity, machinery, work at height, excavations, confined spaces, hot work, substances and stored energy where relevant. Follow the task assessment and agreed controls. Do not bypass guards, isolation, barriers or safety devices. High-risk work requires the site's specific authorisation and competent personnel.

## 5. PPE and equipment
Confirm which PPE is required, how to wear it, its limitations and how to replace damaged items. Inspect equipment using the applicable procedure. Use only equipment you are authorised and competent to operate. Report defects and follow the isolation or removal-from-service procedure.

## 6. Health and welfare
Locate drinking water, washing facilities, toilets, rest areas and other welfare arrangements. Discuss exposure controls for noise, dust, chemicals and manual handling where relevant. Report work-related health concerns through the appropriate confidential process. Do not include private medical details in a public booking or attendance note.

## 7. Environmental care
Follow site arrangements for waste separation, spill reporting, drains and protection of surrounding land and water. Report leaks or spills promptly. Do not handle an unknown substance or attempt a clean-up beyond your training and the site's procedure.

## 8. Reporting and communication
Know how to report an incident, near miss, hazard, defect or change in conditions. Notify the supervisor or host and seek assistance when controls are missing. Use agreed communications around moving equipment and work zones. Ask questions and raise concerns without delay.

## 9. Before work or access begins
The instructor should ask attendees to explain the alarm response, assembly location, key hazards, required controls and reporting route in their own words. Resolve uncertainties, record actual attendance and any additional training, and confirm task-specific authorisation separately.

## Site information to confirm during delivery
Record the supervisor or host, emergency contact method, assembly point, first aider, restricted areas, relevant hazards and any additional local requirements. This template does not establish legal compliance or replace a site-specific induction.
`;
export type InductionGuide = { id: string; title: string; status: "draft" | "published" | "generating" | "failed"; content: string; review_notes: string; source_filename: string; source_path: string; created_at: string; published_at?: string; version: number };
export type InductionSession = { id: string; officer_id: string; officer_name: string; starts_at: string; duration_minutes: number; capacity: number; reserved_seats: number; location: string; notes: string; status: "Open" | "Cancelled"; guide_title: string };
export type InductionBooking = { id: string; organization_id: string; requested_by: string; requester_name: string; audience: typeof inductionAudiences[number]; participant_names: string[]; company: string; requested_at: string; duration_minutes: number; location: string; notes: string; status: typeof inductionBookingStatuses[number]; version: number; officer_id: string | null; officer_name: string | null; confirmed_at: string | null; guide_id: string | null; guide_snapshot: string | null; guide_title: string | null; attendance: string[]; history: Record<string, unknown>[]; created_at: string };
