// The website's earlier legal pages, word for word as they were served, each with when it was in
// force. Made from the git history: each body is what site.ts at that commit rendered, with the
// seller's details as placeholders (@@NAME@@, @@WRITE@@ for its "email us at ...", @@EMAIL@@,
// @@PHONE@@, @@TEL@@, @@ADDRESS@@, @@CIN@@, @@HOURS@@, @@OFFICER@@), filled in again when shown:
// the same company, its details kept out of the code. The times are the deploys' (Licence runs
// 43836707581, 43873921333, 46042026159, 49391485040, 49398500190, 49816994672, 49879464074,
// 49986640762, 50784316287, 51136926708, 51567892141), in IST. The last of each ran until its
// page's current version, dated in site.ts.
// A page's "Earlier versions" lead here.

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
      until: "16 December 2026, 7:45 pm IST",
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
    {
      v: 4,
      label: "16 December 2026, 7:45 pm",
      from: "16 December 2026, 7:45 pm IST",
      until: "21 December 2026, 4:22 pm IST",
      said: "It said “Last updated 16 December 2026”.",
      // From d3fa05f.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>What you buy</h2>
<p>A Clokrix Pro key. It turns on every part of Clokrix on one Windows PC at a time, for life, with every update.
You can move it to another PC once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<h2>Activation</h2>
<p>Pro checks your key with our activation service when you turn it on or move it, and about once a week while the
PC is online. If the service cannot be reached, Pro keeps working on the PC it is on. If we ever close the service
for good, we will first release an update of Clokrix that keeps Pro working without it, and say so here at least
90 days before.</p>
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
<p>The key is for you, on one PC at a time. Please do not share, publish or resell it. A key that is refunded or
shared is turned off, and the PC it is on goes back to Clokrix Free. If you dispute the payment with your bank or
card issuer, we may pause the key while the dispute is open: if the payment stays with us, we turn it back on; only
if the money goes back to you do we turn it off for good.</p>
<h2>The software</h2>
<p>Clokrix reads your PC's sensors and, if you ask it to, changes fan speeds and GPU settings. It is provided as it
is. Fan and GPU changes are made at your own risk; Clokrix can return both to their defaults at any time. As far
as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 14 days of buying, for any reason.
After that, we fix or refund, as you choose, anything defective or not as described.</p>
<h2>Changes</h2>
<p>We may update these terms. Each version is dated, and the terms on the day you bought apply to that purchase.
Earlier versions are listed at the top of this page.</p>
<h2>Law and disputes</h2>
<p>Indian law governs these terms. A dispute that may be brought in the courts at Indore, Madhya Pradesh, goes
to those courts.</p>
<p>This does not affect your right to:</p>
<ul>
  <li>go to a consumer commission where the law allows, including where you live or work</li>
  <li>file a consumer complaint through e-Jagriti (<a href="https://e-jagriti.gov.in">https://e-jagriti.gov.in</a>)</li>
  <li>call the National Consumer Helpline on 1915</li>
  <li>complain to the Data Protection Board of India</li>
</ul>
<p>If a court or consumer commission decides that part of these terms is invalid or unfair, that part does not
apply, and the rest still does.</p>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>
<h2>Questions</h2>
<p>For any question about these terms, @@WRITE@@.</p>`,
    },
    {
      v: 5,
      label: "21 December 2026",
      from: "21 December 2026, 4:22 pm IST",
      until: "23 December 2026, 12:02 am IST",
      said: "It said “Last updated 21 December 2026”.",
      // From 08426c1.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>What you buy</h2>
<p>A Clokrix Pro key, for Windows or for Mac. A key for Windows turns on every part of Clokrix on one Windows PC
at a time; a key for Mac, Clokrix Pro for Mac, turns on every part of Clokrix for Mac on one Mac at a time. Each is
for life, with every update, and works only on its own kind of computer. You can move it to another computer of
the same kind once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<p>Clokrix for Mac needs a Mac with Apple silicon on macOS 14 or later, and does not do everything Clokrix does on
Windows: <a href="/mac">its page</a> lists what it does and what it cannot.</p>
<h2>Activation</h2>
<p>Pro checks your key with our activation service when you turn it on or move it, and about once a week while the
computer is online. If the service cannot be reached, Pro keeps working on the computer it is on. If we ever close
the service for good, we will first release an update of Clokrix that keeps Pro working without it, and say so here
at least 90 days before.</p>
<h2>Price and payment</h2>
<p>Clokrix Pro for Windows costs ₹10,000 in India, including all taxes, and $100 elsewhere (in US dollars); Clokrix Pro for Mac costs
₹15,000 in India, including all taxes, and $180 elsewhere (in US dollars). Each is paid once. There is no subscription and nothing renews. The
payment page shows the price for where you are, and lets you pay the other instead.
In India the price includes GST at 18%; elsewhere it is the whole price, with no tax added to it.
Razorpay takes the payment and emails you a receipt, and we email you a tax invoice with your key.
The price is shown before you pay.</p>
<h2>Trying it first</h2>
<p>Every PC and Mac gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that
Clokrix works on your computer before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one computer at a time. Please do not share, publish or resell it. A key that is refunded
or shared is turned off, and the computer it is on goes back to Clokrix Free. If you dispute the payment with your
bank or card issuer, we may pause the key while the dispute is open: if the payment stays with us, we turn it back
on; only if the money goes back to you do we turn it off for good.</p>
<h2>The software</h2>
<p>Clokrix reads your computer's sensors and, on a Windows PC, if you ask it to, changes fan speeds and GPU
settings. It is provided as it is. Fan and GPU changes are made at your own risk; Clokrix can return both to their
defaults at any time. As far as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 14 days of buying, for any reason.
After that, we fix or refund, as you choose, anything defective or not as described.</p>
<h2>Changes</h2>
<p>We may update these terms. Each version is dated, and the terms on the day you bought apply to that purchase.
Earlier versions are listed at the top of this page.</p>
<h2>Law and disputes</h2>
<p>Indian law governs these terms. A dispute that may be brought in the courts at Indore, Madhya Pradesh, goes
to those courts.</p>
<p>This does not affect your right to:</p>
<ul>
  <li>go to a consumer commission where the law allows, including where you live or work</li>
  <li>file a consumer complaint through e-Jagriti (<a href="https://e-jagriti.gov.in">https://e-jagriti.gov.in</a>)</li>
  <li>call the National Consumer Helpline on 1915</li>
  <li>complain to the Data Protection Board of India</li>
</ul>
<p>If a court or consumer commission decides that part of these terms is invalid or unfair, that part does not
apply, and the rest still does.</p>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>
<h2>Questions</h2>
<p>For any question about these terms, @@WRITE@@.</p>`,
    },
    {
      v: 6,
      label: "23 December 2026",
      from: "23 December 2026, 12:02 am IST",
      until: null,
      said: "It said “Last updated 23 December 2026”.",
      // From e2d1dd5.
      html: `<p>These terms cover buying Clokrix Pro from @@NAME@@ ("we", "us"). By paying, you agree to them.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>What you buy</h2>
<p>A Clokrix Pro key, for Windows or for Mac. A key for Windows turns on every part of Clokrix on one Windows PC
at a time; a key for Mac, Clokrix Pro for Mac, turns on every part of Clokrix for Mac on one Mac at a time. Paid
once, it is for life, with every update. On a monthly plan, it is for as long as the plan runs, with every update in
that time. Either way it works only on its own kind of computer, and you can move it to another computer of the same
kind once every 30 days, in Clokrix (Settings → Clokrix Pro).</p>
<p>Clokrix for Mac needs a Mac with Apple silicon on macOS 14 or later, and does not do everything Clokrix does on
Windows: <a href="/mac">its page</a> lists what it does and what it cannot.</p>
<h2>Activation</h2>
<p>Pro checks your key with our activation service when you turn it on or move it, and about once a week while the
computer is online. If the service cannot be reached, Pro keeps working on the computer it is on. On a monthly plan
the key is checked about once a day, and has to reach the service once after each month is paid: kept offline, Pro
turns off 5 days after the month it last heard of ends. If we ever close
the service for good, we will first release an update of Clokrix that keeps Pro working without it, and say so here
at least 90 days before.</p>
<h2>Price and payment</h2>
<p>You choose how to pay:</p>
<ul>
  <li>Once, for life: Clokrix Pro for Windows costs ₹10,000 in India, including all taxes, and $100 elsewhere (in US dollars); Clokrix Pro for Mac costs
  ₹15,000 in India, including all taxes, and $180 elsewhere (in US dollars). Nothing renews. The payment page shows the price for where you are, and
  lets you pay the other instead.</li>
  <li>Monthly: Clokrix Pro for Windows costs ₹199 a month in India, including all taxes, and $5.99 a month elsewhere (in US dollars); Clokrix Pro for Mac costs
  ₹299 a month in India, including all taxes, and $8.99 a month elsewhere (in US dollars). It is charged when you start, then every month until you cancel. The price
  in rupees is for buyers in India.</li>
</ul>
<p>In India the price includes GST at 18%; elsewhere it is the whole price, with no tax added to it.
Razorpay takes the payment and emails you a receipt, and we email you a tax invoice with your key.
The price is shown before you pay.</p>
<h2>Monthly plans</h2>
<ul>
  <li>When you start a plan, you authorise Razorpay to charge the same amount each month to the card, UPI or other
  method you choose. In India, your bank or payment app tells you before each charge. We email you a tax invoice for
  each month.</li>
  <li>You can cancel at any time, in Clokrix (Settings → Clokrix Pro) or at <a href="/cancel">the cancel page</a>.
  Nothing more is charged, and Pro stays on until the month you have paid for ends.</li>
  <li>If a charge fails, Razorpay tries again for three days. Pro stays on for 5 days after the month ends. If the
  month is still not paid, the computer goes back to Clokrix Free, with your settings and history kept; once it is paid,
  the same key turns Pro on again.</li>
  <li>A plan goes on at the price it started at, for at most 10 years; then you can start a new one.</li>
</ul>
<h2>Trying it first</h2>
<p>Every PC and Mac gets Pro free for 7 days from Clokrix's first start, with no card needed, so you can check that
Clokrix works on your computer before you buy.</p>
<h2>Using your key</h2>
<p>The key is for you, on one computer at a time. Please do not share, publish or resell it. A key that is refunded
or shared is turned off, and the computer it is on goes back to Clokrix Free. If you dispute the payment with your
bank or card issuer, we may pause the key while the dispute is open: if the payment stays with us, we turn it back
on; only if the money goes back to you do we turn it off for good.</p>
<h2>The software</h2>
<p>Clokrix reads your computer's sensors and, on a Windows PC, if you ask it to, changes fan speeds and GPU
settings. It is provided as it is. Fan and GPU changes are made at your own risk; Clokrix can return both to their
defaults at any time. As far as the law allows, our liability is limited to what you paid for Clokrix Pro.</p>
<h2>Refunds</h2>
<p>See <a href="/refunds">Refunds</a>: a full refund if you ask within 3 days of buying (14 if you live in the
EU or the UK), for any reason; on a monthly plan, of its first month. After that, we fix or refund, as you choose, anything defective or not as described.</p>
<h2>Changes</h2>
<p>We may update these terms. Each version is dated, and the terms on the day you bought apply to that purchase.
Earlier versions are listed at the top of this page.</p>
<h2>Law and disputes</h2>
<p>Indian law governs these terms. A dispute that may be brought in the courts at Indore, Madhya Pradesh, goes
to those courts.</p>
<p>This does not affect your right to:</p>
<ul>
  <li>go to a consumer commission where the law allows, including where you live or work</li>
  <li>file a consumer complaint through e-Jagriti (<a href="https://e-jagriti.gov.in">https://e-jagriti.gov.in</a>)</li>
  <li>call the National Consumer Helpline on 1915</li>
  <li>complain to the Data Protection Board of India</li>
</ul>
<p>If a court or consumer commission decides that part of these terms is invalid or unfair, that part does not
apply, and the rest still does.</p>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>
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
      until: "16 December 2026, 7:45 pm IST",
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
    {
      v: 4,
      label: "16 December 2026",
      from: "16 December 2026, 7:45 pm IST",
      until: "17 December 2026, 12:34 am IST",
      said: "It said “Last updated 16 December 2026”.",
      // From d3fa05f.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, what was paid and when.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), when it
  was turned on or moved and when it last checked in, and what the app says of that PC (below).</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, and each purchase's Razorpay ids, key, and what was paid and when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's PC details: while the key is on that PC, with no end date while it works, since Pro needs them there.
  Freeing the key from the PC deletes them, and so does a refund; moving it replaces them with the new PC's. A key we
  turn off ourselves keeps them, so that it can be turned back on there.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. We see your payment in
  our Razorpay account, to send receipts, answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails, with your invoice and key. It sees the emails it sends, under its own
  privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC, unless you pair a phone (below). For Pro, the app sends this website the key
and the PC's hash: to turn Pro on, to move it, and at most once a week to check the key is still good. Since
version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows and
Clokrix versions, so we can help with your key and see which PC it is on. Nothing else about the PC is sent.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the PC.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the PC directly. If you turn on Settings → Remote → From anywhere, the PC
and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay passes what they send each other
sealed with keys it never has, so it cannot read it; it sees their network addresses and keeps a hash of each one's
key. For the screen, Cloudflare's or Google's STUN servers see the PC's and phone's network addresses and, where it
is turned on, Cloudflare's TURN server passes the picture without being able to read it. Notifications reach the
phone through its browser's push service (such as Apple's or Google's), encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 5,
      label: "17 December 2026, 12:34 am",
      from: "17 December 2026, 12:34 am IST",
      until: "17 December 2026, 11:19 am IST",
      said: "It said “Last updated 17 December 2026”.",
      // From a6653a4.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, what was paid and when.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), when it
  was turned on or moved and when it last checked in, and what the app says of that PC (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, and each purchase's Razorpay ids, key, and what was paid and when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's PC details: while the key is on that PC, with no end date while it works, since Pro needs them there.
  Freeing the key from the PC deletes them, and so does a refund; moving it replaces them with the new PC's. A key we
  turn off ourselves keeps them, so that it can be turned back on there.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>Complaints: until three years after they are resolved, then deleted.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. We see your payment in
  our Razorpay account, to send receipts, answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice and key, and the acknowledgement of a complaint. It sees
  the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC, unless you pair a phone (below). For Pro, the app sends this website the key
and the PC's hash: to turn Pro on, to move it, and at most once a week to check the key is still good. Since
version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows and
Clokrix versions, so we can help with your key and see which PC it is on. Nothing else about the PC is sent.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the PC.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the PC directly. If you turn on Settings → Remote → From anywhere, the PC
and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay passes what they send each other
sealed with keys it never has, so it cannot read it; it sees their network addresses and keeps a hash of each one's
key. For the screen, Cloudflare's or Google's STUN servers see the PC's and phone's network addresses and, where it
is turned on, Cloudflare's TURN server passes the picture without being able to read it. Notifications reach the
phone through its browser's push service (such as Apple's or Google's), encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 6,
      label: "17 December 2026, 11:19 am",
      from: "17 December 2026, 11:19 am IST",
      until: "21 December 2026, 4:22 pm IST",
      said: "It said “Last updated 17 December 2026”.",
      // From 410d4d7.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key, what was paid and when.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key we give free of charge, its bill: the same details of the person it is given to, as we take them
  down.</li>
  <li>For each key: the PC it is on, as a one-way hash of Windows' installation id (never the id itself), when it
  was turned on or moved and when it last checked in, and what the app says of that PC (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, bills for keys given free, and each purchase's Razorpay ids, key, and what was paid and
  when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's PC details: while the key is on that PC, with no end date while it works, since Pro needs them there.
  Freeing the key from the PC deletes them, and so does a refund; moving it replaces them with the new PC's. A key we
  turn off ourselves keeps them, so that it can be turned back on there, until we remove it.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>Complaints: until three years after they are resolved, then deleted.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. We see your payment in
  our Razorpay account, to send receipts, answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice or bill and key, and the acknowledgement of a complaint. It sees
  the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your PC, unless you pair a phone (below). For Pro, the app sends this website the key
and the PC's hash: to turn Pro on, to move it, and at most once a week to check the key is still good. Since
version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows and
Clokrix versions, so we can help with your key and see which PC it is on. Nothing else about the PC is sent.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the PC.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the PC directly. If you turn on Settings → Remote → From anywhere, the PC
and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay passes what they send each other
sealed with keys it never has, so it cannot read it; it sees their network addresses and keeps a hash of each one's
key. For the screen, Cloudflare's or Google's STUN servers see the PC's and phone's network addresses and, where it
is turned on, Cloudflare's TURN server passes the picture without being able to read it. Notifications reach the
phone through its browser's push service (such as Apple's or Google's), encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 7,
      label: "21 December 2026",
      from: "21 December 2026, 4:22 pm IST",
      until: "23 December 2026, 12:02 am IST",
      said: "It said “Last updated 21 December 2026”.",
      // From 08426c1.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key and whether it is for Windows or for Mac, what was
  paid and when.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key we give free of charge, its bill: the same details of the person it is given to, as we take them
  down.</li>
  <li>For each key: the computer it is on, as a one-way hash of Windows' installation id or, on a Mac, of its
  hardware UUID (never the id itself), when it was turned on or moved and when it last checked in, and what the app
  says of that computer (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, bills for keys given free, and each purchase's Razorpay ids, key, and what was paid and
  when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's computer details: while the key is on that computer, with no end date while it works, since Pro needs
  them there. Freeing the key from the computer deletes them, and so does a refund; moving it replaces them with the
  new computer's. A key we
  turn off ourselves keeps them, so that it can be turned back on there, until we remove it.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>Complaints: until three years after they are resolved, then deleted.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. We see your payment in
  our Razorpay account, to send receipts, answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice or bill and key, and the acknowledgement of a complaint. It sees
  the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your computer, unless you pair a phone (below). For Pro, the app sends this website the
key and the computer's hash: to turn Pro on, to move it, and at most once a week to check the key is still good.
Since version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows
and Clokrix versions, so we can help with your key and see which PC it is on. Clokrix for Mac sends the same of a
Mac: its name as your network knows it, its chip and graphics, its macOS and Clokrix versions, and that it is a Mac.
Nothing else about the computer is sent.</p>
<p>If you choose an accent that follows the window behind Clokrix, it looks at the part of the screen behind its
window twice a second, only to pick a colour: the picture is never kept or sent. On a Mac this needs Screen
Recording, which macOS asks you for.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the computer.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the computer directly. If you turn on Settings → Remote → From
anywhere, the computer and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay
passes what they send each other sealed with keys it never has, so it cannot read it; it sees their network
addresses and keeps a hash of each one's key. For the screen, Cloudflare's or Google's STUN servers see the PC's and
phone's network addresses and, where it is turned on, Cloudflare's TURN server passes the picture without being able
to read it. Notifications reach the phone through its browser's push service (such as Apple's or Google's),
encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 8,
      label: "23 December 2026",
      from: "23 December 2026, 12:02 am IST",
      until: "24 December 2026, 4:13 pm IST",
      said: "It said “Last updated 23 December 2026”.",
      // From e2d1dd5.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key and whether it is for Windows or for Mac, what was
  paid and when. For a monthly plan: Razorpay's id for it, each month's payment and the dates it covers, and whether the
  plan runs, has a failed charge or is cancelled.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key we give free of charge, its bill: the same details of the person it is given to, as we take them
  down.</li>
  <li>For each key: the computer it is on, as a one-way hash of Windows' installation id or, on a Mac, of its
  hardware UUID (never the id itself), when it was turned on or moved and when it last checked in, and what the app
  says of that computer (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, bills for keys given free, and each purchase's Razorpay ids, key, and what was paid and
  when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's computer details: while the key is on that computer, with no end date while it works, since Pro needs
  them there. Freeing the key from the computer deletes them, and so does a refund; moving it replaces them with the
  new computer's. A key we
  turn off ourselves keeps them, so that it can be turned back on there, until we remove it.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>A monthly plan's billing details: with the plan while it runs, for each month's invoice, and deleted from it when
  it ends. The invoices keep their own.</li>
  <li>Complaints: until three years after they are resolved, then deleted.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. On a monthly plan, Razorpay
  keeps what it needs to charge you each month. We see your payment in our Razorpay account, to send receipts,
  answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice or bill and key, and the acknowledgement of a complaint. It sees
  the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your computer, unless you pair a phone (below). For Pro, the app sends this website the
key and the computer's hash: to turn Pro on, to move it, to cancel a monthly plan, and at most once a week to check
the key is still good. On a monthly plan it checks about once a day, and every few hours once a month is over until the
next is paid. Before you have Pro, it asks this website now and then whether the monthly plan is on offer, with nothing
about you or the computer in the request.
Since version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows
and Clokrix versions, so we can help with your key and see which PC it is on. Clokrix for Mac sends the same of a
Mac: its name as your network knows it, its chip and graphics, its macOS and Clokrix versions, and that it is a Mac.
Nothing else about the computer is sent.</p>
<p>If you choose an accent that follows the window behind Clokrix, it looks at the part of the screen behind its
window twice a second, only to pick a colour: the picture is never kept or sent. On a Mac this needs Screen
Recording, which macOS asks you for.</p>
<p>If you turn on Game clips, Clokrix keeps the last seconds of the game you are playing, with the sound you hear, in
the computer's memory. A clip is written to your Videos folder only when you save one, and none is ever sent. Your
microphone is not recorded.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the computer.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the computer directly. If you turn on Settings → Remote → From
anywhere, the computer and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay
passes what they send each other sealed with keys it never has, so it cannot read it; it sees their network
addresses and keeps a hash of each one's key. For the screen, Cloudflare's or Google's STUN servers see the PC's and
phone's network addresses and, where it is turned on, Cloudflare's TURN server passes the picture without being able
to read it. Notifications reach the phone through its browser's push service (such as Apple's or Google's),
encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 9,
      label: "24 December 2026",
      from: "24 December 2026, 4:13 pm IST",
      until: null,
      said: "It said “Last updated 24 December 2026”.",
      // From 489a418.
      html: `<p>@@NAME@@ sells Clokrix Pro. This page says what we keep, and what others keep, when you visit this
website, buy Clokrix Pro and use it; where it is kept, and for how long; and how to see, correct or delete it.</p>
<p><strong>We do not sell your personal data.</strong></p>
<h2>What we keep</h2>
<ul>
  <li>For each purchase: Razorpay's order and payment ids, the key and whether it is for Windows or for Mac, what was
  paid and when. For a monthly plan: Razorpay's id for it, each month's payment and the dates it covers, and whether the
  plan runs, has a failed charge or is cancelled.</li>
  <li>For each purchase, its tax invoice: your name and email, and the billing details you give when you buy
  (country, state in India, address, and a business's name and GSTIN). A refund adds a credit note against it.</li>
  <li>For each key we give free of charge, its bill: the same details of the person it is given to, as we take them
  down.</li>
  <li>For each key: the computer it is on, as a one-way hash of Windows' installation id or, on a Mac, of its
  hardware UUID (never the id itself), when it was turned on or moved and when it last checked in, and what the app
  says of that computer (below).</li>
  <li>For each complaint: who made it, their email, what it is about, the complaint as we recorded it, its ticket
  number, and when we acknowledged and resolved it.</li>
  <li>For each withdrawal sent with “<a href="/withdraw">Withdraw from contract here</a>”: the name, the purchase and the email
  given there, when it was sent, its reference number, and when we confirmed it and how it was settled.</li>
</ul>
<p>We keep nothing else about you here: no phone or card details. The name you give when you buy also goes to
Razorpay with your order.</p>
<h2>How long we keep it</h2>
<ul>
  <li>Invoices, credit notes, bills for keys given free, and each purchase's Razorpay ids, key, and what was paid and
  when: with our accounts,
  as long as tax and company law require, which is at least eight financial years from the end of the financial
  year they relate to.</li>
  <li>A key's computer details: while the key is on that computer, with no end date while it works, since Pro needs
  them there. Freeing the key from the computer deletes them, and so does a refund; moving it replaces them with the
  new computer's. A key we
  turn off ourselves keeps them, so that it can be turned back on there, until we remove it.</li>
  <li>Billing details given for a purchase never paid: deleted after 7 days.</li>
  <li>A monthly plan's billing details: with the plan while it runs, for each month's invoice, and deleted from it when
  it ends. The invoices keep their own.</li>
  <li>Complaints, and withdrawals: until three years after they are resolved or settled, then deleted.</li>
  <li>Requests to this website: we keep no logs of them. To stop abuse, each address's requests are counted for a
  minute, then forgotten.</li>
  <li>Emails between you and us, and our copy of each invoice and credit note we email you: as long as we need them
  to help you, and those about a payment, invoice or refund as long as the accounts.</li>
</ul>
<h2>Who handles it for us</h2>
<ul>
  <li><strong>Cloudflare</strong> serves this website and runs its checkout, and holds the database with the keys,
  PC records and invoices. Every visit, and every request from the app, passes through Cloudflare, so it handles
  visitors' network addresses, browser details and everything they send, under its own privacy policy.</li>
  <li><strong>Razorpay</strong> takes the payment. Your name, and what you type into Razorpay's payment window (such
  as your email, phone and payment details), go to Razorpay, under its own privacy policy. On a monthly plan, Razorpay
  keeps what it needs to charge you each month. We see your payment in our Razorpay account, to send receipts,
  answer questions, make refunds and know whose key is whose.</li>
  <li><strong>Resend</strong> sends our emails: your invoice or bill and key, the confirmation of a withdrawal, and the
  acknowledgement of a complaint. It sees the emails it sends, under its own privacy policy.</li>
</ul>
<p>We use no error reporting, analytics or advertising service.</p>
<h2>Where it is kept</h2>
<p>Cloudflare chooses which of its data centres hold the database and its backups, and does not promise a
country: they may be outside India. Cloudflare serves this website from data centres around the world, and
Razorpay and Resend may also handle data in other countries.</p>
<h2>The app</h2>
<p>Clokrix's readings stay on your computer, unless you pair a phone (below). For Pro, the app sends this website the
key and the computer's hash: to turn Pro on, to move it, to cancel a monthly plan, and at most once a week to check
the key is still good. On a monthly plan it checks about once a day, and every few hours once a month is over until the
next is paid. Before you have Pro, it asks this website now and then whether the monthly plan is on offer, with nothing
about you or the computer in the request.
Since version 2.6 it also sends the PC's name as Windows shows it, its processor and graphics card, and its Windows
and Clokrix versions, so we can help with your key and see which PC it is on. Clokrix for Mac sends the same of a
Mac: its name as your network knows it, its chip and graphics, its macOS and Clokrix versions, and that it is a Mac.
Nothing else about the computer is sent.</p>
<p>If you choose an accent that follows the window behind Clokrix, it looks at the part of the screen behind its
window twice a second, only to pick a colour: the picture is never kept or sent. On a Mac this needs Screen
Recording, which macOS asks you for.</p>
<p>If you turn on Game clips, Clokrix keeps the last seconds of the game you are playing, with the sound you hear, in
the computer's memory. A clip is written to your Videos folder only when you save one, and none is ever sent. Your
microphone is not recorded.</p>
<p>Once a day, unless you turn update checks off in Settings, the app asks this website whether a newer Clokrix is
out. That question carries no key and nothing about the computer.</p>
<h2>Your phone</h2>
<p>On your own network, a paired phone talks to the computer directly. If you turn on Settings → Remote → From
anywhere, the computer and its phones connect through Clokrix's relay, which also runs on Cloudflare. The relay
passes what they send each other sealed with keys it never has, so it cannot read it; it sees their network
addresses and keeps a hash of each one's key. For the screen, Cloudflare's or Google's STUN servers see the PC's and
phone's network addresses and, where it is turned on, Cloudflare's TURN server passes the picture without being able
to read it. Notifications reach the phone through its browser's push service (such as Apple's or Google's),
encrypted.</p>
<h2>This website</h2>
<p>No cookies, no analytics and no advertising.</p>
<h2>Your rights</h2>
<p>You can ask us to:</p>
<ul>
  <li>tell you what we keep about you, and who we share it with</li>
  <li>correct it, complete it or bring it up to date</li>
  <li>delete it, except what the law has us keep, such as invoices with our accounts</li>
  <li>let someone you name act for you if you die or cannot act yourself</li>
</ul>
<p>To ask, @@WRITE@@. We acknowledge your request within 48 hours and answer it within one month. If our
answer does not settle it, write to our Grievance Officer (below); if that does not settle it either, you can
complain to the Data Protection Board of India.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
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
      until: "16 December 2026, 7:45 pm IST",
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
    {
      v: 4,
      label: "16 December 2026",
      from: "16 December 2026, 7:45 pm IST",
      until: "23 December 2026, 12:02 am IST",
      said: "It said “Last updated 16 December 2026”.",
      // From 8dd8ef9.
      html: `<h2>14 days, no questions</h2>
<p>If you ask within 14 days of buying Clokrix Pro, we refund the full price you paid. You do not need to
give a reason. To ask, @@WRITE@@ with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>The refund goes back to how you paid, through Razorpay. Banks usually show it within 5 to 7 working days. We
email you a credit note for it, against your invoice.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After 14 days</h2>
<p>After that, we fix or refund, as you choose, anything defective, deficient, not genuine, not as described or
agreed, not delivered or delivered late.</p>
<p>You choose whether we fix the problem or refund you. If you choose a fix and we cannot fix it within a
reasonable time, or the fix does not work, you can still choose a refund.</p>
<p>If the refund is for a case we always put right, we get the money to you within 30 days of your request.</p>
<p>A payment taken twice, or one that never gave you a key, we refund whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Clokrix Pro is one payment, not a subscription, so there is nothing to cancel and nothing renews.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
    },
    {
      v: 5,
      label: "23 December 2026",
      from: "23 December 2026, 12:02 am IST",
      until: null,
      said: "It said “Last updated 23 December 2026”.",
      // From e2d1dd5.
      html: `<h2>3 days, no questions</h2>
<p>If you ask within 3 days of buying Clokrix Pro, we refund the full price you paid. On a monthly plan, that is its
first month, if you ask within 3 days of starting the plan; refunding it ends the plan. You do not need to give a
reason. If you live in the EU or the UK, you have 14 days instead of 3. To ask, @@WRITE@@ with the payment id from Razorpay's receipt (it starts with <code>pay_</code>).</p>
<p>The refund goes back to how you paid, through Razorpay. Banks usually show it within 5 to 7 working days. We
email you a credit note for it, against your invoice.</p>
<p>Once refunded, the key stops turning Pro on, and the PC goes back to Clokrix Free at its next check.</p>
<h2>After 3 days</h2>
<p>After that, we fix or refund, as you choose, anything defective, deficient, not genuine, not as described or
agreed, not delivered or delivered late.</p>
<p>You choose whether we fix the problem or refund you. If you choose a fix and we cannot fix it within a
reasonable time, or the fix does not work, you can still choose a refund.</p>
<p>If the refund is for a case we always put right, we get the money to you within 30 days of your request.</p>
<p>A payment taken twice, or one that never gave you a key, we refund whenever you tell us.</p>
<h2>Cancellation</h2>
<p>Paid once, Clokrix Pro has nothing to cancel, and nothing renews.</p>
<p>A monthly plan you can cancel at any time: in Clokrix (Settings → Clokrix Pro), at <a href="/cancel">the cancel
page</a>, or by writing to us. Nothing more is charged, and Pro stays on until the month you have paid for ends. Months
after the first are not refunded for a change of mind; everything under “After 3 days” still holds for them.</p>
<h2>Company details</h2>
<ul>
  <li>@@NAME@@, CIN @@CIN@@</li>
  <li>Registered office: @@ADDRESS@@</li>
  <li>Email: <a href="mailto:@@EMAIL@@">@@EMAIL@@</a></li>
  <li>Phone: <a href="tel:@@TEL@@">@@PHONE@@</a></li>
  <li>Hours: @@HOURS@@</li>
</ul>
<h2>Complaints and our Grievance Officer</h2>
<p>Our Grievance Officer is @@OFFICER@@, at the email, phone and address above. We acknowledge a grievance within 48 hours and
resolve it within one month. If you complain about something you bought, our acknowledgement gives you
a ticket number, so you can ask about its status, and our Grievance Officer's first reply includes a
copy of your complaint as we recorded it.</p>`,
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
    {
      v: 2,
      label: "15 December 2026",
      from: "15 December 2026, 2:30 am IST",
      until: null,
      said: "It said “Last updated 15 December 2026”.",
      // From d3fa05f.
      html: `<p>Clokrix Pro is digital: nothing is shipped.</p>
<ul>
  <li>Right after you pay, the page shows your key.</li>
  <li>If you opened Buy Pro from Clokrix, the app turns Pro on by itself within a minute.</li>
  <li>We email you your key, with its tax invoice; Razorpay emails you a receipt.</li>
</ul>
<p>Clokrix itself is a free download, here: <a href="/download">Download for Windows</a>.</p>
<h2>If the key did not come</h2>
<p>Open Buy Pro in Clokrix again: the app collects the key of a purchase it started. Otherwise, @@WRITE@@ with the
payment id from Razorpay's receipt, and we send the key within 2 working days.</p>`,
    },
  ],
};
