import "server-only";
import { syncLibraryDocuments } from "./sync";
import { syncOperationalRecords } from "./record-sync";
export async function syncWorkspaceKnowledge(org?:string){
 const [documents,records]=await Promise.all([syncLibraryDocuments(org),syncOperationalRecords(org)]);
 return {configured:documents.configured&&records.configured,processed:documents.processed+records.processed};
}
