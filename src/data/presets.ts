import type { PinnedSource } from '../types.ts';

export interface ScenarioPreset {
  id: string;
  name: string;
  subtitle: string;
  sources: PinnedSource[];
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'saas-pm',
    name: 'SaaS Pricing & Lock-In',
    subtitle: 'Linear Plus vs Notion Business vs Jira Premium (25-person team)',
    sources: [
      {
        id: 'linear_plus',
        label: 'Linear — Plus Plan',
        url: 'https://linear.app/pricing',
        domain: 'linear.app',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1840,
        addedAt: '2026-11-28T22:00:00Z',
        structuredData: '{"@type":"Product","name":"Linear Plus","offers":{"price":"14","priceCurrency":"USD"}}',
        content: `[Table 1]
Plan | Price | Billing | Key Limits
Free | $0 | Forever | 250 issues, unlimited members
Basic | $8 per user/month | Billed annually ($10 monthly) | Unlimited issues, 5 teams, 10MB file uploads
Plus | $14 per user/month | Billed annually ($16 monthly) | Unlimited teams, Insights, SLAs, Google/SAML SSO on Enterprise only? Wait: SAML SSO included in Enterprise ($24+), Basic Google Workspace SSO in Plus

Linear Plus Plan Details:
- Pricing: $14 per user per month when billed annually, or $16 per user per month on monthly billing.
- Minimum seats: No minimum seat count. Unused seats can be downgraded on next billing cycle.
- Guest access: External guests are billed as full members unless restricted to read-only viewers.
- Security & SSO: Google Workspace & GitHub OAuth included. SAML 2.0 SSO and SCIM provisioning require Enterprise tier (custom annual contract).
- AI Features: Product Intelligence triage assistant included in Plus with fair-use limits.
- Cancellation: Self-serve cancellation inside Workspace Settings > Billing. No mid-year prorated refunds on annual plans; access continues through end of paid term.
- Data export: Full JSON/CSV export and GraphQL API included on all tiers.`,
      },
      {
        id: 'notion_biz',
        label: 'Notion — Business Plan',
        url: 'https://www.notion.so/pricing',
        domain: 'notion.so',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1920,
        addedAt: '2026-11-28T22:00:00Z',
        structuredData: '{"@type":"Product","name":"Notion Business","offers":{"price":"15","priceCurrency":"USD"}}',
        content: `[Table 1]
Tier | Annual Price | Monthly Price | Guests
Plus | $10 / member / mo | $12 / member / mo | 100 guests
Business | $15 / member / mo | $18 / member / mo | 250 guests
Enterprise | Custom | Custom | Unlimited guests

Notion Business Plan Details:
- Price: $15 per member per month billed annually ($180/year per member), or $18/month billed monthly.
- Notion AI Add-on: Sold separately at +$8 per member per month (annual) or +$10/month (monthly). Not included in base Business price.
- External Guests: Up to 250 free external guest collaborators included.
- SAML SSO: Included directly in Business plan without upgrading to Enterprise. SCIM user provisioning requires Enterprise.
- Page History & Audit: 90-day page history included. Full workspace audit log and HIPAA/compliance controls require Enterprise.
- Billing Trap / Auto-Add: Adding any workspace member mid-cycle automatically triggers a prorated charge for the new seat; auto-renews annually unless canceled 30 days prior on invoiced accounts (self-serve credit card accounts cancel anytime in Settings).
- Data Export: Markdown, CSV, and HTML export available anytime.`,
      },
      {
        id: 'jira_prem',
        label: 'Atlassian Jira — Premium',
        url: 'https://www.atlassian.com/software/jira/pricing',
        domain: 'atlassian.com',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1990,
        addedAt: '2026-11-28T22:00:00Z',
        structuredData: '{"@type":"Product","name":"Jira Premium","offers":{"price":"16","priceCurrency":"USD"}}',
        content: `[Table 1]
Plan | Monthly Rate (11-100 users) | Annual Rate | Storage | SLA
Standard | $8.60 / user / mo | ~$86 / user / yr | 250 GB | None
Premium | $17.00 / user / mo | $160 / user / yr (~$13.33/mo) | Unlimited | 99.9% uptime SLA

Jira Premium Details:
- Pricing: $17.00 per user per month on monthly billing, or $160/user/year ($13.33/mo effective) on annual tiered band for 25 users.
- SSO & Security Catch: SAML SSO, SCIM, and enforced 2FA are NOT included in Jira Premium! They require a separate paid subscription to Atlassian Guard (formerly Atlassian Access) at +$4.50 per user per month.
- AI Features: Atlassian Intelligence included in Premium with daily query caps.
- Storage & Sandbox: Unlimited storage, release sandboxes, and 24/7 support with 1-hour response for critical issues.
- Annual Contract Lock-In: Annual plans require full upfront payment with zero refunds after 30 days. Monthly plans allow seat adjustments on the next bill date.
- Cancellation: Must cancel via Atlassian Billing Admin portal before renewal timestamp; annual subscriptions auto-renew for a full 12 months by default.`,
      },
    ],
  },
  {
    id: 'cloud-hosting',
    name: 'Cloud Hosting & Hidden Egress',
    subtitle: 'Vercel Pro vs Fly.io Launch vs Render Professional',
    sources: [
      {
        id: 'vercel_pro',
        label: 'Vercel — Pro Plan',
        url: 'https://vercel.com/pricing',
        domain: 'vercel.com',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1650,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Vercel Pro Pricing:
- Base Seat Price: $20 per team member per month (every developer who pushes code or accesses preview deploys needs a paid Pro seat).
- Included Credits & Bandwidth: Includes $20 monthly usage credit, 1 TB Fast Data Transfer (bandwidth).
- Overage Fees: Additional Fast Data Transfer billed at $0.15 per GB ($150 per TB). Serverless function duration billed beyond included compute.
- DDoS & Spend Cap: Soft spend notifications available, hard spend management can pause projects when threshold hit.
- SAML SSO: Requires Enterprise plan (custom pricing, minimum annual commitment).
- Free Trial / Cancellation: 14-day free trial automatically converts to paid Pro plan ($20/seat/mo) unless downgraded in Team Settings before day 14.`,
      },
      {
        id: 'fly_launch',
        label: 'Fly.io — Launch Plan',
        url: 'https://fly.io/pricing',
        domain: 'fly.io',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1580,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Fly.io Launch Plan:
- Base Platform Fee: $29/month flat organization fee (no per-developer seat fee for additional team members!).
- Included Compute & Bandwidth: Compute billed separately per VM second (~$1.94/mo for shared-cpu-1x 256MB). Outbound bandwidth: 100 GB/mo free in North America/EU, then $0.02/GB in NA/EU ($0.04/GB Asia-Pacific, $0.12/GB India/South America).
- Support SLA: Email support included in Launch ($29/mo); guaranteed 2-hour response SLA requires Scale plan ($199/mo).
- Security & SSO: Organization RBAC included; SAML SSO requires Scale or Enterprise.
- Billing Catch: Organization fee ($29/mo) is non-refundable even if all VMs are stopped; you must explicitly delete/downgrade the org to stop recurring base charges.`,
      },
      {
        id: 'render_pro',
        label: 'Render — Professional',
        url: 'https://render.com/pricing',
        domain: 'render.com',
        origin: 'preset',
        tableCount: 1,
        byteCount: 1510,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Render Professional Workspace:
- Seat Price: $19 per user per month plus separate compute instance charges (e.g., Standard Web Service $25/mo for 2GB RAM / 1 CPU).
- Bandwidth Included: 500 GB outbound bandwidth included per workspace; overage is $0.10 per GB ($100 per TB).
- Cold Starts & Scaling: Paid web services never spin down (zero cold starts). Autoscaling included on Professional.
- Compliance & SSO: SOC 2 Type II report available; SAML SSO requires Organization plan ($29/user/mo).
- Cancellation: Cancel or scale down services anytime; compute is prorated to the minute, while workspace seat fees are billed monthly in advance with no partial-month refunds.`,
      },
    ],
  },
  {
    id: 'apartment-rentals',
    name: 'Apartment Lease Fine Print',
    subtitle: 'Midtown Loft #4B vs Eastside Studio #2A vs Riverfront 1BR #9C',
    sources: [
      {
        id: 'apt_loft',
        label: 'Midtown Loft #4B',
        url: 'https://listings.example.com/midtown-loft-4b',
        domain: 'listings.example.com',
        origin: 'preset',
        tableCount: 0,
        byteCount: 1420,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Midtown Loft #4B — 740 sq ft 1BR
- Advertised Rent: $2,350/month ("Net effective" with 1 month free on 13-month lease; gross monthly payment due is $2,545/month).
- Upfront Fees: 1-month security deposit ($2,545) + 15% annual broker fee ($4,581 non-refundable due at signing).
- Utilities: Water & trash included; tenant pays electric, gas, and $65/mo mandatory building internet bundle.
- Laundry & Pets: In-unit washer/dryer. Dogs allowed up to 40 lbs with $500 non-refundable pet fee + $75/month pet rent.
- Early Termination: Tenant liable for remaining lease balance OR 2 months penalty ($5,090) + forfeiture of free-month concession ($2,545 clawback).`,
      },
      {
        id: 'apt_studio',
        label: 'Eastside Studio #2A',
        url: 'https://listings.example.com/eastside-studio-2a',
        domain: 'listings.example.com',
        origin: 'preset',
        tableCount: 0,
        byteCount: 1320,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Eastside Studio #2A — 510 sq ft Studio
- Rent: $2,420/month flat on a 12-month lease (no concessions, no renewal spike surprise).
- Broker Fee: No broker fee (direct owner listing). $2,420 refundable security deposit + $50 application fee.
- Utilities: Heat, hot water, and gigabit fiber internet ALL included in rent. Tenant pays electricity only (~$45/mo).
- Laundry & Pets: Shared card-operated laundry in basement ($3.50/load). Cats only; no pet rent, $250 refundable deposit.
- Early Termination: 60 days written notice + 1 month break fee ($2,420) caps total liability.`,
      },
      {
        id: 'apt_river',
        label: 'Riverfront 1BR #9C',
        url: 'https://listings.example.com/riverfront-1br-9c',
        domain: 'listings.example.com',
        origin: 'preset',
        tableCount: 0,
        byteCount: 1380,
        addedAt: '2026-11-28T22:00:00Z',
        content: `Riverfront 1BR #9C — 690 sq ft 1BR
- Rent: $2,600/month on 12-month lease.
- Mandatory Amenity Fee: $125/month mandatory amenity & package locker fee (non-negotiable, billed with rent -> true monthly cost $2,725).
- Broker Fee: No broker fee. Security deposit $1,500 with qualifying credit.
- Utilities: Tenant pays all utilities (water/sewer submetered ~$55/mo + electric ~$95/mo).
- Laundry & Pets: In-unit stacked laundry. Dogs and cats up to 75 lbs allowed; $40/month pet rent, $0 upfront fee.
- Early Termination: Subleasing prohibited; lease break requires 2 months penalty ($5,200) plus 60-day notice.`,
      },
    ],
  },
];
