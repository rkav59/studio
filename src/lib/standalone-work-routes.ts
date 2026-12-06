export type LegacySearchParams = Record<string,string|string[]|undefined>;
/** Preserve saved record, review-mode and asset parameters when moving old routes. */
export function standaloneWorkUrl(destination:string,params:LegacySearchParams={}) {
 if (!/^\/(?:permit-to-work|job-cards)(?:\/|$)/.test(destination)) throw new Error("Invalid work module destination.");
 const query = new URLSearchParams();
 for (const [key,value] of Object.entries(params)) {
  if (Array.isArray(value)) value.forEach(item=>query.append(key,item));
  else if (value!==undefined) query.append(key,value);
 }
 return destination+(query.size?"?"+query.toString():"");
}
