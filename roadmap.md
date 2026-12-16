- [x] Unify subscription CTAs around a three-plan selector and direct selected-plan checkout, including bank executives; desktop/mobile selection checks passed.
- [x] Preserve all three selected checkout plans through sign-in and connect verified activation to the member dashboard.
- [x] Enforce captured-payment-only atomic activation and date-valid plan access; preserve settled records. Activation predicate regressions passed; live provider activation remains blocked below.
- [x] Show live available services and permitted allocated loan data in the member dashboard; verified real claim, Excel export, discounts, Premium denial, expired-access denial and automatic admin availability updates.
- [ ] Verify live Razorpay checkout and actual new-user mobile verification; blocked because payment setup was declined and no SMS verification service is configured.
- [x] Add admin Excel mapping, validation, batched duplicate-safe imports and inventory/history monitoring.
- [x] Implement monthly 3/10/50 credits with permanent executive history and automatic fresh/reused lead rotation.
- [x] Add executive Excel downloads and verify imports, allocation, permissions and subscription credits end-to-end.
- [x] Import all valid numbers from seven approved uploaded workbooks: 506,411 valid unique imported identities preserved; one invalid number excluded.
- [x] Reproduce screenshot error and isolate connection-settings packaging failure.
- [x] Repair packaging without editing generated integration files or changing the UI.
- [x] Run regression checks: two passing tests, 48 desktop/mobile page checks, 30 footer clicks, primary navigation, searches, and selected-plan payment navigation.
- [x] Verify signed-in member dashboard, subscription history, plan return, lead quota and Excel downloads with an isolated test account; no paid transaction was simulated.
- [x] Restore readable homepage plan cards; all three buttons preserve selected plans at three screen sizes.
- [x] Repair preview connection replacement and asset hydration mismatch; three regression tests and 49 local page checks passed. Hosted preview verification unavailable without an active preview tab; recovered member-navigation warnings remain outside fresh-tab checks.
- [x] Repair recurring hosted missing-public-settings error: public-only build fallback, refreshed Cloud bindings, six passing regression tests, seventeen public pages loaded without runtime errors; hosted update requires publishing.
- [x] Remove branch pages, sections, navigation, copy and unused assets website-wide; 69 desktop/tablet/mobile page checks passed, no branch references remain in src/public, and the deleted page returns 404. Signed-in-only content remains unverified without a selected account.
- [x] Verify all three payment plan clicks update the amount and scroll to the summary without opening checkout; 12 desktop/mobile checks and eight related regressions passed.

- [x] Repair username/email sign-in and password-manager form semantics; real registration and repeat email/username login reach the dashboard.
- [x] Add email password reset request and recovery page with secure session checks; same-site redirects and invalid-link denial tested.
- [x] Verify registration, repeat login, reset request error handling and desktop/mobile states without making a payment; 20 rule/regression tests pass.
- [ ] Verify reset email inbox delivery and follow a real emailed recovery link; blocked by lack of access to a member inbox. Browser password-manager save prompts require the user's Chrome profile.
- [x] New Year launch: leads locked in the database until 1 Jan 2027 00:00 IST; countdown lock screen opens only when a paid member tries to unlock leads, and launch time is served only to paid members. Unpaid, paid (simulated), mobile and launch-moment checks passed; a real paid account was not used.

- [x] Verify separate Admin Login, user activity, masked single-use recovery links, manual extra leads and plan upgrades; real admin/member browser checks and backend quota tests passed.
- [x] Add and verify admin ON/OFF daily lead-claiming control: ON permits claims only from 11:00 AM IST; OFF removes only the daily time restriction, preserving the New Year lock.

- [ ] Verify the new admin area on the published site; it currently has a different browser database connection from preview, and this request did not authorize changing the existing global connection.
