# Search indexing repair

## Scope

Search Console's 404 report identified only `https://sheiqpro.com/favicon.ico`
(first detected 19 December 2026; last crawl 22 December). Live checks on
24 December confirmed the missing icon, robots.txt and sitemap.xml.

This branch restores the icon using the existing approved logo, adds crawler
configuration, publishes a sitemap of the three public policy pages, gives each
policy its own canonical URL, and adds permanent redirects from the conventional
login, signup and policy aliases. No existing internal links used those aliases.
Unimplemented marketing URLs continue returning 404.

The home page currently redirects visitors to authentication. It, account pages,
workspace modules and record URLs are deliberately absent from the sitemap.
Add a real public landing page to the allowlist when it is released. A missing
robots.txt did not prevent Google from crawling the site.

## Validation

Run `npm run typecheck`, `npm run lint`, `node scripts/check-brand-favicon.mjs`
and `npm run build`. Start the production build locally with `npm start`, then
run `npm run verify:search-indexing`. The HTTP check verifies actual image bytes,
content types, XML, public page content, self-referencing canonical links,
redirect status codes, query preservation and a genuine unknown-route 404.

## Release after owner approval

Automatic deployments are disabled for `fix/search-indexing-404` in vercel.json.
Do not merge, deploy or change live domain settings before the owner's approval.

1. Merge the reviewed repair into the production branch and verify the Vercel
   deployment reaches READY. Repeat the HTTP check against https://sheiqpro.com.
2. Add an explicit permanent www-domain redirect. The project-domain reads on
   24 December listed only the apex and the default Vercel hostname; www currently
   uses Vercel's automatic 307 fallback. Refresh the domain list before changing
   it. If it is still absent, call Vercel `add_project_domain` with:

   ```json
   {
     "idOrName": "prj_HL7mhYyfFKt33BJ9pODqSP3l66Mr",
     "teamId": "team_H7DSSCA1HmQJJ5t5wh36NJmA",
     "requestBody": {
       "name": "www.sheiqpro.com",
       "redirect": "sheiqpro.com",
       "redirectStatusCode": 308
     }
   }
   ```

   If www has since been added, edit its existing redirect instead of adding a
   duplicate. Do not transfer the domain from another project or change DNS
   without resolving the conflict. Complete any returned ownership verification.
   Verify HTTPS and that `/` and `/privacy-policy?source=verification` redirect
   with 308 to the matching apex path and preserve the query.
3. With explicit confirmation for Search Console submissions, submit the new
   sitemap and validate the reported favicon repair. Check the homepage's icon
   metadata; Google can take time to recrawl. No request to index an ICO as a
   searchable document is needed.

## Rollback

Restore the previous production deployment if the release causes a regression.
If the newly added www redirect causes a domain issue, remove only that new
project-domain entry to restore the previous automatic fallback. Keep the apex
domain, unrelated domains, DNS, authentication and business records unchanged.
