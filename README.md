# Solar website

Public solar-installation website built with Next.js, including a database-driven multilingual catalog, cart, customer authentication, and administration dashboard.

## Local prerequisites

- Node.js 22.12 or newer (required by the installed Better Auth CLI)
- npm
- Docker Desktop or another Docker Engine with Docker Compose

The Compose file provisions PostgreSQL, Mailpit, and development-only LocalStack S3 object storage. They are not production infrastructure, and Docker does not need to be running for schema generation or static validation.

## Environment configuration

Copy the committed template to an ignored local file:

```powershell
Copy-Item .env.example .env
```

Replace every placeholder in `.env`. Generate a high-entropy Better Auth secret with:

```powershell
npm run auth:secret
```

Copy the generated value into `BETTER_AUTH_SECRET`. The variables are server-only; do not rename them with a `NEXT_PUBLIC_` prefix.

Configuration variables:

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB` | Local container database name |
| `POSTGRES_USER` | Local container database user |
| `POSTGRES_PASSWORD` | Local container database password |
| `POSTGRES_PORT` | Host port bound to PostgreSQL |
| `DATABASE_URL` | PostgreSQL connection string used by the application and Drizzle |
| `PUBLIC_SITE_URL` | Canonical public website origin used by metadata, sitemap, and structured data |
| `BETTER_AUTH_SECRET` | Better Auth signing/encryption secret, at least 32 high-entropy characters |
| `ORDER_CONFIRMATION_SIGNING_KEY` | Separate high-entropy secret used only to sign short-lived public order-confirmation state; do not reuse an authentication or session secret |
| `ORDER_NOTIFICATION_DISPATCH_SECRET` | Separate high-entropy bearer secret, at least 32 bytes, used only by the private order-notification dispatcher |
| `WEB_PUSH_VAPID_SUBJECT` | Optional Web Push contact URI (`mailto:` or HTTPS); configure it with both VAPID keys |
| `WEB_PUSH_VAPID_PUBLIC_KEY` | Optional URL-safe Base64 VAPID public key, exposed only to eligible signed-in clients |
| `WEB_PUSH_VAPID_PRIVATE_KEY` | Optional server-only VAPID private key; never expose it to browser code |
| `WEB_PUSH_DISPATCH_SECRET` | Separate high-entropy bearer secret used only by the private Web Push dispatcher |
| `BETTER_AUTH_URL` | Better Auth origin, such as `http://localhost:3000` locally; it is not used for public SEO URLs |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional comma-separated additional origins for LAN or preview development, such as the exact URL opened on a phone |
| `LOCALSTACK_GATEWAY_PORT` | Loopback-only LocalStack S3 gateway port; defaults to `4566` |
| `LOCALSTACK_BIND_ADDRESS` | LocalStack host bind address; keep `127.0.0.1` by default and use `0.0.0.0` only for trusted LAN testing |
| `CATALOG_STORAGE_BROWSER_ORIGIN` | Exact browser origin added to local object-storage CORS for LAN testing |
| `CATALOG_STORAGE_PUBLIC_BASE_URL` | Public base URL serving immutable `catalog/assets/` objects; local LocalStack uses path-style addressing |
| `CATALOG_STORAGE_S3_ENDPOINT` | Server-only S3-compatible endpoint; local LocalStack or production Hetzner Object Storage |
| `CATALOG_STORAGE_S3_REGION` | S3-compatible region matching the bucket location |
| `CATALOG_STORAGE_S3_BUCKET` | Bucket used only for catalog-managed public assets and private pending uploads |
| `CATALOG_STORAGE_S3_ACCESS_KEY_ID` | LocalStack uses `test`; production uses a server-only least-privilege object-storage access key |
| `CATALOG_STORAGE_S3_SECRET_ACCESS_KEY` | LocalStack uses `test`; production uses a server-only object-storage secret key |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID; enable it together with `GOOGLE_CLIENT_SECRET` |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret; never expose it to browser code |
| `FACEBOOK_CLIENT_ID` | Optional Facebook app ID; enable it together with `FACEBOOK_CLIENT_SECRET` |
| `FACEBOOK_CLIENT_SECRET` | Optional Facebook app secret; never expose it to browser code |
| `MAILPIT_UI_PORT` | Loopback-only host port for the local Mailpit inbox |
| `MAILPIT_SMTP_PORT` | Loopback-only host port for Mailpit SMTP |
| `SMTP_HOST` | SMTP server hostname; use `127.0.0.1` when Next.js runs on the host |
| `SMTP_PORT` | SMTP server port; Mailpit uses `1025` locally |
| `SMTP_SECURE` | Whether SMTP uses implicit TLS; Mailpit uses `false` locally |
| `SMTP_FROM` | Sender name and address used for application transactional emails |
| `SMTP_USERNAME` | Optional SMTP username; production must set it together with `SMTP_PASSWORD` |
| `SMTP_PASSWORD` | Optional SMTP password; production must set it together with `SMTP_USERNAME` |

Keep `.env` out of source control. Production credentials must come from the deployment environment or its secret manager.

## Local PostgreSQL

Start only the development database when it is needed:

```powershell
docker compose up -d database
```

Check its status:

```powershell
docker compose ps
```

Stop the container while preserving the named volume:

```powershell
docker compose down
```

The following command deletes local PostgreSQL data, Mailpit's stored emails, and LocalStack objects. Use it only when a deliberate reset is required:

```powershell
docker compose down --volumes
```

## Local object storage

Running the full local stack starts the LocalStack S3 emulator alongside PostgreSQL and Mailpit:

```powershell
docker compose up -d
docker compose ps
docker compose logs object-storage
```

The LocalStack READY hook creates the `solar-catalog` bucket and applies the reviewed public-read, CORS, and lifecycle configuration idempotently. A successful startup log includes `LocalStack catalog bucket 'solar-catalog' is ready.` The S3 gateway is available at `http://127.0.0.1:4566`; this S3-only archive has no local management console, and the catalog dashboard remains the media-management interface.

For testing from a phone on the same LAN, loopback addresses are not usable: on the phone, `127.0.0.1` means the phone itself. Set `LOCALSTACK_BIND_ADDRESS=0.0.0.0`, replace `127.0.0.1` with the development computer's LAN IP in `CATALOG_STORAGE_PUBLIC_BASE_URL` and `CATALOG_STORAGE_S3_ENDPOINT`, and set `CATALOG_STORAGE_BROWSER_ORIGIN` to the exact browser origin, for example `http://192.168.1.123:3000`. Recreate the object-storage service after changing these values so the port binding and CORS policy are applied. Keep this LAN exposure limited to a trusted private network and return `LOCALSTACK_BIND_ADDRESS` to `127.0.0.1` afterward.

Check the emulator health from PowerShell with:

```powershell
Invoke-RestMethod http://127.0.0.1:4566/_localstack/health
```

The local bucket keeps `catalog/pending/*` private and exposes only `catalog/assets/*` for anonymous download. Direct browser POST uploads are allowed from both local Next.js origins. A lifecycle rule expires pending objects after two days and never applies to final assets. To reapply the local bucket baseline after changing bootstrap assets, recreate the emulator:

```powershell
docker compose up -d --force-recreate object-storage
```

`docker compose down` preserves the PostgreSQL, Mailpit, and LocalStack volumes. Do not reset PostgreSQL or LocalStack independently: catalog rows can then point to missing local objects, or objects can be left unreferenced. Use the full `down --volumes` reset above when a clean local catalog is required.

Local development uses LocalStack's conventional `test`/`test` signing credentials. They are emulator values, not secrets or a substitute for production access control. Production must use restricted Hetzner Object Storage credentials through the same S3-compatible adapter and immutable provider/key model.

The pinned `s3-community-archive` image is frozen and receives no security updates. It is intentionally bound to loopback for local development only and must not be exposed publicly, used in production, or treated as proof of exact Hetzner behavior. Moving to another S3-compatible development or production service changes configuration, not stored provider/key data or catalog code.

## Drizzle schema and migrations

Apply all committed migrations after PostgreSQL is healthy:

```powershell
npm run db:migrate
```

The schema is split by ownership:

- `db/schema/auth.ts` contains the Better Auth identity, session, account, verification, and Admin plugin fields.
- `db/schema/catalog-*.ts` separates category, specification, product, and media tables from their relations.
- `db/schema/profiles.ts` contains application-owned profile data separately from authentication records.
- `db/schema/order-*.ts` contains persistent order revisions, item snapshots, adjustments, lifecycle state, and audit history.
- `db/schema/index.ts` exposes the complete Drizzle schema.

After an intentional schema change, generate and review a new migration:

```powershell
npm run db:generate
```

Do not use `drizzle-kit push` for shared environments. Commit reviewed SQL migrations and apply them with `npm run db:migrate` as a separate deployment step.

When changing Better Auth options or plugins, regenerate its expected Drizzle schema first:

```powershell
npm run auth:generate
```

Compare the generated file with `db/schema/auth.ts`, organize verified changes into the modular schema, remove the temporary file, and then run:

```powershell
npm run auth:check
npm run db:generate
```

## Roles and first owner account

The authorization model has three roles:

- `customer` is the default public account and has no administration access.
- `administrator` can access the permitted dashboard tools and manage customer accounts, without owner-only administrator management.
- `admin` is the single owner account and is the only role that can create or manage administrators.

Public email/password and social registration always create `customer` accounts. Browser-controlled payloads cannot select `administrator` or `admin`. The generic Better Auth Admin endpoints remain owner-only because their operation permissions are not target-aware; future administrator workflows must use the centralized application authorization helpers.

Management endpoints cannot target the owner account or create/assign the `admin` role. Normal owner self-service actions, including logout and ordinary session management, remain available. Management flows also cannot set passwords directly; future user management must use password-reset delivery.

The database permits at most one `admin`. Before applying the role migration, create a verified backup and confirm that no more than one owner account exists. Existing `customer` and `admin` records remain valid and require no backfill.

Rolling this migration back requires first reclassifying every `administrator` as an allowed legacy role, then dropping `user_single_admin_idx` and restoring the previous two-role check. Do not silently demote accounts as part of an automated rollback.

After migrations have been applied, provision the first owner account through Better Auth's CLI only when no `admin` already exists:

```powershell
npm run auth:provision-admin -- --email admin@example.com --name "Administrator" --role admin
```

Use the real owner email and name at invocation time. Deliberately omit `--password`: the CLI will prompt without placing the password in source code, `.env`, or shell history. The CLI marks the email as verified by default and warns before creating an owner when users already exist. Do not bypass that warning with `--force` or `--yes` during normal provisioning, and do not rerun the command when an owner already exists.

## Customer authentication status

Localized customer routes are available for sign-up, sign-in, forgot-password, reset-password, and email-verification states. They use the existing Better Auth API at `/api/auth/*`; there are no parallel credential endpoints.

Password accounts must verify their email address before a new sign-in. Registration does not create a session and moves to a neutral check-email state with a resend action. Password recovery also uses a neutral response so the interface does not disclose whether an account exists. Verification and password-reset links expire after one hour, and a successful password reset revokes the user's existing sessions.

Email delivery failures are intentionally hidden from account-dependent browser responses and recorded only as a sanitized `email_delivery_failed` operational event. Registration may therefore succeed even when the first delivery attempt fails; the user can resend without deleting or recreating the account.

Existing unverified development accounts remain unverified. Their next password sign-in is blocked and offers a resend action. Existing sessions created before verification enforcement remain valid until expiry or explicit revocation.

When both Google OAuth variables are configured, the same localized sign-in and registration pages offer Google sign-in through the existing Better Auth handler. Better Auth's secure implicit-linking defaults remain in place: Google is not a trusted provider, and a matching Google email links only when both the Google claim and the existing local password account are verified. A matching unverified local account is not linked and receives no session; Google never marks that account verified. New Google accounts use the existing default `customer` role, and no role is taken from browser input or the Google profile.

When both Facebook OAuth variables are configured, the same localized pages also offer Facebook sign-in through the existing Better Auth handler. Facebook email addresses are treated as unverified: a new Facebook user must complete the existing email-verification flow before receiving a session. Facebook is not a trusted provider, so it cannot implicitly link to an existing account with a matching email address. Existing users must continue with email and password, using password recovery if needed; retrying Facebook cannot link the accounts. New Facebook users receive the existing `customer` role; existing users retain their stored roles.

Better Auth's installed version enables its built-in limiter by default in production, including stricter limits for sign-in and sign-up routes. A later milestone must still review and configure persistent rate limiting suitable for the final self-hosted or multi-instance deployment.

The customer profile menu and logout experience are available. The administration dashboard includes user and database-driven catalog management for authorized roles.

## Database-driven catalog

The public shop, product routes, category routes, and cart read from the PostgreSQL catalog. Catalog categories have Bulgarian and English route slugs; Turkish and Ukrainian use the project's established locale fallback rules. Product slugs are unique within the locale-aware routing model. A slug may change only before the record's first publication; `published_at` records that first publication permanently and is retained when an item is unpublished, archived, or restored.

Products receive an immutable, database-generated SKU such as `PRD-000001`. Optional brand, GTIN/EAN, and MPN values are stored directly on the product. Brand is non-localized, GTIN/EAN is checksum-validated by the server domain, and MPN is not globally unique.

Prices are stored as EUR integer minor units. Administrator input may be VAT-inclusive or VAT-exclusive, but the fixed catalog VAT rate is 20 percent and the public VAT-inclusive amount is calculated with integer half-up rounding. Direct-purchase products require an exact price and manual `in_stock` or `out_of_stock` availability. Enquiry products have no availability value and may use exact, from, or price-on-request presentation.

Normal catalog management uses draft, published, and archived lifecycle states and exposes no hard-delete command. Foreign keys protect referenced data, while reviewed migrations and deliberate maintenance may delete records in dependency-safe order. Category cycles beyond direct self-parenting are prevented by the transactional catalog management service rather than database triggers.

Both `administrator` and `admin` roles have `catalog:view` and `catalog:manage`; customers have neither. There is no separate publishing role in this milestone.

## Maintenance service administration

Maintenance administration uses exactly three fixed service codes: `panel-cleaning`, `grounds-care`, and `technical-maintenance`. Their public names and explanatory copy remain in the localization resources; administrators can change only visibility, one-time and periodic availability, and the one-time and periodic EUR amounts for panel cleaning and grounds care. Amounts are stored as positive integer euro cents. Technical maintenance never stores an amount; its future public price-after-inspection wording remains application-owned localized copy.

Both `administrator` and `admin` roles have `maintenance:view` and `maintenance:manage`; customers have neither. The dashboard route is `/dashboard/services/maintenance`. Public maintenance components must use the typed read boundary in `lib/maintenance/public.ts` rather than querying Drizzle directly. That read returns only active services in canonical order and exposes each frequency as `available` plus an exact decimal-string `amountCents`. It does not format prices, return translated price text, or choose public units.

The fixed records are not created by ordinary reads or dashboard mutations. After the maintenance schema migration has been reviewed and applied, initialize missing records with:

```powershell
npm run maintenance:bootstrap
```

The command requires `DATABASE_URL` and is idempotent. It creates only missing fixed records as inactive services with both frequencies disabled and both price amounts null. It does not overwrite existing administration or seed example prices.

## Persistent order domain

Orders use an internal UUID and a separate generated customer-facing order number. Checkout submissions are stored as immutable revision 1 snapshots containing customer and delivery data, payment method, localized product identity, catalog and promotion pricing, VAT, quantities, and totals. Administrator content changes append complete revisions; they do not rewrite the original submission or earlier history.

The stable order record may reference the Better Auth user that submitted checkout. This relationship is nullable for guest orders, is derived only from the trusted server session, and is never inferred from the checkout email address. Deleting an account clears the relationship without deleting the order or its immutable customer snapshots. Submission audit events record `guest` for unauthenticated checkout and `customer` with a trusted actor snapshot for authenticated checkout; later administrative mutations continue to record `administrator` actors.

Order lifecycle status and payment status are independent. Rejected, cancelled, and completed orders cannot have their contents or lifecycle status changed, but authorized payment transitions remain possible and are recorded separately. Every administrator mutation uses optimistic concurrency and appends an audit event with the actor snapshot and meaningful before/after data. Orders are not deleted as a consequence of rejection, cancellation, or completion.

All order money is stored as EUR integer minor units and calculated on the server with integer VAT rounding. Public cart prices are advisory: order creation reloads eligible catalog products and active promotions transactionally before persisting snapshots. Both `administrator` and `admin` roles have `order:view` and `order:manage`; customers have neither.

## Checkout and customer policies

The localized checkout sends only customer-entered details, product IDs and quantities, payment method, locale, and an idempotency key to the server-owned order service. When a valid account session exists, the server associates the new order with that stable user ID; browser input cannot provide ownership, and matching account and checkout email addresses never claim an order. A successful submission clears only the submitted cart items and uses a short-lived, purpose-signed confirmation cookie containing the order number and expiry; there is no public order lookup.

Verified operator, privacy, processor, retention, delivery, cancellation, return, complaint, and contract facts belong in `lib/legal/policy-facts.ts`. Official Bulgarian and EU materials are structural references, not publishable policy copy. Development routes display explicit incomplete markers, while production rendering fails until every required fact is non-empty. Configure `ORDER_CONFIRMATION_SIGNING_KEY` independently from authentication secrets before using checkout.

## Catalog object storage

Managed product images, product PDF documents, and category covers use an application-owned storage boundary backed initially by Hetzner's S3-compatible API. The database stores the logical provider ID and immutable object key, never a Hetzner URL. Browser uploads go directly to the bucket through short-lived signed POST policies; the Next.js server authorizes and verifies uploads but does not proxy file bodies.

Use a dedicated bucket. `catalog/pending/*` must remain private. Anonymous reads may be granted only to `catalog/assets/*`; anonymous list, write, and delete access must remain denied. The application credential needs only the object actions required to create signed uploads, inspect temporary objects, copy them to final keys, and delete owned objects: `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, and the equivalent metadata/head access for the two prefixes. Bucket-policy and credential administration should use a separate infrastructure identity.

The bucket CORS policy must name the exact local and production administration origins. Do not use `*` in production. An AWS CLI-compatible example is:

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": ["http://localhost:3000", "https://www.example.com"],
      "AllowedMethods": ["POST"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3600
    }
  ]
}
```

Apply and verify it with a separately configured infrastructure profile, replacing the endpoint, bucket, and file paths:

```powershell
aws s3api put-bucket-cors --endpoint-url https://fsn1.your-objectstorage.com --bucket your-catalog-bucket --cors-configuration file://catalog-cors.json
aws s3api get-bucket-cors --endpoint-url https://fsn1.your-objectstorage.com --bucket your-catalog-bucket
```

Abandoned temporary uploads require this storage-level lifecycle safety net. The prefix filter is deliberate and must never be broadened to `catalog/` or `catalog/assets/`:

```json
{
  "Rules": [
    {
      "ID": "expire-catalog-pending-after-two-days",
      "Status": "Enabled",
      "Filter": { "Prefix": "catalog/pending/" },
      "Expiration": { "Days": 2 }
    }
  ]
}
```

Apply and read back the lifecycle configuration:

```powershell
aws s3api put-bucket-lifecycle-configuration --endpoint-url https://fsn1.your-objectstorage.com --bucket your-catalog-bucket --lifecycle-configuration file://catalog-lifecycle.json
aws s3api get-bucket-lifecycle-configuration --endpoint-url https://fsn1.your-objectstorage.com --bucket your-catalog-bucket
```

Verify separately that a test object under `catalog/pending/` expires and that objects under `catalog/assets/` do not match the rule. Application cleanup removes expired upload records and retries deletion tombstones during later media operations; the lifecycle rule guarantees storage cleanup even when no later request occurs.

For local development, use a dedicated non-production S3-compatible bucket or a loopback S3-compatible service and set all six catalog-storage variables. HTTP is accepted only for loopback endpoints outside production. Production endpoints and public bases must use HTTPS. PDF objects are stored with `application/pdf` and attachment disposition; add `X-Content-Type-Options: nosniff` at the CDN or reverse-proxy layer if the direct object service cannot emit it.

Migration order is: review and apply the committed database migration, configure bucket read policy/CORS/lifecycle, deploy server-only credentials, and then deploy the application. Never commit credentials. For a future S3-compatible provider, copy `catalog/assets/*` with identical keys and change the endpoint, region, bucket, public base, and credentials. Pending uploads should be allowed to expire before cutover. A non-S3 provider requires a new adapter behind the same narrow boundary; catalog schema, editor, and public presentation remain unchanged.

### Private project photos

Projects reuse the configured S3 bucket and server credentials. Extend the application credential with `s3:GetObject`, `s3:PutObject`, and `s3:DeleteObject` on `projects/private/*`, and retain those actions on `catalog/pending/*` for upload and copy. Object HEAD uses `s3:GetObject`. Keep the anonymous read policy scoped to `catalog/assets/*`. Both `catalog/pending/projects/*` and `projects/private/*` must deny anonymous reads, and the application credential needs neither bucket listing nor policy administration. Browser CORS still needs only the configured admin origins for signed POSTs.

The browser receives a signed POST for one temporary key, valid for up to 10 minutes. An upload reservation expires after 24 hours. Successful finalization attempts to delete the temporary object immediately. Later project media actions clean a limited batch of expired reservations and retry failed deletions of private originals and thumbnails. Keep the existing two-day bucket lifecycle on `catalog/pending/` as the fallback for temporary objects, including interrupted requests and replays of a still-valid POST. The lifecycle prefix excludes `projects/private/`. If a final copy succeeded before a failed database write, its private objects are removed by application cleanup when the reservation expires. Include `projects/private/*` in backups or storage cutovers alongside the catalog assets.

The editor loads a stored WebP thumbnail from the same-origin `/api/dashboard/projects/<projectId>/photos/<photoId>` route. Each request requires a valid session, the current `projects:view` permission, and a ready photo attached to that project. The route serves the thumbnail with `Cache-Control: private, no-store`. The original and thumbnail stay private at every project status, and 4A exposes no public photo route.

### Private inquiry attachments and intake

Inquiry files reuse the S3 bucket and application credential. Grant `s3:GetObject`, `s3:PutObject`, and `s3:DeleteObject` for `catalog/pending/inquiries/*` and `inquiries/private/*`. Keep anonymous reads scoped to `catalog/assets/*` and the existing two-day lifecycle scoped to `catalog/pending/*`. Back up `inquiries/private/*` with the database. The admin download route streams the committed object with `Cache-Control: private, no-store` after checking the current session, permission, and attachment ownership.

The public Contact page calls the server-only 5A intake through guarded JSON routes. It keeps one random `submissionKey` per attempt, even without files. Repeating a reservation with the same key and ordered descriptors renews the signed POSTs for up to 10 minutes within the 24-hour reservation. The browser uploads only the outstanding files and keeps the successful ones. Changing the list after reservation or receiving a definitive expiry creates a new key and requires re-uploading the current list. An uncertain submission is retried first with the original key, fields and ordered attachment IDs, and a fresh Turnstile token. A confirmed duplicate returns the original inquiry ID, including after its files leave the pending prefix.

### Public Contact configuration

Administrators manage public contact details in the dashboard. The contact blocks are independent of whether the form accepts submissions and of the internal inquiry email recipients.

For submissions, configure a managed Turnstile widget for the deployment hostname and set `CONTACT_TURNSTILE_SITE_KEY`, `CONTACT_TURNSTILE_SECRET_KEY`, and a separate high-entropy `CONTACT_RATE_LIMIT_SECRET` of at least 32 bytes. `PUBLIC_SITE_URL` is the default accepted origin. Add exact preview or development origins to `CONTACT_ALLOWED_ORIGINS` and authorize their hostnames in the widget. With a Content Security Policy, allow `challenges.cloudflare.com` in `script-src` and `frame-src`. The Turnstile secret, rate-limit key, signed upload fields and inquiry details stay out of request logs.

Vercel uses `x-vercel-forwarded-for` for the rate-limit address. In self-hosted production, configure `CONTACT_CLIENT_IP_HEADER` and allow only the trusted reverse proxy to reach Next.js. The proxy must overwrite this header with the client address. Loopback development can run without a proxy. Allow the exact Contact origin to perform signed browser `POST` requests in the S3 bucket CORS policy. Both object prefixes stay private.

Set `CONTACT_FORM_ENABLED=true` only after applying the limiter migration, configuring the inquiry dispatcher, and verifying in the target runtime that the packaged PDF child process is killed at the deadline even during page parsing. The protected dispatcher also removes expired limit counters while contact submissions are enabled.

## Database backup expectation

The named Docker volume provides persistence, not a backup. Create and verify a backup before destructive resets, PostgreSQL upgrades, or risky migrations. The following PowerShell commands create a custom-format backup without exposing the password on the command line:

```powershell
docker compose exec database sh -c 'pg_dump --format=custom --file=/tmp/solar.dump --username="$POSTGRES_USER" "$POSTGRES_DB"'
$databaseContainer = docker compose ps -q database
docker cp "${databaseContainer}:/tmp/solar.dump" .\solar.dump
```

To restore into an empty target database:

```powershell
$databaseContainer = docker compose ps -q database
docker cp .\solar.dump "${databaseContainer}:/tmp/solar.dump"
docker compose exec database sh -c 'pg_restore --exit-on-error --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" /tmp/solar.dump'
```

Store backups outside the Docker volume and test restoration periodically. A production deployment needs automated, encrypted, off-server backups with a defined retention policy.

## Local email with Mailpit

Mailpit captures development email in a persistent named volume. Start only the local mail service when it is needed:

```powershell
docker compose up -d mailpit
```

Open the loopback-only inbox at `http://localhost:8025`. The local SMTP server listens on `127.0.0.1:1025` and does not require a username or password.

When Next.js runs directly on the host, keep `SMTP_HOST=127.0.0.1`. If the application is later placed in the same Compose network, use `SMTP_HOST=mailpit` instead. None of the mail variables should use the `NEXT_PUBLIC_` prefix.

Mailpit is a development capture service, not a production delivery provider. Production still requires a selected SMTP account, a verified sender domain, delivery monitoring, and both SMTP credentials when the provider requires authentication.

## Order notification dispatcher

Order emails use a PostgreSQL transactional outbox. Creating or changing an order stores notification intents in the same database transaction; SMTP delivery happens only after commit and never changes the order result. Delivery is at-least-once: a process failure after SMTP acceptance but before the `sent` update may produce a duplicate message.

Configure `ORDER_NOTIFICATION_DISPATCH_SECRET` independently from authentication and confirmation secrets. A production scheduler must call the private endpoint once per minute over HTTPS:

```sh
curl --fail --silent --show-error --request POST \
  --header "Authorization: Bearer $ORDER_NOTIFICATION_DISPATCH_SECRET" \
  "https://your-production-origin.example/api/internal/order-notifications/dispatch"
```

The endpoint returns `204` after a safely handled batch, including when there is no work, `401` for invalid credentials, and a bodyless `500` for a batch-level infrastructure failure. Cron monitoring should alert on non-2xx responses. Keep the secret in the scheduler's secret store rather than the crontab command itself.

`after()` may accelerate delivery after an order mutation, but the one-minute scheduler is the recovery mechanism and source of operational reliability. Self-hosted Next.js processes must use graceful shutdown so in-flight requests receive time to finish; draining does not replace the scheduler or the outbox lease recovery.

## Inquiry notification and cleanup dispatcher

Configure `INQUIRY_NOTIFICATION_RECIPIENT_1` and `INQUIRY_NOTIFICATION_RECIPIENT_2` with two distinct addresses for operators with panel access. The dispatcher uses the existing SMTP and `PUBLIC_SITE_URL` configuration. When recipient configuration is missing or invalid, notification jobs stay pending. SMTP delivery is at-least-once because a process may stop after SMTP acceptance and before recording delivery. Each successfully recorded inquiry creates one job per recipient slot.

Set a separate high-entropy `INQUIRY_DISPATCH_SECRET` of at least 32 bytes. Configure the production scheduler to call this endpoint once per minute over HTTPS to process due mail and expired upload reservations:

```sh
curl --fail --silent --show-error --request POST \
  --header "Authorization: Bearer $INQUIRY_DISPATCH_SECRET" \
  "https://your-production-origin.example/api/internal/inquiries/dispatch"
```

Monitor non-2xx responses and the `inquiry_notification_recipients_unconfigured`, `inquiry_notification_failed`, and `inquiry_upload_cleanup_retry` log events. Expired reservations stay eligible for cleanup until object deletion succeeds.

## Browser push dispatcher

Browser push is an optional delivery channel for durable in-app notifications. It requires HTTPS outside local development, the `web-push` package, a VAPID key pair, and all four `WEB_PUSH_*` variables above. Generate and store the key pair in the deployment secret manager; rotating it expires existing browser subscriptions and users must explicitly enable them again. Treat subscription endpoints and keys as server-only credentials: restrict database access, encrypt production database storage and backups, and never include them in logs or client responses.

After installing `web-push`, generate the VAPID pair outside source control with `npx web-push generate-vapid-keys`. Copy the public and private values directly into the deployment secret manager and do not commit the command output.

A production scheduler must call the private endpoint once per minute over HTTPS:

```sh
curl --fail --silent --show-error --request POST \
  --header "Authorization: Bearer $WEB_PUSH_DISPATCH_SECRET" \
  "https://your-production-origin.example/api/internal/push-notifications/dispatch"
```

Hetzner cron or systemd timers, Vercel-compatible external schedulers, and other platforms can use the same endpoint. Permit outbound HTTPS to browser push services, including `*.push.apple.com` when applicable. Monitor non-2xx responses, use graceful shutdown, and keep the dispatcher secret separate from email and authentication secrets.

## Google OAuth configuration

To enable Google sign-in, set both server-only `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. In Google Auth Platform, complete the Branding details, set the Audience to External, and add intended External test users while the app remains unpublished. Under Data Access, use only the default `openid`, `email`, and `profile` scopes. Register the production authorized domain before adding its redirect URI. Configure these external URLs:

- Local authorized origin: `http://localhost:3000`
- Local redirect URI: `http://localhost:3000/api/auth/callback/google`
- Production authorized origin: the exact HTTPS value of `BETTER_AUTH_URL`
- Production redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google`

Redirect URIs must match exactly. Never expose the client secret to browser code. See [Google OAuth setup](https://developers.google.com/identity/protocols/oauth2/web-server) for the provider configuration flow.

## Facebook Login configuration

To enable Facebook sign-in, set both server-only `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET`. In the Meta Developer dashboard:

- Create a Consumer app and add the Facebook Login product.
- Keep the app in Development mode while testing; add each intended developer, administrator, or tester before they try the flow. Switch to Live mode only when the public configuration is complete.
- Request only Facebook Login's default `public_profile` and `email` permissions. A person may still decline email sharing or Facebook may not return an address; sign-in then cannot create or access an account.
- Add the production host to App Domains and configure the Facebook Login **Valid OAuth Redirect URIs** exactly as follows:
  - Local: `http://localhost:3000/api/auth/callback/facebook`
  - Production: `<BETTER_AUTH_URL>/api/auth/callback/facebook`
- Before going live, provide the required public, HTTPS privacy-policy URL and a user-data deletion instruction or callback URL. Ensure their wording accurately describes the data actually processed; this repository does not provide legal wording or a data-deletion feature.

The Facebook App ID and App Secret map to `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET` respectively. Redirect URIs must match exactly, and the app secret must remain server-only. See [Better Auth's Facebook provider documentation](https://better-auth.com/docs/1.6/authentication/facebook) and Meta's [privacy-policy requirements](https://developers.meta.com/vr/policy/privacy-policy/) before publishing the app.

## Available validation commands

These commands perform static checks and do not start the application:

```powershell
npm run auth:check
npm run typecheck
npm run lint
```
