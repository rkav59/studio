export const DOCUMENT_CATEGORIES=["Investigation report","Incident report","Audit report","Meeting minutes","Certificates","Training records","Risk assessment","Policies and procedures","Inspection report","Permits and approvals","Safety data sheets","Environmental records","Other"] as const;
export type DocumentCategory=typeof DOCUMENT_CATEGORIES[number];
export const canDeleteLibraryItems=(role?:string)=>role==="admin"||role==="she_officer";
