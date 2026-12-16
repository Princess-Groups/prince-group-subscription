<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Normalize literal bracket-style VITE environment access in the generated browser client through the pre-transform plugin; Vite's Oxc define replacement otherwise drops these values. Keep generated integration files unchanged.
- Embed available public browser connection settings in that transform for both SSR and browser output; do not embed server secrets.
- Resolve only the two public browser connection settings from build env with a checked-in public fallback; blank env values must not erase them, and missing values fail at build time to prevent hosted blank pages.
- Rewrite asset-pointer URLs only during production builds so local SSR and browser hydration use identical asset addresses.
- Public directory and opportunity SELECT policies expose only status='available' listings; preserve admin management policies and separate subscription-gated phone access to prevent unpublished listing exposure.
- Loan imports use normalized phone identities and immutable executive history; allocation and paid-period credits are transactionally enforced in database functions to prevent concurrent or repeat claims.
- Parse Excel in the browser with positional mapping and preview, then submit retry-safe batches of 500; never embed private uploaded lead workbooks in public assets.
- Keep checkout selections in validated route search and allowlisted sign-in return paths; this preserves the chosen plan without external redirects.
- Read the member catalog through authenticated database functions and refresh visible inventory queries periodically; this keeps availability current without exposing unallocated candidate identities.
- Apply date-valid subscription checks and transactional monthly credits to both automatic and manual lead assignments; this prevents alternate allocation paths from bypassing plan quotas.
- Activate captured payments and their monthly subscriptions through a server-only atomic database function after provider order, currency and stored-amount checks; this prevents authorization-only access and partial activation.
- Saving customer details preserves phone verification only for the unchanged verified number or an Auth-confirmed matching phone; typed phone numbers are not verification evidence.
- Payment plan clicks update validated route search before scrolling to the summary; checkout remains a separate manual form submission.
- Resolve username aliases only on the server and return a session only after password authentication; this avoids exposing account emails through public profile lookup.
- Password recovery uses a public recovery page and same-site allowlisted reset links, never a generic signed-in session; this prevents ordinary login from being treated as password recovery.
- Give authentication forms stable named username, email and password fields with standard autocomplete tokens; browser password managers own credential storage and prompting.
- Gate member lead claim, reveal, download and lead-row reads on the database launch-time function; the countdown UI reads server time and is display-only, so client clocks and direct API calls cannot open access early.
- Serve the lead launch instant only from the database status function to active subscribers and admins, and render the countdown only inside the unlock-attempt lock dialog; never bundle the launch time or show it on other surfaces.
- Apply the checked-in service Offer Price list over service rows wherever they are loaded (public list and member catalog), deduplicating by name; deployments read different databases, so displayed prices must not depend on which one is connected.

- Admin recovery generates masked single-use Auth recovery links, never passwords; check the caller role before privileged work and clear recovery values on dialog close.
- Create the reserved administrator through the server's ADMIN_PASSWORD secret and protected user_roles, never client credentials or public role claiming.
- Daily lead-claim access is enforced by database server time in Asia/Kolkata; the admin switch never bypasses launch locks, subscription validity or quotas.
- Admin-added credits augment the current paid period and survive plan upgrades; preserve used counts and immutable executive history.
- Admin user listings use database search and paging, and login activity deduplicates by verified Auth session ID to avoid fake repeats on refresh.
- The checked-in public connection fallback must name the same backend the server functions use; a browser client on another project rejects server-issued sessions and breaks every sign-in on the published site.
- Admin sign-in falls back to a public password check plus the signed-in is_admin database check when the host lacks the project's private keys; a second deployment must not report the admin password as unset.
- The Admin Login page sends a copy of the site whose browser connection differs from the checked-in backend to the canonical Admin Login; such a copy accepts the password and then refuses the session.
