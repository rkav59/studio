export const mimoWorkflows = {
  incidents: {
    label: "Incident reporting",
    action: "Draft an incident report",
    prompt: "Draft the incident narrative from the details I provide. Keep the sequence and immediate response clear. Separate observed facts from unknowns, and ask for missing information before writing the draft.",
  },
  investigations: {
    label: "Investigations",
    action: "Review evidence and possible causes",
    prompt: "Review the investigation evidence I provide or attach. Separate verified facts from possible immediate, underlying and root causes, and list what would confirm or rule out each hypothesis. Cite supporting evidence.",
  },
  risk: {
    label: "Risk Management",
    action: "Suggest hazards and controls",
    prompt: "Suggest hazards, who may be exposed, credible consequences and controls for the task I describe. Prioritise the hierarchy of controls and identify anything that needs a site check. Ask for the task details if they are missing.",
  },
  audit: {
    label: "SHE Audits",
    action: "Draft findings and corrective actions",
    prompt: "Draft audit findings and corrective actions from the evidence and criteria I provide. Separate evidence, finding and proposed action. Flag missing criteria or evidence and leave unconfirmed owners and dates open.",
  },
  meetings: {
    label: "SHE Meetings",
    action: "Draft minutes and actions",
    prompt: "Turn the meeting notes I provide into concise minutes, decisions and action items. Use only the owners and dates the notes confirm. Mark any unassigned owner or missing date for follow-up.",
  },
  training: {
    label: "Training",
    action: "Prepare training material",
    prompt: "Prepare training material for the topic, audience and duration I provide. Include learning objectives, a short practical activity and a knowledge check. Flag material that needs site-specific review.",
  },
  emergency: {
    label: "Emergency Preparedness",
    action: "Review emergency arrangements",
    prompt: "Review the emergency arrangements I provide. Identify gaps in roles, communications, evacuation, accountability, equipment and drill follow-up. Avoid assuming routes, contacts or resources that have not been confirmed.",
  },
  ppe: {
    label: "PPE Management",
    action: "Suggest PPE requirements",
    prompt: "Suggest PPE requirements for the task and exposures I describe. Explain the selection, compatibility and limitations, and flag items that require verification against the site risk assessment and manufacturer guidance.",
  },
  library: {
    label: "Library",
    action: "Summarise a document",
    prompt: "Summarise and analyse the Library document I name or attach. Cite the document, identify decisions and actions, and flag any missing or partial sections. Ask for the document if none is available.",
  },
  dashboard: {
    label: "Dashboard",
    action: "Explain performance trends",
    prompt: "Explain changes in the dashboard figures I provide. Identify the comparison period, denominator and missing data, and distinguish observed changes from possible causes. Do not infer totals from search results.",
  },
} as const;

export type MimoWorkflow = keyof typeof mimoWorkflows;

const routeWorkflows: [string, MimoWorkflow][] = [
  ["/risk-management/incidents", "incidents"],
  ["/risk-management/investigations", "investigations"],
  ["/risk-management", "risk"],
  ["/sheq-audit", "audit"],
  ["/she-meetings", "meetings"],
  ["/training-competence", "training"],
  ["/emergency-preparedness", "emergency"],
  ["/ppe-management", "ppe"],
  ["/library", "library"],
  ["/dashboard", "dashboard"],
];

export function mimoWorkflowForPath(path: string) {
  return routeWorkflows.find(([prefix]) => path === prefix || path.startsWith(prefix + "/"))?.[1];
}
