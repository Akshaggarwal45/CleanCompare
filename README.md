# CleanCompare

**Difference-only, source-verified webpage & pricing comparison workspace + Chrome Manifest V3 Side Panel extension.**

- **Live Web App & Extension Download:** https://cleancompare.onrender.com *(Note: Render's free tier may take ~30–50 seconds to wake up on the first request)*

---

## Why CleanCompare?

Comparing SaaS pricing tiers, cloud hosting fees, or apartment leases across multiple open tabs is exhausting. Every page hides real differences behind marketing fluff, inconsistent billing units (`$144/yr` vs `$15/mo`), and buried fine print (SSO paywalls, seat minimums, egress fees, non-refundable deposits).

CleanCompare strips open browser tabs down to clean semantic text and tables, normalizes units side-by-side, **hides identical rows by default**, flags hidden catches, and attaches a **verbatim quote from the original webpage** to every single cell so you can verify every claim in one click.

---

## Key Features

- **Chrome Manifest V3 Side Panel Extension:** Pin 2–4 live browser tabs (`+ Pin Current Tab`) while browsing, then click **Compare in CleanCompare Tab** to hand them off automatically to the comparison workspace.
- **Difference-Only Matrix:** Collapses identical attributes by default so you only read what actually differs (with a one-click toggle to inspect all rows).
- **Apples-to-Apples Unit Normalization:** Aligns annual vs. monthly billing, per-seat costs, storage limits, cancellation windows, and contract lock-ins.
- **Verified Source Quote Drawer:** Click any cell in the matrix to inspect the exact verbatim quote copied from that page—plus a **Locate on Open Tab** action in the extension that scrolls to and highlights the text on the live page.
- **Hidden Catch & Fine-Print Radar:** Surfaces high-risk clauses (auto-renewal windows, enterprise SSO taxes, egress fees, non-refundable add-ons) with quote evidence.
- **Built-in Web Workspace & Presets:** Paste text, fetch public URLs (via SSRF-hardened server extraction), or test immediately with 3 built-in scenarios:
  - *SaaS Pricing & Lock-In* (Linear Plus vs. Notion Business vs. Jira Premium)
  - *Cloud Hosting & Hidden Egress*
  - *Apartment Lease Fine Print*

---

## How Judges Can Test the Extension (2 Minutes)

1. Open **https://cleancompare.onrender.com** *(or use the pre-configured `cleancompare-extension/` folder in this repo if uploaded)*.
2. Click **Download Extension** in the top bar to save `cleancompare-extension.zip`, then unzip it.
3. In Google Chrome (or Edge / Brave / Arc), open `chrome://extensions`, turn **Developer mode** ON (top right), click **Load unpacked**, and select the unzipped `cleancompare-extension` folder.
4. Open 2–4 webpages to compare (e.g., two SaaS pricing pages or cloud plan pages), click the **CleanCompare** toolbar icon to open the Side Panel, and click **+ Pin Current Tab** on each tab.
5. Click **Compare in CleanCompare Tab** — it opens `https://cleancompare.onrender.com` with your pinned tabs pre-loaded and generates the normalized comparison matrix automatically.

> **No tabs handy?** You can also test directly on **https://cleancompare.onrender.com** without installing anything by clicking one of the 3 preset scenarios in the **Workspace** view and clicking **Compare Sources**.

---

## Browser Compatibility

- **Supported:** Chromium desktop browsers supporting Manifest V3 `chrome.sidePanel` (Google Chrome, Microsoft Edge, Brave, Arc).
- **Safari Notice:** Not supported natively in Safari because Safari Web Extensions do not support the `chrome.sidePanel` API or unpacked Chrome folder loading.

---

## Architecture & Privacy

```text
[Open Browser Tabs]
   └─► content.js (extracts tables, JSON-LD, semantic text locally in-browser)
         └─► sidepanel.js (stores 2–4 pinned tabs in chrome.storage.local)
               └─► CleanCompare Web Tab (/api/compare)
                     └─► Express Backend (server.ts) + @google/genai
                           └─► Structured JSON Matrix + Verbatim Quotes
