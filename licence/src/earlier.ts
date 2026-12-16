// The website's earlier legal pages, word for word as they were served, each with when it was in
// force. Made from the git history: each body is what site.ts at that commit rendered, with the
// seller's name as @@NAME@@ and its "email us at ..." as @@WRITE@@, filled in again when shown (the
// same company and the same address). The times are the deploys' (Licence runs 43836707581,
// 43873921333, 46042026159, 49391485040, 49398500190), in IST. The last of each ran until its
// page's current version, dated in site.ts. A page's "Earlier versions" lead here.

/** One earlier version of a page. */
export interface Earlier {
  /** Its number: /terms/v1 is the first. */
  v: number;
  /** In the current page's list. */
  label: string;
  from: string;
  /** Null for the last: until the current version. */
  until: string | null;
  /** The date it showed. */
  said: string;
  /** Its text, after the title and date. */
  html: string;
}

export type LegalPath = '/terms' | '/privacy' | '/refunds' | '/delivery';

/** Each policy page's earlier versions, oldest first. */
export const EARLIER: Record<LegalPath, Earlier[]> = {
  '/terms': [
    {
      v: 1,
      label: "16 November 2026, 2:36 pm",
      from: "16 November 2026, 2:36 pm IST, when Clokrix Pro went on sale",
      until: "16 November 2026, 6:45 pm IST",
      said: "It said “Last updated 16 November 2026”.",
      // From e3e694a.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>What you buy</h2>
<p>A Clokrix Pro key. It turns on every part of Clokrix on one Windows PC at a time, for life, with every update.
You can move it to another PC once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<h2>Price and payment</h2>
<p>Clokrix Pro costs $100 (US dollars), paid once. There is no subscription and nothing renews. Razorpay takes
the payment and emails you a receipt. The price is shown before you pay.</p>
<h2>Trying it first</h2>
<p>Every PC gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that Clokrix
works on your PC before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one PC at a time. Please do not share, publish or resell it. A key that is refunded,
charged back, or shared is turned off, and the PC it is on goes back to Clokrix Free.</p>
<h2>The software</h2>
<p>Clokrix reads your PC's sensors and, if you ask it to, changes fan speeds and GPU settings. It is provided as it
is. Fan and GPU changes are made at your own risk; Clokrix can return both to their defaults at any time. As far
as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 14 days of buying.</p>
<h2>Changes</h2>
<p>We may update these terms. The terms on the day you bought apply to that purchase.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of India.</p>
<h2>Questions</h2>
<p>For any question about these terms, @@WRITE@@.</p>`,
    },
    {
      v: 2,
      label: "16 November 2026, 6:45 pm",
      from: "16 November 2026, 6:45 pm IST",
      until: "15 December 2026, 2:30 am IST",
      said: "It said “Last updated 16 November 2026”, and from 27 November 2026, 10:58 pm IST, “Last updated 27 November 2026”, with the same text.",
      // From 3a74d78.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>What you buy</h2>
<p>A Clokrix Pro key. It turns on every part of Clokrix on one Windows PC at a time, for life, with every update.
You can move it to another PC once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<h2>Price and payment</h2>
<p>Clokrix Pro costs ₹10,000 in India, including all taxes, and $100 elsewhere (in US dollars), paid once. There is no subscription and nothing
renews. The payment page shows the price for where you are, and lets you pay the other instead.
Razorpay takes the payment and emails you a receipt. The price is shown before you pay.</p>
<h2>Trying it first</h2>
<p>Every PC gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that Clokrix
works on your PC before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one PC at a time. Please do not share, publish or resell it. A key that is refunded,
charged back, or shared is turned off, and the PC it is on goes back to Clokrix Free.</p>
<h2>The software</h2>
<p>Clokrix reads your PC's sensors and, if you ask it to, changes fan speeds and GPU settings. It is provided as it
is. Fan and GPU changes are made at your own risk; Clokrix can return both to their defaults at any time. As far
as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 14 days of buying.</p>
<h2>Changes</h2>
<p>We may update these terms. The terms on the day you bought apply to that purchase.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of India.</p>
<h2>Questions</h2>
<p>For any question about these terms, @@WRITE@@.</p>`,
    },
    {
      v: 3,
      label: "15 December 2026",
      from: "15 December 2026, 2:30 am IST",
      until: null,
      said: "It said “Last updated 27 November 2026”.",
      // From 1a6e01c.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>What you buy</h2>
<p>A Clokrix Pro key. It turns on every part of Clokrix on one Windows PC at a time, for life, with every update.
You can move it to another PC once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<h2>Price and payment</h2>
<p>Clokrix Pro costs ₹10,000 in India, including all taxes, and $100 elsewhere (in US dollars), paid once. There is no subscription and nothing
renews. The payment page shows the price for where you are, and lets you pay the other instead.
In India the price includes GST at 18%; elsewhere it is the whole price, with no tax added to it.
Razorpay takes the payment and emails you a receipt, and we email you a tax invoice with your key.
The price is shown before you pay.</p>
<h2>Trying it first</h2>
<p>Every PC gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that Clokrix
works on your PC before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one PC at a time. Please do not share, publish or resell it. A key that is refunded,
charged back, or shared is turned off, and the PC it is on goes back to Clokrix Free.</p>
<h2>The software</h2>
<p>Clokrix reads your PC's sensors and, if you ask it to, changes fan speeds and GPU settings. It is provided as it
is. Fan and GPU changes are made at your own risk; Clokrix can return both to their defaults at any time. As far
as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 14 days of buying.</p>
<h2>Changes</h2>
<p>We may update these terms. The terms on the day you bought apply to that purchase.</p>
<h2>Law</h2>
<p>These terms are governed by the laws of India.</p>
<h2>Questions</h2>
<p>For any question about these terms, @@WRITE@@.</p>`,
    },
  ],
  '/privacy': [
    {
      v: 1,
      label: "16 November 2026",
      from: "16 November 2026, 2:36 pm IST, when Clokrix Pro went on sale",
      until: "27 November 2026, 10:58 pm IST",
      said: "It said “Last updated 16 November 2026”.",
      // From e3e694a.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you buy and use it.</p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, and when it was paid.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), and when it
  was turned on or moved.</li>
</ul>
<p>We keep nothing else about you here: no name, email, address or card details.</p>
<h2>What Razorpay keeps</h2>
<p>What you type into Razorpay's payment window (such as your name, email, phone and payment details) goes to
Razorpay, which takes the payment under its own privacy policy. We see your payment in our Razorpay account, to
send receipts, answer questions and make refunds.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC. For Pro, the app sends this website only the key and the PC's hash: to turn
Pro on, to move it, and at most once a week to check the key is still good.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising. To stop abuse, each address's requests are counted for a minute,
then forgotten.</p>
<h2>Questions</h2>
<p>To see or delete what we keep about your key, @@WRITE@@.</p>`,
    },
    {
      v: 2,
      label: "27 November 2026",
      from: "27 November 2026, 10:58 pm IST",
      until: "15 December 2026, 2:30 am IST",
      said: "It said “Last updated 27 November 2026”.",
      // From 09c95d6.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you buy and use it.</p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, what was paid and when.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), when it
  was turned on or moved and when it last checked in, and what the app says of that PC (below).</li>
</ul>
<p>We keep nothing else about you here: no email, phone, address or card details. The name you give when you buy
goes to Razorpay with your order, not here.</p>
<h2>What Razorpay keeps</h2>
<p>Your name, and what you type into Razorpay's payment window (such as your email, phone and payment details), go to
Razorpay, which takes the payment under its own privacy policy. We see your payment in our Razorpay account, to
send receipts, answer questions, make refunds and know whose key is whose.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC. For Pro, the app sends this website the key and the PC's hash: to turn Pro
on, to move it, and at most once a week to check the key is still good. Since version 2.6 it also sends the PC's
name as Windows shows it, its processor and graphics card, and its Windows and Clokrix versions, so we can help with
your key and see which PC it is on. Nothing else about the PC is sent.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising. To stop abuse, each address's requests are counted for a minute,
then forgotten.</p>
<h2>Questions</h2>
<p>To see or delete what we keep about your key, @@WRITE@@.</p>`,
    },
    {
      v: 3,
      label: "15 December 2026",
      from: "15 December 2026, 2:30 am IST",
      until: null,
      said: "It said “Last updated 27 November 2026”.",
      // From 1a6e01c.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you buy and use it.</p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, what was paid and when.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). Indian law has us keep invoices with our
  accounts, so we keep them as long as it requires. Billing details given for a purchase never paid are deleted
  after 7 days.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), when it
  was turned on or moved and when it last checked in, and what the app says of that PC (below).</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>Who sends our emails</h2>
<p>Your invoice and key are emailed to you through Resend, which sends our emails under its own privacy policy: it
sees the email it sends.</p>
<h2>What Razorpay keeps</h2>
<p>Your name, and what you type into Razorpay's payment window (such as your email, phone and payment details), go to
Razorpay, which takes the payment under its own privacy policy. We see your payment in our Razorpay account, to
send receipts, answer questions, make refunds and know whose key is whose.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC. For Pro, the app sends this website the key and the PC's hash: to turn Pro
on, to move it, and at most once a week to check the key is still good. Since version 2.6 it also sends the PC's
name as Windows shows it, its processor and graphics card, and its Windows and Clokrix versions, so we can help with
your key and see which PC it is on. Nothing else about the PC is sent.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising. To stop abuse, each address's requests are counted for a minute,
then forgotten.</p>
<h2>Questions</h2>
<p>To see or delete what we keep about your key, @@WRITE@@.</p>`,
    },
  ],
  '/refunds': [
    {
      v: 1,
      label: "16 November 2026, 2:36 pm",
      from: "16 November 2026, 2:36 pm IST, when Clokrix Pro went on sale",
      until: "16 November 2026, 6:45 pm IST",
      said: "It said “Last updated 16 November 2026”.",
      // From e3e694a.
      html: `<h2>14 days, no questions</h2>
<p>If you ask within 14 days of buying Clokrix Pro, we refund the full $100. You do not need to give a
reason. To ask, @@WRITE@@ with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>The refund goes back to how you paid, through Razorpay. Banks usually show it within 5 to 7 working days.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After 14 days</h2>
<p>Purchases are final, except a payment taken twice or a payment that never gave you a key: those we refund
whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Clokrix Pro is one payment, not a subscription, so there is nothing to cancel and nothing renews.</p>`,
    },
    {
      v: 2,
      label: "16 November 2026, 6:45 pm",
      from: "16 November 2026, 6:45 pm IST",
      until: "15 December 2026, 3:05 am IST",
      said: "It said “Last updated 16 November 2026”, and from 27 November 2026, 10:58 pm IST, “Last updated 27 November 2026”, with the same text.",
      // From 3a74d78.
      html: `<h2>14 days, no questions</h2>
<p>If you ask within 14 days of buying Clokrix Pro, we refund the full price you paid. You do not need to
give a reason. To ask, @@WRITE@@ with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>The refund goes back to how you paid, through Razorpay. Banks usually show it within 5 to 7 working days.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After 14 days</h2>
<p>Purchases are final, except a payment taken twice or a payment that never gave you a key: those we refund
whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Clokrix Pro is one payment, not a subscription, so there is nothing to cancel and nothing renews.</p>`,
    },
    {
      v: 3,
      label: "15 December 2026",
      from: "15 December 2026, 3:05 am IST",
      until: null,
      said: "It said “Last updated 27 November 2026”.",
      // From c108e40.
      html: `<h2>14 days, no questions</h2>
<p>If you ask within 14 days of buying Clokrix Pro, we refund the full price you paid. You do not need to
give a reason. To ask, @@WRITE@@ with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>The refund goes back to how you paid, through Razorpay. Banks usually show it within 5 to 7 working days. We
email you a credit note for it, against your invoice.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After 14 days</h2>
<p>Purchases are final, except a payment taken twice or a payment that never gave you a key: those we refund
whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Clokrix Pro is one payment, not a subscription, so there is nothing to cancel and nothing renews.</p>`,
    },
  ],
  '/delivery': [
    {
      v: 1,
      label: "16 November 2026",
      from: "16 November 2026, 2:36 pm IST, when Clokrix Pro went on sale",
      until: "15 December 2026, 2:30 am IST",
      said: "It said “Last updated 16 November 2026”, and from 27 November 2026, 10:58 pm IST, “Last updated 27 November 2026”, with the same text.",
      // From e3e694a.
      html: `<p>Clokrix Pro is digital: nothing is shipped.</p>
<ul>
  <li>Right after you pay, the page shows your key.</li>
  <li>If you opened Buy Pro from Clokrix, the app turns Pro on by itself within a minute.</li>
  <li>Razorpay emails you a receipt.</li>
</ul>
<p>Clokrix itself is a free download, here: <a href="https://github.com/nanu1605/vyro-releases/releases/latest">Download for Windows</a>.</p>
<h2>If the key did not come</h2>
<p>Open Buy Pro in Clokrix again: the app collects the key of a purchase it started. Otherwise, @@WRITE@@ with the
payment id from Razorpay's receipt, and we send the key within 2 working days.</p>`,
    },
  ],
};
