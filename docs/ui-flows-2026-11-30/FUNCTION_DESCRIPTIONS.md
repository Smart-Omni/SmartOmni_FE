# SmartOmni main UI flows and business rules

Captured on 30 November 2026 at 1440 × 1000 desktop viewport. 28 principal flows; 70 fresh full-page screenshots (48 API-mode pages and 22 demo pages). FE source 388bc45; BE checkout ae83b09. Docker Compose was built and started locally; all 13 services were running, gateway/postgres/rabbitmq healthy, gateway /health HTTP 200. API FE: http://127.0.0.1:5174. Separate demo FE: http://127.0.0.1:5176.

API-mode means the FE instance was configured for the backend; it does not mean every component uses live data. AI analysis and sales calendar still use local demo logic in that instance. API screenshots use the existing local Owner. Customer, Manager and Super Admin screenshots use explicit frontend fixtures because no API credentials for those roles were available. Shopee downstream reads return HTTP 409 / REFRESH_FAILED; TikTok is not connected. No backend business data was changed: no real registration, invitation, import, stock edit, mapping, refund, checkout, payment, tenant lock or voucher issuance was submitted. Authentication and read-only availability checks were performed. No BE source/configuration/database was edited.

The Business Rules below use the user-supplied SRS section 5.1 baseline, not stale references in older screen specifications. Expected BR behavior and observed implementation are separated. A screenshot or HTTP 200 is not an end-to-end compliance result. BR-061–073 are proposed rules, not official references in this report. Outbox delivery, retry counts, webhook verification, database isolation, claim atomicity and token lifetime require backend/service evidence beyond these screenshots.

## Business rule discrepancies and blockers

- **Customer registration and recovery (BR-045/046):** API registration needs a store subdomain; independent identity and cross-shop behavior need verification. Legacy demo requires email verification and uses 10-minute recovery tokens, conflicting with the no-verification / 30-minute baseline.
- **Loyalty points and vouchers (BR-045/047/050/052/053):** API UI describes one balance across marketplace shops and says points are not deducted for rewards. Legacy demo awards 65 points for 650,000 VND instead of 650 and restricts claims by original buyer. These are not compliant reference journeys.
- **Return inspection (BR-036/037/038):** API inspection accepts optional video URL rather than required evidence-image upload and does not show complete condition-based sellable/quarantine allocation. Live after-sales is blocked by connections.
- **Inventory movement (BR-027/028/029):** Inline adjustment has no reason field, truncates with parseInt, and its success toast is not confirmation of marketplace delivery or five-attempt retry behavior.
- **AI and planning (BR-006/041/043/044):** API-mode AI is simulated and accessible to the local Free Owner. Calendar events are local and use browser-global storage keys. Live Pro gating, tenant isolation and real AI inputs are not demonstrated.
- **Manager and campaign authorization (BR-004/054):** Direct user creation coexists with invitation onboarding; legacy Managers use individual permissions. Campaign pages are not consistently Owner-only in API portal routing. Backend enforcement remains unverified.
- **Store profile and actual profit (BR-007/040/042):** Store description, announcement and policy editors are missing in API settings. Live seller-cost ledger and reconciled actual profit are not available in the API portal.
- **Marketplace operations (BR-013–040/057–060):** Expired Shopee authorization and absent TikTok connection block real order, shipping, return and voucher issuance demonstrations. No simulated success is substituted for these outcomes.

## 01 Sign in and sign out

**Actor:** All account roles

**Evidence status:** Partial verification

**Function Description:** The Sign In page authenticates an existing account and opens the workspace permitted for its role and tenant.

**Function Trigger:** A visitor selects Sign in from the landing page, Storefront or a protected route.

### Sign in

- **Button/Navigation:** Email address; Password; Sign in
- **Trigger:** Enter credentials and select Sign in.
- **Function:** Normalize the email, call the authentication API, store the returned session and route Owner/Manager to their workspace, Customer to their profile, or Super Admin to tenant administration. An error must not create a session.

### Show or hide password

- **Button/Navigation:** Password eye icon
- **Trigger:** Select the eye icon.
- **Function:** Switch the password field between masked and visible text. This does not submit credentials.

### Sign out

- **Button/Navigation:** Sign out / sidebar exit icon
- **Trigger:** Select sign out.
- **Function:** Call logout and clear the local API session even if the logout request fails; subsequent protected navigation requires sign-in.

**Business Rules:** BR-006

- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.

**Observed result and verification limits:** The existing local Owner authenticated successfully. Opening /admin/tenants as Owner redirected to /merchant/shops. Other API roles, suspended tenants, expired-token handling and server authorization were not exercised. BR-052/053 do not describe authentication.

**Screenshots:**

- [api-landing (API)](screenshots/api-landing.png) — /
- [api-login (API)](screenshots/api-login.png) — /auth/login
- [api-roles (API)](screenshots/api-roles.png) — /auth/register
- [api-profile (API)](screenshots/api-profile.png) — /merchant/profile

**Source evidence:**

- [src/features/auth/pages/LoginPage.jsx](../../src/features/auth/pages/LoginPage.jsx)
- [src/services/api/auth.js](../../src/services/api/auth.js)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)

## 02 Customer registration

**Actor:** Visitor

**Evidence status:** BR mismatch

**Function Description:** The API Customer Registration page creates a Customer account using the existing authentication endpoint.

**Function Trigger:** Select Continue as Customer from account selection.

### Register a Customer

- **Button/Navigation:** Full name; Email address; Phone (optional); Store subdomain; Password; Confirm password; Create Customer account
- **Trigger:** Complete the API form and submit.
- **Function:** Check matching passwords and a valid 3–30 character subdomain, normalize email and subdomain, and call registration. On API success, establish the returned session and open /customer/profile. API errors remain on the form.

### Use demo registration controls

- **Button/Navigation:** Create account; password eye icons; Continue with Google
- **Trigger:** Open the separate demo page and use its controls.
- **Function:** The demo supports show/hide passwords and reports that Google sign-up is not connected. Its registration creates an in-memory unverified account and navigates to Verify Email.

### Navigate to sign-in

- **Button/Navigation:** Already have an account? Sign in
- **Trigger:** Select the link.
- **Function:** Open Customer sign-in without submitting the registration form.

**Business Rules:** BR-045, BR-046

- **BR-045:** Customer identity is independent of tenants; normalized emails are unique. One account visits multiple Storefronts; claims, points, tiers and vouchers stay isolated per shop.
- **BR-046:** Email verification is not required. Password recovery uses a single-use email token valid for 30 minutes.

**Observed result and verification limits:** BR-046 requires no email verification. The API route follows that direction; its /customer/verify-email route is unavailable. The demo verification journey conflicts with BR-046 and is included only as legacy evidence. The API form still requires a store subdomain, so tenant-independent identity and cross-shop access under BR-045 need backend/account-contract verification. No real Customer account was created. The example reference BR-052/053 must be replaced with BR-045/046.

**Screenshots:**

- [api-customer-register (API)](screenshots/api-customer-register.png) — /auth/register/customer
- [api-verification-unavailable (API)](screenshots/api-verification-unavailable.png) — /customer/verify-email
- [demo-customer-registration (DEMO)](screenshots/demo-customer-registration.png) — /auth/register/customer
- [demo-customer-password-mismatch (DEMO)](screenshots/demo-customer-password-mismatch.png) — /auth/register/customer
- [demo-google-not-connected (DEMO)](screenshots/demo-google-not-connected.png) — /auth/register/customer
- [demo-customer-verify-email (DEMO)](screenshots/demo-customer-verify-email.png) — /customer/verify-email

**Source evidence:**

- [src/features/auth/pages/ApiRegisterCustomer.jsx](../../src/features/auth/pages/ApiRegisterCustomer.jsx)
- [src/features/customer/CustomerRegisterPage.jsx](../../src/features/customer/CustomerRegisterPage.jsx)
- [src/features/customer/customerStore.js](../../src/features/customer/customerStore.js)
- [src/app/router/index.jsx](../../src/app/router/index.jsx)

## 03 Password recovery

**Actor:** Account holder

**Evidence status:** Partial verification

**Function Description:** The recovery page requests an email reset link and accepts a new password when opened with a token.

**Function Trigger:** Select Forgot password? from Sign In or open the recovery link received by email.

### Request a reset

- **Button/Navigation:** Email address; Request password reset
- **Trigger:** Enter an email and submit.
- **Function:** Call forgot-password and show a generic acknowledgement after success so the UI does not disclose whether the account exists.

### Set a new password

- **Button/Navigation:** New password; Confirm new password; Update password
- **Trigger:** Open a token link, enter matching passwords and submit.
- **Function:** Check password confirmation, send the token and passwords to the API, clear the session after success and offer sign-in.

### Return to sign-in

- **Button/Navigation:** Back to sign in
- **Trigger:** Select the footer link.
- **Function:** Open Sign In without changing the password.

**Business Rules:** BR-046

- **BR-046:** Email verification is not required. Password recovery uses a single-use email token valid for 30 minutes.

**Observed result and verification limits:** BR-046 requires a single-use token valid for 30 minutes. The FE forwards the token and cannot prove expiry or single-use behavior. No reset email was sent and no password changed. The reset screenshot uses an explicitly invalid documentation token to display the form, not a working credential. Older demo recovery uses 10 minutes, which is not the supplied BR baseline.

**Screenshots:**

- [api-forgot (API)](screenshots/api-forgot.png) — /auth/reset-password
- [api-reset (API)](screenshots/api-reset.png) — /auth/reset-password?token=invalid-documentation-token

**Source evidence:**

- [src/features/auth/pages/ApiResetPassword.jsx](../../src/features/auth/pages/ApiResetPassword.jsx)
- [src/services/api/auth.js](../../src/services/api/auth.js)
- [src/features/customer/customerStore.js](../../src/features/customer/customerStore.js)

## 04 Tenant Admin registration

**Actor:** Visitor becoming Tenant Admin

**Evidence status:** Partial verification

**Function Description:** The Owner registration wizard collects Owner details and store details, then reviews a new Free tenant before submission.

**Function Trigger:** Select the Owner account type from account selection.

### Enter Owner details

- **Button/Navigation:** Full name; Email address; Password; Confirm password; Continue
- **Trigger:** Complete the first step and continue.
- **Function:** Require a name, valid email, a password of 6–100 characters and matching confirmation. Mismatch keeps the wizard on Owner details.

### Configure the store

- **Button/Navigation:** Store name; Store subdomain; Continue
- **Trigger:** Enter the store identity.
- **Function:** Check the subdomain format and ask the public availability endpoint. Only an available checked subdomain permits the review step.

### Create the account and tenant

- **Button/Navigation:** Review; Create account
- **Trigger:** Review the details and confirm.
- **Function:** Recheck availability, send onboarding with plan_type FREE, clear credential fields on success and offer Continue to sign in. This step does not activate Pro.

**Business Rules:** BR-003, BR-006, BR-008

- **BR-003:** A Tenant Admin registers and administers one logical store with its own subdomain, data, configuration, users and subscription.
- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.
- **BR-008:** New tenants start Free: 100 SKUs and one marketplace connection. Pro removes plan-specific limits and enables AI; activation requires confirmed payment. BR-002 still caps one shop per marketplace.

**Observed result and verification limits:** The mismatch, store-details and review states were captured without submitting onboarding. No tenant or account was created. The API wizard hardcodes FREE and therefore differs from the old demo plan-selection wizard. Availability checking alone does not prove uniqueness under concurrent registration.

**Screenshots:**

- [api-owner-register (API)](screenshots/api-owner-register.png) — /auth/register/owner
- [api-owner-register-mismatch (API)](screenshots/api-owner-register-mismatch.png) — /auth/register/owner
- [api-owner-register-store (API)](screenshots/api-owner-register-store.png) — /auth/register/owner
- [api-owner-register-review (API)](screenshots/api-owner-register-review.png) — /auth/register/owner

**Source evidence:**

- [src/features/auth/pages/ApiRegisterOwner.jsx](../../src/features/auth/pages/ApiRegisterOwner.jsx)
- [src/services/api/tenant.js](../../src/services/api/tenant.js)

## 05 Manager invitation and access

**Actor:** Tenant Admin and Manager

**Evidence status:** BR mismatch

**Function Description:** Tenant Admin invites an existing unassigned Manager by email; the Manager accepts or declines a pending invitation.

**Function Trigger:** Open Settings > Manager invitations; a Manager opens Workspace invitations.

### Send an invitation

- **Button/Navigation:** Manager email address; Send invitation
- **Trigger:** Tenant Admin enters a Manager email and submits.
- **Function:** Normalize the email, send the invitation and reload the sent list. The page tells the Owner to use an existing Manager account without a workspace.

### Respond or revoke

- **Button/Navigation:** Accept invitation; Decline invitation; Revoke invitation; Confirm
- **Trigger:** Select an available pending invitation action and confirm.
- **Function:** Only nonexpired PENDING invitations expose actions. Acceptance uses the new tenant session and opens the workspace; decline/revoke refresh the list.

### Restrict Owner-only functions

- **Button/Navigation:** Store settings; Subscription & Billing; TikTok settlements
- **Trigger:** A Manager attempts to open an Owner-only function.
- **Function:** API portal omits Owner-only navigation and blocks the content. An unassigned Manager has invitations and profile, rather than tenant operations.

**Business Rules:** BR-004, BR-006

- **BR-004:** Managers join through an email invitation they may accept or decline. Managers have equal operational rights and cannot access Tenant Admin store settings, billing or settlements.
- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.

**Observed result and verification limits:** Owner sent-list UI was captured, with no invitation sent or revoked. No real Manager login was available. Legacy Manager demo uses granular permissions, whereas BR-004 specifies equal operational rights: it must not be treated as the acceptance criterion for the new rule. Direct Create user also exists and needs scope alignment with invitation-only Manager onboarding.

**Screenshots:**

- [api-invitations (API)](screenshots/api-invitations.png) — /merchant/invitations
- [demo-manager-orders (DEMO)](screenshots/demo-manager-orders.png) — /merchant/manager/orders

**Source evidence:**

- [src/features/integration/ApiInvitations.jsx](../../src/features/integration/ApiInvitations.jsx)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)
- [src/services/api/users.js](../../src/services/api/users.js)

## 06 Personal profile and account administration

**Actor:** Account holder and authorized account administrator

**Evidence status:** Partial verification

**Function Description:** Users inspect their own profile and change supported profile/password fields; authorized administrators see a user directory.

**Function Trigger:** Open Settings > Your profile or User accounts.

### Edit the profile

- **Button/Navigation:** Edit profile; Full name; Phone; Avatar URL; Save profile; Save contact only
- **Trigger:** Open the editor, change fields and save.
- **Function:** Use the profile PUT or contact PATCH API and update the displayed session profile only after success; preserve edits after failure.

### Change password

- **Button/Navigation:** Change password; Current password; New password; Confirm new password
- **Trigger:** Complete and submit the dialog.
- **Function:** Reject mismatch locally; send the change-password payload to the server. Successful change offers a new sign-in.

### Inspect user administration

- **Button/Navigation:** Search; Role; Status; Create user; Edit; Assign role; Enable/Disable
- **Trigger:** An authorized administrator opens a directory action.
- **Function:** Search and paginate server users; mutation dialogs require confirmation and use the permitted role list. Opening a dialog does not create an account.

**Business Rules:** BR-004, BR-005, BR-006

- **BR-004:** Managers join through an email invitation they may accept or decline. Managers have equal operational rights and cannot access Tenant Admin store settings, billing or settlements.
- **BR-005:** Super Admin administers the platform and tenants without owning tenant business data.
- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.

**Observed result and verification limits:** Owner profile, directory and dialogs were captured without saving changes. Create user supports direct account creation and should not be described as the BR-004 email invitation flow. API tests cover payload contracts separately; these screenshots do not establish server-side role enforcement.

**Screenshots:**

- [api-profile (API)](screenshots/api-profile.png) — /merchant/profile
- [api-edit-profile (API)](screenshots/api-edit-profile.png) — /merchant/profile
- [api-password-dialog (API)](screenshots/api-password-dialog.png) — /merchant/profile
- [api-users (API)](screenshots/api-users.png) — /merchant/users
- [api-create-user (API)](screenshots/api-create-user.png) — /merchant/users

**Source evidence:**

- [src/features/integration/ApiProfile.jsx](../../src/features/integration/ApiProfile.jsx)
- [src/features/integration/ApiUsers.jsx](../../src/features/integration/ApiUsers.jsx)
- [src/services/api/users.js](../../src/services/api/users.js)

## 07 Store profile and appearance

**Actor:** Tenant Admin

**Evidence status:** BR gap

**Function Description:** Store settings controls the supported branding and contact details shown on the Storefront.

**Function Trigger:** Open Settings > Store settings.

### Edit supported fields

- **Button/Navigation:** Store name; Logo URL; Banner URL; Primary color; Contact phone; Store address; Save changes
- **Trigger:** Change the form and save.
- **Function:** Validate required name, URL fields and color format; update the tenant storefront via the API and show feedback only after success.

### Discard edits

- **Button/Navigation:** Discard changes
- **Trigger:** Select the button before saving.
- **Function:** Restore the last saved form values.

### Preview the storefront

- **Button/Navigation:** Preview storefront
- **Trigger:** Select the preview link.
- **Function:** Open the current tenant subdomain route in a new tab.

**Business Rules:** BR-003, BR-004, BR-007

- **BR-003:** A Tenant Admin registers and administers one logical store with its own subdomain, data, configuration, users and subscription.
- **BR-004:** Managers join through an email invitation they may accept or decline. Managers have equal operational rights and cannot access Tenant Admin store settings, billing or settlements.
- **BR-007:** Store profile includes name, logo, description, contact details, subdomain, appearance, announcement and sales policies.

**Observed result and verification limits:** Live read and preview succeeded. No settings were saved. The API form does not expose description, announcement or sales-policy editing required by BR-007. The UI warns that appearance/contact settings may reset on a BE restart; durable persistence remains unverified.

**Screenshots:**

- [api-settings (API)](screenshots/api-settings.png) — /merchant/settings/profile
- [api-store-preview (API)](screenshots/api-store-preview.png) — /store/local-store

**Source evidence:**

- [src/features/portal/ApiStoreSettings.jsx](../../src/features/portal/ApiStoreSettings.jsx)
- [src/services/api/storefront.js](../../src/services/api/storefront.js)

## 08 Subscription and SaaS payments

**Actor:** Tenant Admin

**Evidence status:** Partial verification

**Function Description:** Subscription & Billing shows the current plan and invoices and can initiate a SePay VietQR subscription payment.

**Function Trigger:** Open Finance > Subscription & Billing.

### Review billing

- **Button/Navigation:** Current plan; invoice status filter; invoice row
- **Trigger:** Open the page or change the status filter.
- **Function:** Read subscription summary and invoices; display status and the selected invoice details.

### Request Pro or renewal

- **Button/Navigation:** Upgrade to Pro / renewal action; SePay VietQR dialog
- **Trigger:** Tenant Admin requests a subscription checkout.
- **Function:** Ask BE for checkout data and show its QR/payment details. This is a SaaS payment, not a merchandise purchase.

### Check payment completion

- **Button/Navigation:** Payment status refresh/polling
- **Trigger:** A pending payment is checked.
- **Function:** Read server payment state. The required rule is that only a verified SePay webhook may establish PAID; the UI must never manually mark it paid.

**Business Rules:** BR-006, BR-008, BR-009, BR-010, BR-011

- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.
- **BR-008:** New tenants start Free: 100 SKUs and one marketplace connection. Pro removes plan-specific limits and enables AI; activation requires confirmed payment. BR-002 still caps one shop per marketplace.
- **BR-009:** SePay VietQR is only for SaaS subscriptions. Merchandise purchases remain on marketplaces.
- **BR-010:** Only Tenant Admin reviews subscriptions, invoices and payment statuses. SaaS payment refunds are unsupported.
- **BR-011:** A subscription is paid only after successful SePay webhook verification. Pending or unverified payments cannot be marked paid.

**Observed result and verification limits:** The Free billing page loaded from the API. No checkout, invoice, payment or renewal was created. Webhook verification and Free/Pro limit transitions were not tested. Code falls back to any historical PAID invoice when deriving isPro, so current-expiry handling needs checking against BR-006/008. Read failures are caught as empty/null data, so a blank invoice list alone is not proof of zero invoices.

**Screenshots:**

- [api-billing (API)](screenshots/api-billing.png) — /merchant/billing

**Source evidence:**

- [src/features/integration/ApiBilling.jsx](../../src/features/integration/ApiBilling.jsx)
- [src/features/portal/components/SepayVietQrModal.jsx](../../src/features/portal/components/SepayVietQrModal.jsx)
- [src/services/api/subscription.js](../../src/services/api/subscription.js)

## 09 Connect and reauthorize marketplaces

**Actor:** Tenant Admin; Manager read access

**Evidence status:** Partial verification

**Function Description:** Shop connections shows Shopee or TikTok authorization and opens the provider authorization flow.

**Function Trigger:** Open Channels > Shop connections and select Marketplace.

### Connect or reconnect

- **Button/Navigation:** Marketplace; Connect / Reconnect Shopee or TikTok Shop
- **Trigger:** Tenant Admin selects the connection action.
- **Function:** Request the authorization URL and navigate to the provider; callback exchanges provider parameters using the signed-in session and reloads the existing connection.

### Review connection status

- **Button/Navigation:** Refresh connection; shop status; token expiry
- **Trigger:** Open the page, return focus or refresh.
- **Function:** Reload connection state; warn about expired/revoked authorization and granted-scope uncertainty. The page refreshes periodically.

### Disconnect

- **Button/Navigation:** Disconnect; Keep connection; Disconnect (keep catalog); Disconnect & wipe shop data
- **Trigger:** Open disconnection and choose whether to proceed.
- **Function:** Require explicit choice; keep catalog or request a wipe only after the matching action. Keep connection cancels without disconnecting.

**Business Rules:** BR-002, BR-006, BR-008, BR-013, BR-014, BR-015

- **BR-002:** Each tenant may connect at most one Shopee shop and one TikTok Shop simultaneously.
- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.
- **BR-008:** New tenants start Free: 100 SKUs and one marketplace connection. Pro removes plan-specific limits and enables AI; activation requires confirmed payment. BR-002 still caps one shop per marketplace.
- **BR-013:** Marketplace connections follow the simulator authorization flow and belong to the correct tenant.
- **BR-014:** Expired or revoked connections require reauthorization through the existing connection without duplicates.
- **BR-015:** Notify Tenant Admin about a lost connection and display a Merchant Portal warning.

**Observed result and verification limits:** Existing local Shopee authorization reports REFRESH_FAILED on downstream operations; TikTok is not connected. No reauthorization, disconnect or wipe was submitted. A single displayed connection per provider does not prove BE enforcement of BR-002 or the Free one-connection limit. Connection warnings were captured.

**Screenshots:**

- [api-shops (API)](screenshots/api-shops.png) — /merchant/shops
- [api-shops-tiktok (API)](screenshots/api-shops-tiktok.png) — /merchant/shops?marketplace=tiktok-shop
- [api-disconnect-review (API)](screenshots/api-disconnect-review.png) — /merchant/shops

**Source evidence:**

- [src/features/integration/ShopeeConnection.jsx](../../src/features/integration/ShopeeConnection.jsx)
- [src/features/integration/ShopeeCallback.jsx](../../src/features/integration/ShopeeCallback.jsx)
- [src/features/integration/TiktokCallback.jsx](../../src/features/integration/TiktokCallback.jsx)

## 10 Import marketplace catalog

**Actor:** Tenant Admin and Manager

**Evidence status:** Partial verification

**Function Description:** Product imports log starts marketplace product import and exposes run-level and item-level results.

**Function Trigger:** Open Catalog & stock > Product imports log and choose Marketplace.

### Import products

- **Button/Navigation:** Import Shopee products / Import TikTok Shop products
- **Trigger:** Select import for an authorized shop.
- **Function:** Request the import, prevent duplicate clicks while busy/running and refresh run history. Imported products retain external associations; this is not marketplace product creation.

### Inspect results

- **Button/Navigation:** Refresh import history; View import details
- **Trigger:** Select a recorded import run.
- **Function:** Show seen/created/updated/failed counts, SKU outcomes and item errors. Display the SKU-limit warning when returned by BE.

### Synchronize external warehouse references

- **Button/Navigation:** Sync warehouses
- **Trigger:** Select the synchronization action.
- **Function:** Ask the selected marketplace adapter to refresh warehouse identifiers; this does not create a second internal tenant warehouse.

**Business Rules:** BR-008, BR-016, BR-017

- **BR-008:** New tenants start Free: 100 SKUs and one marketplace connection. Pro removes plan-specific limits and enables AI; activation requires confirmed payment. BR-002 still caps one shop per marketplace.
- **BR-016:** Internal products originate from marketplace imports. Creating entirely new internal products and publishing them to a marketplace is unsupported. Stop adding SKUs at the subscription limit.
- **BR-017:** Imported products and SKUs retain tenant, shop, external identifier and import-run associations.

**Observed result and verification limits:** Live unified catalog returned two products and seven SKU variants. Both import history APIs returned 409 because Shopee needs attention and TikTok is not connected. No import or warehouse synchronization was triggered. Limit enforcement and import provenance are contract/source requirements, not runtime-confirmed results.

**Screenshots:**

- [api-imports (API)](screenshots/api-imports.png) — /merchant/manager/imports; HTTP failures: 409 /api/v1/marketplace-connections/shopee/products/import-runs
- [api-imports-tiktok (API)](screenshots/api-imports-tiktok.png) — /merchant/manager/imports?marketplace=tiktok-shop; HTTP failures: 409 /api/v1/tiktok/products/products/import-runs
- [api-products (API)](screenshots/api-products.png) — /merchant/manager/products

**Source evidence:**

- [src/features/integration/ShopeeCatalog.jsx](../../src/features/integration/ShopeeCatalog.jsx)
- [src/features/catalog/ProductsPage.jsx](../../src/features/catalog/ProductsPage.jsx)
- [src/services/api/operations.js](../../src/services/api/operations.js)

## 11 Catalog mapping and reconciliation

**Actor:** Tenant Admin and Manager

**Evidence status:** Partial verification

**Function Description:** Products & Channel Mapping compares the internal SKU with its Shopee/TikTok listing and supports mapping correction.

**Function Trigger:** Open Catalog & stock > Products.

### Find and inspect SKUs

- **Button/Navigation:** Search product title or SKU; channel tabs; All Stock Levels; Expand all; Compare
- **Trigger:** Filter the catalog or open a comparison.
- **Function:** Filter the loaded catalog, expand variants and show the existing marketplace associations/prices. The current request loads at most 100 records.

### Link or unlink

- **Button/Navigation:** Link Shopee / Link TikTok; mapping modal; unlink action
- **Trigger:** Select a listing to link, or confirm unlink.
- **Function:** Send the SKU/listing association to BE and reload the catalog. Unlink uses explicit confirmation.

### Reconcile channels

- **Button/Navigation:** Reconciliation Wizard
- **Trigger:** Open the wizard when both connections are available.
- **Function:** Review exact SKU pairs and suggestions; choose/reconcile valid pairs before synchronization. BR-001 additionally requires the same SKU code and stock quantity.

**Business Rules:** BR-001, BR-018, BR-019, BR-025, BR-026

- **BR-001:** Use the same SKU code and stock quantity for the same product on Shopee and TikTok Shop for mapping and inventory synchronization.
- **BR-018:** An internal SKU maps to one SKU per marketplace under BR-001. Unlink or reconcile incorrect mappings before synchronization.
- **BR-019:** Managers may manage internal product details, images, variants, presentation and marketplace URLs within their permissions.
- **BR-025:** Tenant-owned SKUs use a single internal warehouse; external warehouses map to the marketplace connection and are identified where required.
- **BR-026:** Cross-channel synchronization requires BR-001 and consistent internal/marketplace quantities; once active, synchronize every stock change to both marketplaces.

**Observed result and verification limits:** The API catalog and read-only comparison/mapping dialog were captured. TikTok-dependent controls and Reconciliation Wizard are disabled without TikTok. No mapping changed. The wizard can classify an already-linked pair even when seller SKU strings differ, so UI matching alone does not establish BR-001 compliance; stock equality and BE enforcement need a valid two-channel fixture.

**Screenshots:**

- [api-products (API)](screenshots/api-products.png) — /merchant/manager/products
- [api-product-compare (API)](screenshots/api-product-compare.png) — /merchant/manager/products
- [api-map-sku (API)](screenshots/api-map-sku.png) — /merchant/manager/products

**Source evidence:**

- [src/features/catalog/ProductsPage.jsx](../../src/features/catalog/ProductsPage.jsx)
- [src/features/catalog/components/ReconciliationWizardModal.jsx](../../src/features/catalog/components/ReconciliationWizardModal.jsx)

## 12 Inventory adjustment and synchronization

**Actor:** Tenant Admin and Manager

**Evidence status:** BR gap

**Function Description:** The Products page permits inline internal-stock adjustment, while the demo inventory page illustrates stock movements.

**Function Trigger:** Select a stock quantity in Products, or open the separately labeled demo Inventory page.

### Adjust stock

- **Button/Navigation:** Available stock quantity; inline editor; save/cancel icons
- **Trigger:** Open a quantity editor, enter a nonnegative number and save.
- **Function:** The current API UI sends the new total quantity to the adjustment endpoint. It updates its displayed catalog only after success.

### Review movements

- **Button/Navigation:** Stock movement history in demo
- **Trigger:** Open Inventory in the demo workspace.
- **Function:** Show illustrative previous/new quantities and stock movements. This is not evidence of the live ledger.

### Synchronize stock

- **Button/Navigation:** Linked channel state; synchronization feedback
- **Trigger:** A valid stock movement occurs after eligible mappings are activated.
- **Function:** Required behavior is an outbox event and synchronization to both channels, with at most five sequential retries per SKU, excluding quarantine quantities.

**Business Rules:** BR-025, BR-026, BR-027, BR-028, BR-029, BR-038

- **BR-025:** Tenant-owned SKUs use a single internal warehouse; external warehouses map to the marketplace connection and are identified where required.
- **BR-026:** Cross-channel synchronization requires BR-001 and consistent internal/marketplace quantities; once active, synchronize every stock change to both marketplaces.
- **BR-027:** Managers may adjust/restock inventory; record previous and new quantity, reason, actor and timestamp.
- **BR-028:** Valid order stock changes update inventory and create an outbox event. Failed stock deduction cannot be ignored to confirm an order.
- **BR-029:** Retry failed stock synchronization automatically up to five times sequentially per SKU, then mark failed for Manager review; retries cannot duplicate stock movements.
- **BR-038:** Exclude defective/quarantine quantities from sellable stock and marketplace available stock.

**Observed result and verification limits:** The quantity editor was opened without saving. The API UI has no reason field, which leaves BR-027 incomplete at the interface. parseInt accepts fractional input by truncation. The success toast asserts an outbox dispatch after adjustment without separately confirming both marketplace writes; BR-028/029 and cross-channel completion cannot be proven by that toast. No stock was changed.

**Screenshots:**

- [api-products (API)](screenshots/api-products.png) — /merchant/manager/products
- [api-stock-editor (API)](screenshots/api-stock-editor.png) — /merchant/manager/products
- [demo-manager-inventory (DEMO)](screenshots/demo-manager-inventory.png) — /merchant/manager/inventory

**Source evidence:**

- [src/features/catalog/ProductsPage.jsx](../../src/features/catalog/ProductsPage.jsx)
- [src/services/api/operations.js](../../src/services/api/operations.js)

## 13 Marketplace order synchronization and review

**Actor:** Tenant Admin and Manager

**Evidence status:** Partial verification

**Function Description:** Orders & shipping consolidates internal orders and the selected marketplace source.

**Function Trigger:** Open Orders > Orders & shipping and select Shopee or TikTok.

### Read and filter orders

- **Button/Navigation:** Source selector; search; status tabs; order row
- **Trigger:** Select a source or open an order.
- **Function:** Load synchronized orders and show their source-controlled status; quick filters may apply only to the loaded page.

### Synchronize marketplace orders

- **Button/Navigation:** Sync / selected-order synchronization actions
- **Trigger:** Request source-supported synchronization.
- **Function:** Read orders from the marketplace into SmartOmni. Repeated ingestion must retain exactly one business record per external order and connection.

### Apply an allowed order action

- **Button/Navigation:** Cancel order / available cancellation-decision action; Confirm
- **Trigger:** Choose an action exposed for the current marketplace state.
- **Function:** Show confirmation and send the source-specific request; the marketplace remains responsible for final order status. Do not create manual sales orders or manually mark completed/returned.

**Business Rules:** BR-030, BR-031, BR-032, BR-033

- **BR-030:** Orders originate only from Shopee/TikTok via webhooks, TikTok polling or on-demand Shopee synchronization. No manual sales order creation.
- **BR-031:** One business record per external order, tenant and connection; repeated synchronization cannot create duplicates.
- **BR-032:** Marketplace controls order/shipment/completion/return statuses; tenant users cannot manually mark external orders completed or returned.
- **BR-033:** Only marketplace-permitted shipment, cancellation and cancellation-decision actions are available.

**Observed result and verification limits:** Shopee orders failed with connection-needs-attention 409; TikTok endpoints also returned 409 for the missing connection. The demo order screen is illustrative. Live order details, duplicate-event idempotency and permitted state transitions could not be tested without operational connections and orders.

**Screenshots:**

- [api-orders (API)](screenshots/api-orders.png) — /merchant/manager/orders; HTTP failures: 409 /api/v1/marketplace-connections/shopee/orders/page
- [api-orders-tiktok (API)](screenshots/api-orders-tiktok.png) — /merchant/manager/orders?source=tiktok; HTTP failures: 409 /api/v1/tiktok/orders, 409 /api/v1/tiktok/returns, 409 /api/v1/tiktok/cancellations
- [demo-manager-orders (DEMO)](screenshots/demo-manager-orders.png) — /merchant/manager/orders

**Source evidence:**

- [src/features/integration/OrderHubDemo.jsx](../../src/features/integration/OrderHubDemo.jsx)
- [src/features/integration/tiktokOrderHub.js](../../src/features/integration/tiktokOrderHub.js)
- [src/services/api/shopee.js](../../src/services/api/shopee.js)
- [src/services/api/tiktok.js](../../src/services/api/tiktok.js)

## 14 Shipment arrangement tracking and documents

**Actor:** Tenant Admin and Manager

**Evidence status:** Blocked by marketplace connection

**Function Description:** The order workspace exposes shipment arrangement and documents only for supported marketplace orders.

**Function Trigger:** Open a synchronized order and select its shipping/tracking action.

### Arrange shipment

- **Button/Navigation:** Pickup/drop-off options; address; time slot; confirmation
- **Trigger:** Choose source-provided shipping parameters.
- **Function:** Validate the current order capability and submit the corresponding shipment request using the selected source.

### Read tracking

- **Button/Navigation:** Tracking action / tracking timeline
- **Trigger:** Open tracking for the order.
- **Function:** Load tracking linked to the correct order and marketplace connection; show unavailable/error information when missing.

### Download shipping documents

- **Button/Navigation:** AWB / shipping document download
- **Trigger:** Select an available download.
- **Function:** Fetch the document using the authenticated API and download the provided file; never construct a successful label when the marketplace lacks required data.

**Business Rules:** BR-033, BR-034

- **BR-033:** Only marketplace-permitted shipment, cancellation and cancellation-decision actions are available.
- **BR-034:** Shipping documents/tracking belong to the correct order and shop; print/download only when required marketplace information exists.

**Observed result and verification limits:** Only the surrounding workspace/error state could be captured: no live shippable order was available. No shipment was arranged and no AWB was generated. These actions are source-reviewed descriptions, not successful runtime demonstrations.

**Screenshots:**

- [api-orders (API)](screenshots/api-orders.png) — /merchant/manager/orders; HTTP failures: 409 /api/v1/marketplace-connections/shopee/orders/page
- [api-orders-tiktok (API)](screenshots/api-orders-tiktok.png) — /merchant/manager/orders?source=tiktok; HTTP failures: 409 /api/v1/tiktok/orders, 409 /api/v1/tiktok/returns, 409 /api/v1/tiktok/cancellations

**Source evidence:**

- [src/features/integration/OrderHubDemo.jsx](../../src/features/integration/OrderHubDemo.jsx)
- [src/features/integration/tiktokOrderHub.js](../../src/features/integration/tiktokOrderHub.js)
- [src/services/api/shopee.js](../../src/services/api/shopee.js)
- [src/services/api/tiktok.js](../../src/services/api/tiktok.js)

## 15 Returns refunds and disputes

**Actor:** Tenant Admin and Manager

**Evidence status:** Blocked by marketplace connection

**Function Description:** Returns & refunds groups marketplace requests by stage and exposes decisions allowed by their current state.

**Function Trigger:** Open Orders > Returns & refunds and choose a marketplace.

### Review requests

- **Button/Navigation:** Source; stage tabs; search; request details
- **Trigger:** Select a stage or request.
- **Function:** Display marketplace identifiers, state and available request information. Quick search is page-local unless the explicit server lookup action is used.

### Respond to a request

- **Button/Navigation:** Approve/refund; reject; confirm action
- **Trigger:** Select a currently supported response and confirm.
- **Function:** Send only the source-supported action; do not report a final returned/completed state before the marketplace establishes it.

### Propose a solution or dispute

- **Button/Navigation:** Shopee partial-refund/dispute controls; reason; proof images
- **Trigger:** Open an eligible Shopee request and submit a supported proposal/dispute.
- **Function:** Use marketplace reasons and evidence fields. Unsupported TikTok dispute/partial-refund functions must remain unavailable.

**Business Rules:** BR-032, BR-035, BR-039

- **BR-032:** Marketplace controls order/shipment/completion/return statuses; tenant users cannot manually mark external orders completed or returned.
- **BR-035:** Cancellation/return requests use marketplace identifiers and statuses; actions require a permitted current state.
- **BR-039:** Managers may confirm returns, propose solutions or dispute; marketplace determines final outcome for synchronization.

**Observed result and verification limits:** Both sources returned connection-related HTTP 409; no live request detail/decision dialog was available. No refund, dispute, rejection or cancellation was submitted. The demo inspection screen does not establish marketplace acceptance of any after-sales action.

**Screenshots:**

- [api-returns (API)](screenshots/api-returns.png) — /merchant/manager/returns; HTTP failures: 409 /api/v1/marketplace-connections/shopee/returns/enriched
- [api-returns-tiktok (API)](screenshots/api-returns-tiktok.png) — /merchant/manager/returns?source=tiktok; HTTP failures: 409 /api/v1/tiktok/returns
- [demo-manager-returns (DEMO)](screenshots/demo-manager-returns.png) — /merchant/manager/returns

**Source evidence:**

- [src/features/integration/ReturnHubDemo.jsx](../../src/features/integration/ReturnHubDemo.jsx)
- [src/features/integration/TiktokReturns.jsx](../../src/features/integration/TiktokReturns.jsx)

## 16 Returned goods inspection and inventory allocation

**Actor:** Tenant Admin and Manager

**Evidence status:** BR mismatch

**Function Description:** Return inspection records the warehouse condition of returned goods before the supported inventory action.

**Function Trigger:** Open an awaiting-inspection record from Returns & refunds.

### Inspect received goods

- **Button/Navigation:** Inspection result; returned SKU quantities
- **Trigger:** Open an eligible pending inspection and choose a result.
- **Function:** Require an allowed result and validate unambiguous SKU mappings/positive quantities before a Shopee MATCHED restock.

### Provide evidence

- **Button/Navigation:** Video evidence URL (optional) in the API inspection dialog
- **Trigger:** Enter evidence and submit.
- **Function:** Current code accepts an optional HTTPS video URL. BR-036 instead requires uploaded evidence images and recorded receipt.

### Handle stock by condition

- **Button/Navigation:** Confirm and restock / Save inspection
- **Trigger:** Submit the selected condition.
- **Function:** Current code restocks matched Shopee goods; TikTok inspection records the result only and relies on the marketplace refund event for restock. Required behavior allocates resalable versus defective/quarantine quantities and excludes quarantine from available stock.

**Business Rules:** BR-036, BR-037, BR-038

- **BR-036:** Record returned-goods receipt, upload evidence images and assess condition before completing inventory handling.
- **BR-037:** Allocate all received goods by condition: resalable to sellable stock, damaged/unsellable to defective or quarantine stock.
- **BR-038:** Exclude defective/quarantine quantities from sellable stock and marketplace available stock.

**Observed result and verification limits:** There was no live pending return to open. Source inspection reveals a BR-036 evidence mismatch and no complete sellable/quarantine allocation controls for BR-037/038. TikTok marketplace-driven restock requires review against inspection-before-handling. The older demo shows quarantine but does not prove the API implementation meets these rules.

**Screenshots:**

- [api-returns (API)](screenshots/api-returns.png) — /merchant/manager/returns; HTTP failures: 409 /api/v1/marketplace-connections/shopee/returns/enriched
- [api-returns-tiktok (API)](screenshots/api-returns-tiktok.png) — /merchant/manager/returns?source=tiktok; HTTP failures: 409 /api/v1/tiktok/returns
- [demo-manager-returns (DEMO)](screenshots/demo-manager-returns.png) — /merchant/manager/returns

**Source evidence:**

- [src/features/integration/ShopeeWarehouseReturns.jsx](../../src/features/integration/ShopeeWarehouseReturns.jsx)
- [src/features/integration/warehouseReturns.js](../../src/features/integration/warehouseReturns.js)

## 17 Settlements and revenue reconciliation

**Actor:** Tenant Admin

**Evidence status:** Partial verification

**Function Description:** TikTok settlements reviews marketplace statements and their transaction information for the connected shop.

**Function Trigger:** Open Finance > TikTok settlements.

### Review statements

- **Button/Navigation:** Statement date filters; statements list; detail action
- **Trigger:** Load statements and select an available statement.
- **Function:** Read source statement/transaction data; keep fees, adjustments and payouts distinct from gross sales.

### Refresh source data

- **Button/Navigation:** Refresh / source synchronization controls
- **Trigger:** Request an available source refresh.
- **Function:** Reload marketplace financial results without manually changing payout status.

### Interpret profit

- **Button/Navigation:** Revenue and fee breakdown
- **Trigger:** Inspect totals.
- **Function:** Treat marketplace net receipts separately from actual profit, which additionally requires seller costs and explicit missing-cost information.

**Business Rules:** BR-004, BR-040, BR-042

- **BR-004:** Managers join through an email invitation they may accept or decline. Managers have equal operational rights and cannot access Tenant Admin store settings, billing or settlements.
- **BR-040:** Reconcile revenue, fees and payouts by order/channel. Gross revenue is not actual profit.
- **BR-042:** Actual profit uses marketplace revenue, fees and seller costs, and identifies missing costs.

**Observed result and verification limits:** The settlement source returned 409 because TikTok is not connected. Owner-only gating is present in the portal. No payout or reconciled actual profit was verified. Sales analytics is supplementary and does not replace per-order/channel reconciliation.

**Screenshots:**

- [api-settlements (API)](screenshots/api-settlements.png) — /merchant/manager/settlements; HTTP failures: 409 /api/v1/tiktok/finance/settlements
- [api-sales (API)](screenshots/api-sales.png) — /merchant/insights/sales

**Source evidence:**

- [src/features/integration/TiktokSettlements.jsx](../../src/features/integration/TiktokSettlements.jsx)
- [src/features/integration/ApiSalesInsights.jsx](../../src/features/integration/ApiSalesInsights.jsx)

## 18 Sales and shop health analytics

**Actor:** Tenant Admin and Manager

**Evidence status:** Partial verification

**Function Description:** Sales analytics and Shop Health visualize source data with period/channel context and operational metrics.

**Function Trigger:** Open Phân tích > Doanh thu or Sức khỏe Shop.

### Select reporting context

- **Button/Navigation:** Period preset; custom dates; marketplace selector
- **Trigger:** Change reporting period or source.
- **Function:** Reload supported report data and show the period associated with each metric. Shop Health labels source-specific windows and estimates.

### Inspect a metric

- **Button/Navigation:** Metric information hints; charts; breakdowns
- **Trigger:** Open metric context or inspect a breakdown.
- **Function:** Explain formula/source and distinguish estimated TikTok health metrics from official marketplace metrics.

### Refresh analytics

- **Button/Navigation:** Refresh
- **Trigger:** Request current source results.
- **Function:** Read data without changing orders, stock, promotions or prices.

**Business Rules:** BR-040, BR-042, BR-044

- **BR-040:** Reconcile revenue, fees and payouts by order/channel. Gross revenue is not actual profit.
- **BR-042:** Actual profit uses marketplace revenue, fees and seller costs, and identifies missing costs.
- **BR-044:** AI supports human decisions and cannot automatically alter prices, promotions, inventory or order statuses.

**Observed result and verification limits:** Both pages rendered without HTTP failures during this capture. A successful read does not prove complete financial reconciliation or actual profit: seller-provided costs and their coverage must be included under BR-042. No business mutation was performed.

**Screenshots:**

- [api-sales (API)](screenshots/api-sales.png) — /merchant/insights/sales
- [api-health (API)](screenshots/api-health.png) — /merchant/insights/health

**Source evidence:**

- [src/features/integration/ApiSalesInsights.jsx](../../src/features/integration/ApiSalesInsights.jsx)
- [src/features/integration/ApiShopHealth.jsx](../../src/features/integration/ApiShopHealth.jsx)

## 19 Business costs and profit

**Actor:** Tenant Admin and Manager

**Evidence status:** Demo only

**Function Description:** The legacy workspace offers a business-cost ledger and an estimated profit view.

**Function Trigger:** Open Business costs or Profit in the demo business workspace.

### Record a cost

- **Button/Navigation:** Add cost; category; amount; date; save action
- **Trigger:** Open the cost editor and enter a business expense.
- **Function:** Demo ledger validates and saves a local cost record within its fixture tenant and permission model.

### Edit or remove a cost

- **Button/Navigation:** Edit / delete cost; confirmation
- **Trigger:** Select an existing cost.
- **Function:** Apply the local authorized update with confirmation where offered; this is not a live accounting write.

### Read estimated profit

- **Button/Navigation:** Period selector; revenue and cost breakdown
- **Trigger:** Open Profit and choose a date range.
- **Function:** Show an illustrative estimate and limited fixture coverage; never represent it as reconciled actual profit.

**Business Rules:** BR-040, BR-041, BR-042

- **BR-040:** Reconcile revenue, fees and payouts by order/channel. Gross revenue is not actual profit.
- **BR-041:** Tenant Admins and Managers may manage costs and consult tenant AI Advisor. AI requires Pro.
- **BR-042:** Actual profit uses marketplace revenue, fees and seller costs, and identifies missing costs.

**Observed result and verification limits:** These are demo-only pages; API portal has no equivalent live cost-ledger/profit screen. Consequently actual profit under BR-042 is not demonstrated. The screenshot does not establish integration with marketplace fees or durable seller cost records.

**Screenshots:**

- [demo-manager-costs (DEMO)](screenshots/demo-manager-costs.png) — /merchant/manager/costs
- [demo-manager-profit (DEMO)](screenshots/demo-manager-profit.png) — /merchant/manager/profit

**Source evidence:**

- [src/features/portal/FinanceWorkspace.jsx](../../src/features/portal/FinanceWorkspace.jsx)
- [src/features/manager/ManagerBusinessWorkspace.jsx](../../src/features/manager/ManagerBusinessWorkspace.jsx)

## 20 AI forecasts recommendations and advisor

**Actor:** Tenant Admin and Manager under Pro

**Evidence status:** BR mismatch

**Function Description:** The current AI analysis interface generates an advisory snapshot and offers a chat panel for interpreting it.

**Function Trigger:** Open Phân tích > Phân tích AI.

### Generate an analysis

- **Button/Navigation:** Period selector; Tạo phân tích / Tạo phân tích đầu tiên
- **Trigger:** Choose an available period and generate.
- **Function:** Current component derives a snapshot from fixed inventoryExamples and stores it in browser localStorage. It blocks periods longer than its 30-day sample history.

### Inspect a SKU

- **Button/Navigation:** Tìm SKU hoặc tên sản phẩm; Phân tích SKU; Cách tính
- **Trigger:** Find a sample SKU or expand a calculation.
- **Function:** Explain advisory stock coverage/reorder calculations without changing inventory.

### Ask the advisor

- **Button/Navigation:** Chat với AI Advisor; message field; send; conversation history
- **Trigger:** Open chat and submit a question.
- **Function:** Current chat uses local template logic and browser history, explicitly labeled as demo without an LLM. It must not automatically execute business changes.

**Business Rules:** BR-006, BR-008, BR-041, BR-043, BR-044

- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.
- **BR-008:** New tenants start Free: 100 SKUs and one marketplace connection. Pro removes plan-specific limits and enables AI; activation requires confirmed payment. BR-002 still caps one shop per marketplace.
- **BR-041:** Tenant Admins and Managers may manage costs and consult tenant AI Advisor. AI requires Pro.
- **BR-043:** Tenant users may record marketplace campaigns/internal sales events as forecast and AI inputs.
- **BR-044:** AI supports human decisions and cannot automatically alter prices, promotions, inventory or order statuses.

**Observed result and verification limits:** Although the portal badge says API mode, ApiInsights uses fixtures/localStorage and does not call the AI API. This is simulated output, not a live forecast. The local Free Owner can open the page and generate a snapshot, so the current screen does not enforce Pro-only AI in BR-041. No price, stock or order was changed.

**Screenshots:**

- [api-ai (API)](screenshots/api-ai.png) — /merchant/forecasts
- [api-ai-generated (API)](screenshots/api-ai-generated.png) — /merchant/forecasts
- [api-ai-chat (API)](screenshots/api-ai-chat.png) — /merchant/forecasts
- [demo-manager-advisor (DEMO)](screenshots/demo-manager-advisor.png) — /merchant/manager/advisor

**Source evidence:**

- [src/features/integration/ApiInsights.jsx](../../src/features/integration/ApiInsights.jsx)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)

## 21 Sales calendar and internal events

**Actor:** Tenant Admin and Manager

**Evidence status:** Demo data inside API mode

**Function Description:** The sales calendar combines illustrative marketplace dates and locally recorded shop events.

**Function Trigger:** Open Phân tích > Lịch sale & sự kiện.

### Browse the calendar

- **Button/Navigation:** Month navigation; channel filter; event/date cell
- **Trigger:** Change the displayed month or select an event.
- **Function:** Show dates, source and event information; selecting a date may open the event form.

### Record an internal event

- **Button/Navigation:** Add event; name; platform; type; start/end; details
- **Trigger:** Open the editor and save an event.
- **Function:** Current implementation saves events in localStorage for planning. It does not create or edit a marketplace promotion.

### Review participation

- **Button/Navigation:** Participation decision controls
- **Trigger:** Record the local planning decision for an event.
- **Function:** Save an illustrative decision in browser storage; no marketplace campaign enrollment is performed.

**Business Rules:** BR-020, BR-043, BR-044

- **BR-020:** Push internal prices to linked SKUs and edit TikTok SKU prices. Creating or editing marketplace promotions is unsupported.
- **BR-043:** Tenant users may record marketplace campaigns/internal sales events as forecast and AI inputs.
- **BR-044:** AI supports human decisions and cannot automatically alter prices, promotions, inventory or order statuses.

**Observed result and verification limits:** The calendar and unsaved event editor were captured. Marketplace dates are generated in FE, not retrieved as confirmed campaigns. Storage keys are global browser keys rather than tenant-scoped keys, so tenant isolation and using events as actual AI inputs are not established.

**Screenshots:**

- [api-calendar (API)](screenshots/api-calendar.png) — /merchant/insights/sales-calendar
- [api-calendar-event (API)](screenshots/api-calendar-event.png) — /merchant/insights/sales-calendar

**Source evidence:**

- [src/features/integration/ApiSalesCalendar.jsx](../../src/features/integration/ApiSalesCalendar.jsx)

## 22 Storefront browsing and external purchase

**Actor:** Visitor and Customer

**Evidence status:** Partial verification

**Function Description:** Storefront shows the selected store and its published imported catalog; merchandise purchases continue on a marketplace.

**Function Trigger:** Enter a subdomain in the store directory or open a Storefront URL.

### Open a store and product

- **Button/Navigation:** Store subdomain; product card; search/filter controls
- **Trigger:** Open a valid store and choose a published product.
- **Function:** Load the selected tenant identity and available catalog; hidden/unavailable products must not become purchasable.

### Continue to marketplace

- **Button/Navigation:** Marketplace offer; View on marketplace
- **Trigger:** Select a valid linked offer.
- **Function:** Open the associated external marketplace purchase URL. No SmartOmni merchandise cart or checkout is provided.

### Handle unavailable products or links

- **Button/Navigation:** Unavailable state; recovery/back link
- **Trigger:** Open an absent product or an unmapped offer.
- **Function:** Explain availability and keep unsupported purchase actions unavailable; do not invent a product listing or successful purchase.

**Business Rules:** BR-021, BR-022, BR-024

- **BR-021:** Storefront shows marketplace purchase links for valid mappings; purchase completes externally.
- **BR-022:** No merchandise cart, checkout or payment gateway on Storefront.
- **BR-024:** Browsing behavior may support tenant-specific recommendations subject to data protection rules.

**Observed result and verification limits:** The public local-store route loaded successfully but had no products on sale; the authenticated preview also loaded. The live internal catalog contains products, which does not imply they are published. A separate demo product-detail screenshot illustrates layout only. No purchase or behavior-event processing was validated.

**Screenshots:**

- [api-store-directory (API)](screenshots/api-store-directory.png) — /stores
- [api-store-guest (API)](screenshots/api-store-guest.png) — /store/local-store
- [api-store-preview (API)](screenshots/api-store-preview.png) — /store/local-store
- [demo-store (DEMO)](screenshots/demo-store.png) — /store/everyday-studio
- [demo-product-detail (DEMO)](screenshots/demo-product-detail.png) — /store/everyday-studio/products/wireless-mouse
- [demo-flash-sale (DEMO)](screenshots/demo-flash-sale.png) — /store/everyday-studio/flash-sale

**Source evidence:**

- [src/features/storefront/pages/ApiCatalogPage.jsx](../../src/features/storefront/pages/ApiCatalogPage.jsx)
- [src/features/storefront/pages/ApiProductDetailPage.jsx](../../src/features/storefront/pages/ApiProductDetailPage.jsx)
- [src/services/api/storefront.js](../../src/services/api/storefront.js)

## 23 Storefront product assistant

**Actor:** Visitor and Customer

**Evidence status:** Partial verification

**Function Description:** The Storefront assistant guides product discovery using allowed store information.

**Function Trigger:** Select the Storefront assistant link.

### Ask about products

- **Button/Navigation:** Question field; suggested prompts; send action
- **Trigger:** Enter a product, category or budget question.
- **Function:** In demo, use local catalog/policy templates and return relevant product links. A live assistant requires an actual connected service.

### Open a suggested product

- **Button/Navigation:** Product link in the assistant reply
- **Trigger:** Select a suggestion.
- **Function:** Navigate within the same store context to the linked product.

### Protect order information

- **Button/Navigation:** Out-of-scope response; clear chat
- **Trigger:** Ask for order details or clear the conversation.
- **Function:** Required behavior rejects customer-order retrieval/modification. Clearing chat removes the local conversation history.

**Business Rules:** BR-023, BR-024

- **BR-023:** Storefront chatbot may use catalog, inventory, prices, promotions and policies; it must not retrieve or modify customer orders.
- **BR-024:** Browsing behavior may support tenant-specific recommendations subject to data protection rules.

**Observed result and verification limits:** Demo and API-mode assistant routes were captured separately. The demo is template-based, not a live AI model. No customer order was queried; privacy and cross-tenant behavior need service-level testing before BR-023/024 can be confirmed.

**Screenshots:**

- [demo-assistant (DEMO)](screenshots/demo-assistant.png) — /store/everyday-studio/assistant
- [api-assistant (API)](screenshots/api-assistant.png) — /store/local-store/assistant

**Source evidence:**

- [src/features/storefront/pages/ProductAssistant.jsx](../../src/features/storefront/pages/ProductAssistant.jsx)

## 24 Customer membership and order points claim

**Actor:** Customer

**Evidence status:** BR gap

**Function Description:** Membership and Loyalty points allow a Customer to inspect balance and claim points from an eligible marketplace order.

**Function Trigger:** Sign in as Customer, choose the relevant shop and open My membership or Loyalty points.

### Read shop loyalty

- **Button/Navigation:** My membership; Loyalty points; marketplace tabs
- **Trigger:** Open a shop loyalty workspace.
- **Function:** Required behavior scopes balance, tier and history to the selected shop and never transfers points across shops.

### Claim an order

- **Button/Navigation:** Marketplace order number; Marketplace; Claim points
- **Trigger:** Enter a marketplace order number and submit in API mode.
- **Function:** Send only order identity and optional marketplace, not awarded points. BE must validate completed status, 15-day waiting period, minimum 1,000 VND, no approved/completed return and no prior successful claim; award floor(total/1,000).

### Handle ineligible and duplicate claims

- **Button/Navigation:** Claim feedback; Claim history
- **Trigger:** Submit an ineligible/claimed order or open history.
- **Function:** Translate server rejection codes and show only authorized successful claim information. BR-050 does not require matching the original marketplace buyer.

**Business Rules:** BR-045, BR-047, BR-048, BR-049, BR-050, BR-051, BR-052

- **BR-045:** Customer identity is independent of tenants; normalized emails are unique. One account visits multiple Storefronts; claims, points, tiers and vouchers stay isolated per shop.
- **BR-047:** Points and tiers belong only to their earning shop and cannot transfer to other shops.
- **BR-048:** Claim via marketplace order number and selected/detected marketplace; validate tenant, shop, order state and eligibility.
- **BR-049:** Eligible order: marketplace-confirmed completion at least 15 days ago, total at least 1,000 VND, no approved/completed return, and never claimed.
- **BR-050:** One successful claim per order within a tenant. First valid claimant receives points; original-buyer verification is outside scope.
- **BR-051:** Do not disclose order details without a valid claim.
- **BR-052:** Award floor(order total / 1,000 VND) points; never accept the client-supplied awarded amount.

**Observed result and verification limits:** No real Customer credential was available, so screenshots use the existing demo. Its check-eligibility interaction and in-transit rejection were captured; this older flow is not proof of the full BR-049 criteria or server atomicity. API LoyaltyProgress uses one totalPoints value across marketplace tabs, creating a shop-isolation concern under BR-045/047. Claim request code does not send client-awarded points. The legacy demo awards 65 points for a 650,000 VND order (BR-052 requires 650) and checks original-buyer ownership beyond the BR-050 process, so it is not a compliant loyalty reference.

**Screenshots:**

- [demo-customer-membership (DEMO)](screenshots/demo-customer-membership.png) — /customer
- [demo-customer-claim (DEMO)](screenshots/demo-customer-claim.png) — /customer/claim
- [demo-claim-ineligible (DEMO)](screenshots/demo-claim-ineligible.png) — /customer/claim
- [demo-customer-history (DEMO)](screenshots/demo-customer-history.png) — /customer/history

**Source evidence:**

- [src/features/integration/LoyaltyProgress.jsx](../../src/features/integration/LoyaltyProgress.jsx)
- [src/features/integration/ApiCustomerLoyalty.jsx](../../src/features/integration/ApiCustomerLoyalty.jsx)
- [src/services/api/loyalty.js](../../src/services/api/loyalty.js)
- [src/features/customer/CustomerWorkspace.jsx](../../src/features/customer/CustomerWorkspace.jsx)

## 25 Customer voucher request and issued vouchers

**Actor:** Customer

**Evidence status:** BR mismatch

**Function Description:** Loyalty Vouchers lists active rewards and the Customer’s issuance results.

**Function Trigger:** Open Customer > Loyalty vouchers or a reached loyalty milestone.

### Review an available reward

- **Button/Navigation:** Active campaigns; required points; remaining quantity; Request voucher
- **Trigger:** Select an available campaign.
- **Function:** Current legacy API reward page checks sufficient points and quantity and prepares a request idempotency key. Required behavior also verifies the active campaign and correct shop on the server.

### Accept a voucher request

- **Button/Navigation:** Confirm voucher request / Get voucher
- **Trigger:** Confirm the reward request.
- **Function:** Required BR-053 behavior deducts required points when accepted; only the server may establish the resulting balance. Pending creation is not an issued voucher.

### Read or retry issuance

- **Button/Navigation:** My voucher requests; status; refresh; Copy code; retry action
- **Trigger:** Refresh a pending result or inspect an issued code.
- **Function:** Report issued only after marketplace creation confirmation. Reconcile unknown/failed results before retry, preserving deduplication; unsupported capabilities stay unavailable.

**Business Rules:** BR-047, BR-053, BR-055, BR-056, BR-057, BR-058, BR-059, BR-060

- **BR-047:** Points and tiers belong only to their earning shop and cannot transfer to other shops.
- **BR-053:** Accumulated points never expire; spend points on active reward campaigns and deduct required points when the request is accepted.
- **BR-055:** Request vouchers only from active campaigns with sufficient points and remaining vouchers. Tenant Admin may issue to all eligible Customers in a tier.
- **BR-056:** SmartOmni vouchers use Tenant Admin-configured percentage discounts; other attributes follow marketplace conditions.
- **BR-057:** Shopee and TikTok simulator issuance follow consistent SmartOmni rules despite API differences.
- **BR-058:** Issuance succeeds only after creation is confirmed in the correct marketplace shop; issued vouchers appear in Customer Loyalty Vouchers.
- **BR-059:** Reconcile failed/timed-out creation before retry to avoid duplicate marketplace vouchers.
- **BR-060:** Issuance requires marketplace capability and shop permissions. Keep unsupported issuance unavailable; manually entered codes are not successful API creation.

**Observed result and verification limits:** The Customer screenshot is demo only: its legacy Issue tier vouchers page is not the required Customer reward-request journey and must not be used as its acceptance reference. API source explicitly states points are never deducted, and a confirmation says the balance stays the same, which conflicts with BR-053. The milestone retry creates a new idempotency key, so BR-059 requires BE reconciliation evidence before calling that safe. No live voucher was requested or issued. A demo-generated/manual code must not be reported as marketplace API success.

**Screenshots:**

- [demo-customer-vouchers (DEMO)](screenshots/demo-customer-vouchers.png) — /customer/vouchers
- [api-campaign-editor (API)](screenshots/api-campaign-editor.png) — /merchant/vouchers
- [api-voucher-requests (API)](screenshots/api-voucher-requests.png) — /merchant/voucher-results

**Source evidence:**

- [src/features/integration/ApiCustomerLoyalty.jsx](../../src/features/integration/ApiCustomerLoyalty.jsx)
- [src/features/integration/LoyaltyProgress.jsx](../../src/features/integration/LoyaltyProgress.jsx)
- [src/features/integration/LoyaltyResults.jsx](../../src/features/integration/LoyaltyResults.jsx)

## 26 Membership tiers and voucher campaigns

**Actor:** Tenant Admin

**Evidence status:** BR gap

**Function Description:** Voucher campaigns configures per-marketplace tier thresholds and percentage rewards and reviews reward requests.

**Function Trigger:** Open Loyalty > Voucher campaigns or Voucher requests.

### Configure tier milestones

- **Button/Navigation:** Loyalty tiers by marketplace; tier name; required points; discount percentage; save
- **Trigger:** Edit tier definitions for a connected shop.
- **Function:** Validate names and thresholds; TikTok tiers select an ongoing percentage-code batch matching the tier discount. Save through the loyalty API.

### Configure a campaign

- **Button/Navigation:** New campaign; shop; campaign name; Discount (%); Required points; quantity; dates; status; save
- **Trigger:** Open the campaign editor and submit valid details.
- **Function:** Require a name, ordered start/end dates and supported numeric bounds. Current editor offers import/create provisioning modes; capabilities and marketplace confirmation still govern valid issuance.

### Review issuance

- **Button/Navigation:** View voucher requests; TikTok vouchers; Sync vouchers
- **Trigger:** Open request outcomes or refresh marketplace voucher data.
- **Function:** Show pending/issued/failed outcomes separately. A read/sync list is not the same as creating a promotion or issuing new vouchers to an entire tier.

**Business Rules:** BR-004, BR-054, BR-055, BR-056, BR-057, BR-058, BR-059, BR-060

- **BR-004:** Managers join through an email invitation they may accept or decline. Managers have equal operational rights and cannot access Tenant Admin store settings, billing or settlements.
- **BR-054:** Tenant Admin configures tier name, required points and voucher discount percentage per marketplace.
- **BR-055:** Request vouchers only from active campaigns with sufficient points and remaining vouchers. Tenant Admin may issue to all eligible Customers in a tier.
- **BR-056:** SmartOmni vouchers use Tenant Admin-configured percentage discounts; other attributes follow marketplace conditions.
- **BR-057:** Shopee and TikTok simulator issuance follow consistent SmartOmni rules despite API differences.
- **BR-058:** Issuance succeeds only after creation is confirmed in the correct marketplace shop; issued vouchers appear in Customer Loyalty Vouchers.
- **BR-059:** Reconcile failed/timed-out creation before retry to avoid duplicate marketplace vouchers.
- **BR-060:** Issuance requires marketplace capability and shop permissions. Keep unsupported issuance unavailable; manually entered codes are not successful API creation.

**Observed result and verification limits:** Owner campaign/tier reads and an unsaved editor were captured. TikTok voucher read returned 409. Portal filtering does not make the campaign pages Owner-only for all Managers, which needs review under BR-054. The baseline also permits tier-wide Owner issuance, but this capture does not demonstrate that live batch path. No campaign, tier or voucher changed.

**Screenshots:**

- [api-campaigns (API)](screenshots/api-campaigns.png) — /merchant/vouchers
- [api-campaign-editor (API)](screenshots/api-campaign-editor.png) — /merchant/vouchers
- [api-voucher-requests (API)](screenshots/api-voucher-requests.png) — /merchant/voucher-results
- [api-marketplace-vouchers (API)](screenshots/api-marketplace-vouchers.png) — /merchant/manager/tiktok-vouchers; HTTP failures: 409 /api/v1/tiktok/vouchers

**Source evidence:**

- [src/features/integration/LoyaltyTierSetup.jsx](../../src/features/integration/LoyaltyTierSetup.jsx)
- [src/features/integration/ApiMerchantLoyalty.jsx](../../src/features/integration/ApiMerchantLoyalty.jsx)
- [src/features/integration/TiktokVouchers.jsx](../../src/features/integration/TiktokVouchers.jsx)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)

## 27 Super Admin tenant administration

**Actor:** Super Admin

**Evidence status:** Demo only

**Function Description:** The tenant directory allows platform administrators to review and control tenant access without becoming tenant business-data owners.

**Function Trigger:** Sign in as Super Admin and open Tenants.

### Find a tenant

- **Button/Navigation:** Search tenants; Search; page controls; Check status
- **Trigger:** Search the API tenant directory or check an existing tenant.
- **Function:** Read platform tenant metadata and active state; do not treat platform role as tenant-data ownership.

### Lock or unlock

- **Button/Navigation:** Lock tenant; Lock reason; Confirm lock; Unlock tenant; Confirm unlock
- **Trigger:** Select a tenant access action.
- **Function:** API lock requires a nonempty reason and confirmation, then refreshes the list. Unlock uses its own confirmation. Backend must restrict protected access for inactive tenants.

### Inspect legacy plan/audit screens

- **Button/Navigation:** Plans; audit list in demo
- **Trigger:** Open the separate demo administration workspace.
- **Function:** Show illustrative plan definitions and local admin history only; these screens are not present in the current API admin navigation.

**Business Rules:** BR-005, BR-006

- **BR-005:** Super Admin administers the platform and tenants without owning tenant business data.
- **BR-006:** Tenant activity, subscription and plan limits restrict users and functions.

**Observed result and verification limits:** No real Super Admin credential was available. The screenshots are frontend fixtures; no tenant was locked/unlocked or provisioned. Owner API access to /admin/tenants was denied by redirect. Do not infer platform-wide backend authorization from the demo.

**Screenshots:**

- [demo-admin-tenants (DEMO)](screenshots/demo-admin-tenants.png) — /admin/tenants
- [demo-admin-plans (DEMO)](screenshots/demo-admin-plans.png) — /admin/plans
- [demo-admin-audit (DEMO)](screenshots/demo-admin-audit.png) — /admin/audit

**Source evidence:**

- [src/features/integration/ApiTenants.jsx](../../src/features/integration/ApiTenants.jsx)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)

## 28 Functions intentionally outside scope

**Actor:** All roles

**Evidence status:** Scope rule

**Function Description:** The supplied rules exclude support tickets, merchandise checkout, manual sales-order creation and marketplace promotion creation/editing.

**Function Trigger:** Review navigation and supported actions before describing a user journey.

### Keep purchases external

- **Button/Navigation:** Marketplace purchase link
- **Trigger:** A Customer chooses to buy merchandise.
- **Function:** Open the valid marketplace listing; do not add a SmartOmni cart, checkout or merchandise payment.

### Keep source data authoritative

- **Button/Navigation:** Catalog imports; synchronized orders
- **Trigger:** An operator needs products or sales orders.
- **Function:** Import marketplace products and synchronize marketplace orders; do not describe a manual internal product-to-marketplace publishing or manual sales-order creation flow.

### Keep unsupported functions unavailable

- **Button/Navigation:** No support ticket / marketplace promotion editor journey
- **Trigger:** A documentation reader looks for those functions.
- **Function:** Do not present legacy support-ticket or marketplace promotion creation/editing as current SmartOmni scope. Reading a promotion or configuring a SmartOmni loyalty reward is not general marketplace-promotion editing.

**Business Rules:** BR-012, BR-016, BR-020, BR-022, BR-030

- **BR-012:** Support ticket management is outside product scope.
- **BR-016:** Internal products originate from marketplace imports. Creating entirely new internal products and publishing them to a marketplace is unsupported. Stop adding SKUs at the subscription limit.
- **BR-020:** Push internal prices to linked SKUs and edit TikTok SKU prices. Creating or editing marketplace promotions is unsupported.
- **BR-022:** No merchandise cart, checkout or payment gateway on Storefront.
- **BR-030:** Orders originate only from Shopee/TikTok via webhooks, TikTok polling or on-demand Shopee synchronization. No manual sales order creation.

**Observed result and verification limits:** These scope exclusions come directly from the supplied BR baseline. Legacy documentation may still mention them; such mentions do not authorize treating them as supported main flows. Proposed BR-061–073 are excluded from the official references in this report.

**Screenshots:**

- [api-roles (API)](screenshots/api-roles.png) — /auth/register
- [api-products (API)](screenshots/api-products.png) — /merchant/manager/products
- [api-orders (API)](screenshots/api-orders.png) — /merchant/manager/orders; HTTP failures: 409 /api/v1/marketplace-connections/shopee/orders/page
- [api-marketplace-vouchers (API)](screenshots/api-marketplace-vouchers.png) — /merchant/manager/tiktok-vouchers; HTTP failures: 409 /api/v1/tiktok/vouchers
- [api-store-guest (API)](screenshots/api-store-guest.png) — /store/local-store

**Source evidence:**

- [src/app/router/index.jsx](../../src/app/router/index.jsx)
- [src/features/integration/ApiPortal.jsx](../../src/features/integration/ApiPortal.jsx)
