import type { UserRole } from "@/lib/types";

export type GuideStep = {
  title: string;
  detail: string;
  check: string;
  action?: { label: string; href: string };
};
export type Guide = { title: string; intro: string; steps: GuideStep[] };

const step = (title: string, detail: string, check: string, action?: GuideStep["action"]): GuideStep => ({ title, detail, check, action });
const link = (label: string, href: string) => ({ label, href });
const REPORT_ROLES: UserRole[] = ["admin", "she_officer", "she_rep"];
const MANAGE_ROLES: UserRole[] = ["admin", "she_officer"];
const label: Record<UserRole, string> = {
  admin: "Organisation administrator", she_officer: "SHE officer", she_rep: "SHE representative",
  authorizer: "Authorizer", visitor: "Visitor",
};

const dashboard: Record<UserRole, Guide> = {
  admin: {
    title: "Manage your SHE workspace", intro: "As an organisation administrator, keep access and ownership clear before reviewing SHE performance.",
    steps: [
      step("Check membership and roles", "Review who can work in the organisation. Assign only the role each person needs; remove access when it is no longer appropriate.", "Check that the membership list and role assignments match your current team.", link("Open user management", "/user-management")),
      step("Review recent reports", "Open risk management and check new incidents, near misses and hazards for an owner, an appropriate status and any urgent follow-up.", "Confirm that each open item has a named person responsible for the next action.", link("Open risk management", "/risk-management")),
      step("Check audit closeout", "Review audit findings and due dates. Request evidence of completed controls before treating findings as closed.", "Check the evidence and overdue actions in the audit workspace.", link("Open SHEQ audits", "/sheq-audit")),
    ],
  },
  she_officer: {
    title: "Coordinate SHE work", intro: "Use the dashboard to triage reports and plan verifiable follow-up across the organisation.",
    steps: [
      step("Triage reported events", "Check new reports for immediate controls, location, people affected and factual details. Investigate before changing classifications that need verification.", "Identify which reports need an owner or an immediate response.", link("Open risk management", "/risk-management")),
      step("Review risk controls", "Compare assessments with the work being done and confirm control owners, due dates and residual risk before updating the register.", "Follow up overdue controls and schedule the next review.", link("Open risk management", "/risk-management")),
      step("Plan and verify audits", "Schedule audits against the approved scope, record objective evidence and track corrective actions through effectiveness checks.", "Confirm findings have owners and evidence before closeout.", link("Open SHEQ audits", "/sheq-audit")),
    ],
  },
  she_rep: {
    title: "Act on workplace observations", intro: "As a SHE representative, focus on factual reporting, assigned checks and timely escalation.",
    steps: [
      step("Report an event or hazard", "Record what you observed, when and where it happened, and any immediate protective action. Do not guess a root cause.", "Confirm the report appears in the risk workspace; if saved offline, wait for sync.", link("Open event form", "/risk-management/incidents/new")),
      step("Check PPE condition", "Use the required PPE for the task and inspect the item. Record defects and remove unsafe items from use under your site procedure.", "Confirm the inspection outcome and replacement request are recorded.", link("Open PPE management", "/ppe-management")),
      step("Work through assigned audits", "Record observations and evidence against the existing checklist. Escalate findings that need an officer or administrator to manage.", "Check that findings have a clear follow-up owner.", link("Open SHEQ audits", "/sheq-audit")),
    ],
  },
  authorizer: {
    title: "Review the work in your scope", intro: "Your role is to review relevant records and raise concerns through your organisation's approval process.",
    steps: [
      step("Review risk information", "Read the activity, hazards, existing controls and proposed actions before making a decision outside this guide.", "Check that unresolved controls are assigned and documented.", link("Open risk management", "/risk-management")),
      step("Check contractor work", "Review the contractor scope, precautions and permit information against the work planned on site.", "Escalate missing evidence or unsafe conditions to the responsible SHE officer.", link("Open contractor safety", "/contractor-safety")),
      step("Follow up findings", "Review audit findings and supporting evidence. The guide does not grant approval or close records.", "Use the organisation's authorised workflow for any formal sign-off.", link("Open SHEQ audits", "/sheq-audit")),
    ],
  },
  visitor: {
    title: "Find your way around SHEiQpro", intro: "You can review information shared with your role. Ask your organisation's SHE team when a record needs to be created or changed.",
    steps: [
      step("Review safety information", "Browse the risk workspace for the hazards and controls relevant to your visit or activity.", "Ask the SHE team to clarify anything missing or out of date.", link("Open risk management", "/risk-management")),
      step("Know the emergency arrangements", "Find the emergency plans and resources for your site before entering a work area.", "Confirm the alarm, exit route and assembly point with your host.", link("Open emergency preparedness", "/emergency-preparedness")),
      step("Raise an observation", "Tell your host or SHE representative about a hazard, near miss or unclear control promptly.", "Make sure the responsible person knows where and when it was observed."),
    ],
  },
};

const common: Record<string, Guide> = {
  "/risk-management/incidents/new": {
    title: "Report an event", intro: "Use observed facts. Investigation findings and verified classifications can be added later.",
    steps: [
      step("Classify and date the event", "Choose Incident, Near Miss or Hazard. Enter the actual occurrence date and time, not simply the time you opened this form.", "Check that the selected type and date match the information reported."),
      step("Describe what happened", "State the sequence of events, exact location, department and reporter. Separate observations from assumptions and avoid personal medical details in free text.", "A colleague who was not present should be able to understand the event."),
      step("Record known impact", "Choose classification and severity only where supported. Mark recordable, fatality or lost workdays only after those facts are verified.", "Leave unverified fields unset and flag urgent follow-up to the SHE officer."),
      step("Save and confirm delivery", "Review the record before saving. A report stored on this device while offline is pending until the status banner confirms sync.", "Find one server record in Risk Management and follow up on actions.", link("Open risk management", "/risk-management")),
    ],
  },
  "/risk-management/hazards/new": {
    title: "Identify a hazard", intro: "Describe a specific source of harm before deciding how to control it.",
    steps: [
      step("Define the activity", "Name the task or process and the exact area where the hazard occurs.", "Check that another person could locate the hazard."),
      step("Describe exposure", "State the source of harm, who may be exposed and plausible consequences without treating a possible outcome as an actual injury.", "Keep the description factual and specific."),
      step("Record the observation", "Enter when and by whom the hazard was identified; include immediate precautions already taken.", "Check the dates and the person's name."),
      step("Save and escalate", "Save the hazard, then ask the responsible SHE officer to assess controls where further evaluation is required.", "Confirm the hazard appears in the risk workspace."),
    ],
  },
  "/risk-management/assessments/new": {
    title: "Build a risk assessment", intro: "Work from the task and existing safeguards through to assigned control actions.",
    steps: [
      step("Set the scope", "State the activity, location, assessment team, people exposed and boundaries of the work.", "Check the scope against the task on site."),
      step("Assess the initial risk", "List existing controls before scoring likelihood and severity using your organisation's criteria.", "Make sure the score reflects current controls and credible consequences."),
      step("Assign additional controls", "Choose practical controls, accountable owners and due dates. Prefer stronger controls where feasible.", "Every open action should have a person and a target date."),
      step("Review residual risk", "Re-score after proposed controls, set a review date and arrange any required approval through your organisation's procedure.", "Do not treat planned controls as implemented until verified."),
    ],
  },
  "/risk-management/risk-register/new": {
    title: "Add a risk register entry", intro: "Use the register to track treatment, ownership and review.",
    steps: [
      step("Describe the risk", "Give the risk a clear title, activity, hazard, consequence and source; link an assessment where one exists.", "Check the register entry can be understood without relying on a vague title."),
      step("Rate and treat", "Apply the organisation's scoring method and record current and proposed controls.", "Make sure likelihood, severity and treatment agree with the assessment."),
      step("Assign an owner", "Record the accountable person, treatment due date and status.", "Follow up missing or overdue controls."),
      step("Schedule verification", "Set the next review and document evidence when residual risk or status changes.", "Confirm the entry appears in the register and review is scheduled."),
    ],
  },
  "/ppe-management/inspections/new": {
    title: "Inspect PPE", intro: "Record the actual condition of the selected item, then act on defects.",
    steps: [
      step("Identify the item", "Confirm the PPE type, unique identifier if applicable, user or location and inspection date.", "Check you selected the item physically inspected."),
      step("Check each criterion", "Inspect the applicable condition and function points. Record failures and remarks rather than marking unchecked criteria as pass.", "Make each defect traceable to a finding."),
      step("Choose the outcome", "Set the overall status and follow-up action. Include a next inspection date where required.", "A failed item needs a clear replacement or repair action."),
      step("Save and isolate defects", "Save the inspection and follow the site procedure to stop defective PPE being used.", "Confirm the record and the action owner are visible in PPE management."),
    ],
  },
};

const restricted = (role: UserRole, section: string, href: string): Guide => ({
  title: "Review this workflow", intro: `${label[role]} access does not include creating this ${section} record.`,
  steps: [
    step("Review the available records", "Use the workspace to understand the current status and relevant controls.", "Note any gaps or unclear details.", link(`Open ${section}`, href)),
    step("Request a change", "Send the facts to a SHE officer or organisation administrator. Do not enter a report under someone else's account.", "Confirm the responsible person has the location, date and required follow-up."),
  ],
});

export function guideForPath(pathname: string, role: UserRole, showOrganisation = true): Guide {
  if (pathname === "/dashboard") {
    if (role === "admin" && !showOrganisation) {
      return { ...dashboard.admin, steps: dashboard.admin.steps.filter(item => item.action?.href !== "/user-management") };
    }
    return dashboard[role];
  }
  if (pathname === "/risk-management/incidents/new" || pathname === "/risk-management/hazards/new" || pathname === "/risk-management/assessments/new") {
    return REPORT_ROLES.includes(role) ? common[pathname] : restricted(role, "risk management", "/risk-management");
  }
  if (pathname === "/risk-management/risk-register/new") {
    return MANAGE_ROLES.includes(role) ? common[pathname] : restricted(role, "risk management", "/risk-management");
  }
  if (pathname === "/ppe-management/inspections/new") {
    return REPORT_ROLES.includes(role) ? common[pathname] : restricted(role, "PPE management", "/ppe-management");
  }
  if (pathname.startsWith("/risk-management")) {
    if (!REPORT_ROLES.includes(role)) return restricted(role, "risk management", "/risk-management");
    return {
      title: "Manage workplace risks", intro: `${label[role]} guidance for observations, assessments and follow-up.`,
      steps: [
        step("Capture the facts", "Record the event or hazard promptly with the actual time, location and immediate precautions.", "Check the report is saved and synced.", link("Log an event", "/risk-management/incidents/new")),
        step("Evaluate exposure", "Identify people exposed and existing controls before rating likelihood and severity.", "Check assumptions with workers who know the task.", link("Open assessments", "/risk-management")),
        role === "she_rep"
          ? step("Escalate control actions", "Share proposed controls and overdue items with the SHE officer. Register ownership and closeout need officer or administrator review.", "Confirm who owns the next action.")
          : step("Track the register", "Assign owners, due dates and review intervals to controls, then verify implementation before closing a risk.", "Check that evidence supports status changes.", link("Add register entry", "/risk-management/risk-register/new")),
      ],
    };
  }
  if (pathname.startsWith("/sheq-audit")) {
    if (!REPORT_ROLES.includes(role)) return restricted(role, "SHEQ audits", "/sheq-audit");
    return {
      title: "Work through a SHEQ audit", intro: role === "she_rep" ? "Execute assigned checks and pass findings to the person managing the audit." : "Plan, execute and verify audits against the approved scope.",
      steps: [
        role === "she_rep"
          ? step("Confirm your assigned scope", "Open an existing audit and check the area, date, checklist and auditor instructions.", "Escalate scope changes to the audit owner.", link("Open SHEQ audits", "/sheq-audit"))
          : step("Plan the audit", "Set the area, scope, date, auditor and applicable checklist before fieldwork.", "Check the plan covers the processes and people being audited.", link("Open SHEQ audits", "/sheq-audit")),
        step("Collect evidence", "Record observations against each checklist point. Describe what was seen, where and when; distinguish evidence from interpretation.", "Findings should be reproducible from the notes."),
        step("Follow up findings", "Identify the finding, action owner and due date. Verify corrective action effectiveness before closeout under the authorised process.", "Check evidence and unresolved items before marking complete."),
      ],
    };
  }
  if (pathname.startsWith("/ppe-management")) {
    if (!REPORT_ROLES.includes(role)) return restricted(role, "PPE management", "/ppe-management");
    return {
      title: "Check PPE suitability and condition", intro: "Use the task hazards and role matrix to choose and inspect the right PPE.",
      steps: [
        step("Confirm the requirement", "Compare the job role and task hazards with the PPE matrix before issue or inspection.", "Check the selected item meets the relevant specification."),
        step("Inspect condition", "Look for damage, contamination, expiry and failed functions, following the item checklist.", "Record defects as findings instead of passing unchecked items.", link("New PPE inspection", "/ppe-management/inspections/new")),
        step("Follow up", "Document issue, replacement or repair; prevent defective PPE from being reused.", "Check the record shows who is responsible and when it will be resolved."),
      ],
    };
  }
  if (pathname.startsWith("/she-meetings")) {
    const canCreate = REPORT_ROLES.includes(role);
    return {
      title: "Use SHE meetings and programmes", intro: canCreate ? "Turn observations and decisions into assigned follow-up." : "Review meeting information shared with your role and raise gaps with the SHE team.",
      steps: canCreate ? [
        step("Prepare the purpose", "State the topic, date, location, participants and outcome you expect from the meeting or programme.", "Check the invite reaches the people who need to act."),
        step("Record decisions", "Capture what was agreed, including each action, responsible person and due date.", "Confirm the minutes distinguish a decision from a suggestion."),
        role === "she_rep"
          ? step("Pass on follow-up", "Share outstanding actions with the SHE officer who manages the record and check progress with the assigned owner.", "Confirm the next review date is known.")
          : step("Manage follow-up", "Review open actions, evidence and overdue dates before updating the meeting or programme status.", "Check that completion is supported by evidence."),
      ] : [
        step("Review the schedule", "Read upcoming meetings and programmes relevant to your work area.", "Confirm the date, location and required participation."),
        step("Raise missing information", "Ask the meeting owner or SHE team about unclear decisions or actions.", "Confirm who owns the follow-up."),
      ],
    };
  }
  if (pathname.startsWith("/training-competence")) {
    return {
      title: "Check training and competence", intro: MANAGE_ROLES.includes(role) ? "Keep course requirements and completion records current." : "Review training relevant to your duties and escalate missing evidence.",
      steps: [
        step("Check the requirement", "Compare the task and job role with required training and the current course or record.", "Identify any missing, expired or unverified competence."),
        REPORT_ROLES.includes(role)
          ? step("Record evidence", "Enter a completion record only after checking the participant, course, date and supporting evidence.", "Check the record belongs to the correct person and course.")
          : step("Request an update", "Contact the SHE officer with the course, person and evidence that needs to be reviewed.", "Do not treat a planned course as completed."),
        step("Follow up", "Review upcoming renewals and ensure people are not assigned tasks without required competence.", "Confirm the responsible person knows the next action."),
      ],
    };
  }
  if (pathname.startsWith("/emergency-preparedness")) {
    return {
      title: "Understand emergency readiness", intro: MANAGE_ROLES.includes(role) ? "Keep plans, resources and drill findings usable for the site." : "Know the arrangements for your area and report gaps promptly.",
      steps: [
        step("Know the response", "Check the alarm method, evacuation route, assembly point and emergency contacts for the location.", "Confirm the arrangements with the site owner."),
        step("Check resources", "Review equipment and response roles against the plan; report missing or unavailable resources.", "Know who to notify if a resource is not ready."),
        MANAGE_ROLES.includes(role)
          ? step("Review drills", "Record drill observations and assign actions for delays or failures, then verify closeout.", "Check that the plan reflects lessons from the drill.")
          : step("Raise gaps", "Tell the responsible SHE officer about unclear instructions or blocked routes.", "Confirm the concern reaches someone able to act."),
      ],
    };
  }
  if (pathname.startsWith("/contractor-safety") || pathname.startsWith("/health-monitoring")) {
    const contractor = pathname.startsWith("/contractor-safety");
    const section = contractor ? "contractor safety" : "health monitoring";
    if (!MANAGE_ROLES.includes(role)) return restricted(role, section, contractor ? "/contractor-safety" : "/health-monitoring");
    return {
      title: contractor ? "Manage contractor safety" : "Manage exposure and health records",
      intro: contractor ? "Check prerequisites before work and verify controls during the job." : "Use verified exposure and screening information to plan follow-up.",
      steps: contractor ? [
        step("Check the work scope", "Identify the contractor, location, task, hazards and the people supervising the work.", "Check induction and required documents are current."),
        step("Verify precautions", "Review permit conditions, PPE, isolations and controls against the actual work on site.", "Escalate missing controls before work proceeds."),
        step("Close the loop", "Record supervision findings, actions and evidence before closing the job.", "Confirm the responsible person has signed off through the proper process."),
      ] : [
        step("Identify exposure", "Link the worker or exposure group to the task and agent being monitored.", "Check sample date, units and context before interpretation."),
        step("Review results", "Compare verified measurements and screening summaries with the relevant criteria and professional advice.", "Escalate abnormal results through the appropriate confidential process."),
        step("Plan follow-up", "Record responsible people, review dates and controls without exposing unnecessary medical details.", "Check the action is documented and access is appropriate."),
      ],
    };
  }
  return {
    title: "Review this page", intro: `${label[role]} guidance for the information available on this page.`,
    steps: [
      step("Understand the scope", "Read the current records, dates and responsibilities before taking action.", "Check that the information applies to your location and role."),
      step("Record or escalate", REPORT_ROLES.includes(role) ? "Use the available controls to enter factual details within your permissions, or escalate work outside your scope." : "Tell the responsible SHE officer or administrator about missing or inaccurate information.", "Confirm the responsible person knows what needs attention."),
      step("Verify follow-up", "Review the saved status and outstanding actions. This guide does not submit, approve or close a record.", "Check the result in the relevant workspace."),
    ],
  };
}
