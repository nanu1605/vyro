// The owner's dashboard (2.6; the owner, 2026-11-27: "Make an admin panel dashboard where i can
// see keys which are currently in use and also including the system the key is in use and names
// of the person who owns that key. I need a full dashboard."). Signed in with the key page's own
// passkeys; the page holds nothing until then, and every part of it is built from the data with
// textContent: what a PC says of itself comes from anyone's app.

import { GRACE_DAYS, IN_USE_DAYS } from './rules';
import { esc, page, PASSKEY_SCRIPT } from './page';
import { STATES } from './gst';
import { REFUND_BY_DAYS } from './withdraw';

const STYLE = `
  :root { --bar: #2563eb; --grid: rgb(23 32 43 / 10%); --good: #0aac23; --warning: #fbb315; --critical: #dc3c3d; --idle: #8a93a3;
    --err-ink: #b42318; --done-mark: #15803d; }
  @media (prefers-color-scheme: dark) { :root { --bar: #4b8ff0; --grid: rgb(255 255 255 / 10%); --idle: #6b7486; --err-ink: #ff8a80; } }
  body { align-content: start; }
  /* Room under the page for the messages at the foot of the window. */
  main.full { padding: 24px; margin-bottom: 72px; }
  /* What was done, or went wrong, at the foot of the window (2026-12-17: at the foot of a long page
     it went unseen). Done fades after a while; an error stays until the next thing done. */
  .toasts { position: fixed; left: 0; right: 0; bottom: 16px; z-index: 5; display: flex; flex-direction: column; align-items: center; gap: 8px;
    padding: 0 16px; pointer-events: none; }
  .toasts p { max-width: 40rem; margin: 0; padding: 12px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg);
    box-shadow: 0 16px 40px -18px rgb(0 0 0 / 55%); pointer-events: auto; }
  .toasts p:empty { display: none; }
  .toasts .err { border-color: currentColor; color: var(--err-ink); }
  /* A key given: the key, to copy, and where its bill went. */
  #gave { width: min(30rem, calc(100% - 32px)); max-height: calc(100% - 32px); padding: 24px; border: 1px solid var(--edge); border-radius: 20px;
    background: var(--bg); color: var(--text); box-shadow: 0 30px 70px -30px rgb(0 0 0 / 70%); }
  #gave::backdrop { background: rgb(6 9 15 / 55%); }
  #gave h2 { display: flex; align-items: center; gap: 10px; margin: 0 0 8px; font-size: 1.25rem; }
  #gave .mark { display: inline-grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 50%; background: var(--done-mark);
    color: #fff; font-size: 1rem; }
  #gave .key { margin: 12px 0; padding: 12px 8px; font-size: 1rem; }
  #gave .muted { margin: 0 0 4px; }
  #gave .tools { margin-top: 16px; }
  #gave .tools button { flex: 1 1 10rem; width: auto; margin: 0; padding: 10px 14px; }
  @media (prefers-reduced-motion: no-preference) {
    #gave[open] { animation: gave-in 180ms ease-out; }
    @keyframes gave-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
  }
  .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
  .bar h1 { margin: 0; }
  .tools { display: flex; flex-wrap: wrap; gap: 8px; }
  .tools button, .row-tools button, #give button, #gst button { width: auto; margin: 0; padding: 8px 14px; font-size: 0.92rem; }
  .notice { margin: 14px 0 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
  .hero { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 18px 0 6px; }
  .hero b { font-size: 3.2rem; line-height: 1; font-weight: 700; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr)); gap: 10px; margin: 14px 0 6px; }
  .tile { padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; }
  .tile b { display: block; font-size: 1.45rem; line-height: 1.25; }
  .tile span { color: var(--muted); font-size: 0.86rem; }
  .card { margin: 16px 0 0; padding: 14px 16px 10px; border: 1px solid var(--line); border-radius: 12px; }
  .card h2 { margin: 0; }
  .card .muted { margin: 2px 0 8px; }
  #chart { position: relative; min-width: 0; }
  #chart svg { display: block; overflow: visible; }
  #chart .tick { fill: var(--muted); font-size: 11px; }
  #chart .hit { fill: transparent; cursor: default; outline: none; }
  #chart .hit:focus-visible + .mark, #chart .mark.on { opacity: 0.78; }
  #chart .hit:focus-visible { stroke: var(--text); stroke-width: 2px; }
  .tip { position: absolute; z-index: 2; pointer-events: none; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px;
    background: var(--bg); box-shadow: 0 8px 24px -12px rgb(0 0 0 / 40%); white-space: nowrap; font-size: 0.86rem; }
  .tip b { display: block; font-size: 1rem; }
  .filters { display: flex; flex-wrap: wrap; align-items: end; gap: 10px 12px; margin: 20px 0 8px; }
  .filters label { margin: 0 0 4px; font-size: 0.85rem; }
  .filters input, .filters select { margin: 0; padding: 8px 10px; }
  .filters > div { flex: 0 1 12rem; }
  .filters > div.grow { flex: 1 1 16rem; }
  select { width: 100%; padding: 11px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); color: var(--text); font: inherit; }
  select:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
  .table th { padding: 8px 10px; border-bottom: 1px solid var(--line); color: var(--muted); font-weight: 600; text-align: left; white-space: nowrap; }
  .table td { padding: 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .table td .muted { display: block; margin: 0; font-size: 0.84rem; overflow-wrap: break-word; }
  .table td.owner { min-width: 12rem; }
  .table td.pc { min-width: 14rem; }
  .table td.date { white-space: nowrap; }
  /* A sale's invoice and credit notes wrap, so the table fits the window (the date stays whole). */
  .table td.sale .muted { white-space: normal; }
  .badge { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; font-weight: 600; }
  .badge::before { content: ''; width: 9px; height: 9px; border-radius: 50%; background: var(--idle); }
  .badge.good::before { background: var(--good); }
  .badge.quiet::before { background: var(--warning); }
  .badge.off::before { background: var(--critical); }
  .mono { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; white-space: nowrap; }
  .row-tools { display: flex; flex-wrap: wrap; gap: 6px; }
  /* Read by screen readers, not shown: the buttons' column's header. */
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
  .row-tools button { padding: 6px 10px; font-size: 0.84rem; white-space: nowrap; }
  #give { margin-top: 16px; }
  #give .tools { margin-bottom: 6px; }
  .give-row { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: end; }
  .give-row > div { flex: 1 1 16rem; }
  .give-row input { margin: 0; }
  #gst .give-row > div { flex: 0 1 18rem; }
  #gst select { margin: 0; }
  .gst-sum { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 14px; margin: 12px 0 4px; }
  .gst-sum dt { color: var(--muted); }
  .gst-sum dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 560px) { .gst-sum { grid-template-columns: minmax(0, 1fr); gap: 0; } .gst-sum dd { margin-bottom: 8px; } }
  .check { display: flex; align-items: center; gap: 8px; margin: 2px 0 12px; font-weight: 400; }
  .check input { width: auto; margin: 0; }
  #complaints h3 { margin: 18px 0 4px; font-size: 1rem; }
  #w-title:focus { outline: none; }
  .c-list { list-style: none; margin: 6px 0 0; padding: 0; }
  .c-item { padding: 12px 0; border-top: 1px solid var(--line); }
  .c-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
  .c-item p { margin: 4px 0; overflow-wrap: anywhere; }
  .c-item .late { color: var(--err-ink); font-weight: 600; }
  .c-item details { margin: 6px 0; }
  .c-item summary { cursor: pointer; color: var(--muted); }
  .c-text { white-space: pre-wrap; padding: 8px 12px; border-left: 3px solid var(--line); }
  .notice.due { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; border-color: var(--warning); }
  .notice.due[hidden] { display: none; }
  .notice.due p { flex: 1 1 18rem; margin: 0; }
  .notice.due button, #backup button { width: auto; margin: 0; padding: 8px 14px; font-size: 0.92rem; }
  #backup button { margin: 10px 0 6px; }
  #backup h3 { margin: 20px 0 4px; font-size: 1rem; }
  #backup input[type='file'] { max-width: 34rem; margin-bottom: 6px; padding: 7px; }
  #backup ::file-selector-button { margin-right: 12px; padding: 7px 12px; border: 1px solid var(--line); border-radius: 8px; background: transparent;
    color: var(--text); font: inherit; font-size: 0.92rem; font-weight: 600; cursor: pointer; }
  #b-title:focus { outline: none; }
  #b-says p { margin: 6px 0; overflow-wrap: anywhere; }
  #b-says ul { margin: 4px 0 8px; padding-left: 20px; }
  #b-says li { overflow-wrap: anywhere; }
  .bill-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 0 12px; margin-top: 8px; }
  .bill-grid .wide { grid-column: 1 / -1; }
  #bill .tools { margin-bottom: 6px; }
  @media (max-width: 760px) {
    .table thead { display: none; }
    .table, .table tbody, .table tr, .table td { display: block; width: 100%; }
    .table tr { padding: 8px 0; border-bottom: 1px solid var(--line); }
    .table td { padding: 4px 0; border: 0; }
    .table td::before { content: attr(data-label); display: block; color: var(--muted); font-size: 0.78rem; font-weight: 600; }
    .hero b { font-size: 2.6rem; }
    .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    main.full { padding: 18px 14px; }
  }
`;

/** The dashboard: `ready` once a device is set up on the key page, to sign in with. Before the
 * sign-in it says only that: no keys, no names. */
export function dashboardPage(o: { nonce: string; seller: string; ready: boolean; countries: Array<[string, string]> }): string {
  // For an invoice made later (Make invoice): every country, and India's states.
  const countryOptions = ['<option value="">Choose the country</option>']
    .concat(o.countries.map(([c, name]) => `<option value="${c}">${esc(name)}</option>`))
    .join('');
  const stateOptions = ['<option value="">Choose the state</option>']
    .concat(
      Object.entries(STATES)
        .sort((a, b) => a[1].localeCompare(b[1], 'en'))
        .map(([code, name]) => `<option value="${code}">${esc(name)}</option>`),
    )
    .join('');
  const ask = o.ready
    ? `<h1>Sign in</h1>
<p>With the passkey set up on this device.</p>
<form id="go"><button type="submit">Sign in</button></form>`
    : `<h1>Sign in</h1>
<p>No device is set up here yet: set one up first, at <a href="/give">/give</a>.</p>`;
  return page({
    title: 'Clokrix',
    seller: o.seller,
    nonce: o.nonce,
    full: true,
    style: STYLE,
    body: `<div id="ask">${ask}</div>
<div id="dash" hidden>
  <div class="bar">
    <h1>Clokrix Pro keys</h1>
    <div class="tools">
      <button id="refresh" class="quiet" type="button">Refresh</button>
      <button id="give-open" class="quiet" type="button">Give a key</button>
      <button id="csv" class="quiet" type="button">Export CSV</button>
      <button id="gst-open" class="quiet" type="button">GST for a month</button>
      <button id="complaints-open" class="quiet" type="button">Complaints</button>
      <button id="withdrawals-open" class="quiet" type="button">Withdrawals</button>
      <button id="backup-open" class="quiet" type="button">Backup</button>
      <button id="out" class="quiet" type="button">Sign out</button>
    </div>
  </div>
  <p id="notice" class="notice muted" hidden></p>
  <div id="b-due" class="notice due" hidden><p id="b-due-said"></p><button id="b-due-open" class="quiet" type="button">Open Backup</button></div>
  <form id="give" class="card" hidden>
    <h2>Give a key</h2>
    <p class="muted">A key given free of charge. It comes with a bill in its own series (GIV), priced ₹0 with no tax and
    saying it was given free, emailed to them with the key and copied to you. Every detail a purchase asks for is
    needed. Signing in again on this device gives it.</p>
    <div class="bill-grid">
      <div><label for="g-name">Name</label><input id="g-name" maxlength="80" autocomplete="off" required></div>
      <div><label for="g-email">Email</label><input id="g-email" type="email" maxlength="254" autocomplete="off" required></div>
      <div><label for="g-country">Country</label><select id="g-country" required>${countryOptions}</select></div>
      <div id="g-india"><label for="g-state">State</label><select id="g-state">${stateOptions}</select></div>
      <div class="in-india"><label for="g-gstin">GSTIN <span class="muted">(a business, optional)</span></label>
        <input id="g-gstin" maxlength="15" autocomplete="off" spellcheck="false"></div>
      <div class="in-india"><label for="g-business">Business name <span class="muted">(with a GSTIN)</span></label>
        <input id="g-business" maxlength="120" autocomplete="off"></div>
      <div class="wide"><label for="g-address">Address <span class="muted">(needed abroad, and for a business)</span></label>
        <textarea id="g-address" rows="3" maxlength="300"></textarea></div>
      <div><label for="g-product">For</label>
        <select id="g-product"><option value="windows" selected>Clokrix Pro (Windows)</option><option value="mac">Clokrix Pro for Mac</option></select></div>
    </div>
    <div class="tools"><button type="submit">Give a key and email its bill</button></div>
  </form>
  <form id="bill" class="card" hidden>
    <h2>Make an invoice</h2>
    <p id="bill-for" class="muted"></p>
    <div class="bill-grid">
      <div><label for="bill-name">Name</label><input id="bill-name" maxlength="80" autocomplete="off"></div>
      <div><label for="bill-email">Email</label><input id="bill-email" type="email" maxlength="254" autocomplete="off"></div>
      <div><label for="bill-country">Country</label><select id="bill-country">${countryOptions}</select></div>
      <div id="bill-india"><label for="bill-state">State</label><select id="bill-state">${stateOptions}</select></div>
      <div class="in-india"><label for="bill-gstin">GSTIN <span class="muted">(a business, optional)</span></label>
        <input id="bill-gstin" maxlength="15" autocomplete="off" spellcheck="false"></div>
      <div class="in-india"><label for="bill-business">The business's legal name</label><input id="bill-business" maxlength="120" autocomplete="off"></div>
      <div class="wide"><label for="bill-address">Billing address <span class="muted">(needed abroad, and for a business)</span></label>
        <textarea id="bill-address" rows="3" maxlength="300"></textarea></div>
    </div>
    <div class="tools">
      <button type="submit">Make the invoice</button>
      <button id="bill-cancel" class="quiet" type="button">Cancel</button>
    </div>
  </form>
  <section id="gst" class="card" hidden>
    <h2>GST for a month</h2>
    <p class="muted">For your accountant: the month's invoices and credit notes, by India's date, grouped as
    GSTR-1 and GSTR-3B ask. Dollar sales stay in dollars, for them to convert at the rate they use; Test keys
    are left out. Not a file the GST portal takes.</p>
    <div class="give-row">
      <div><label for="gst-month">Month</label><select id="gst-month"></select></div>
      <button id="gst-csv" type="button">Download for the accountant (CSV)</button>
    </div>
    <dl id="gst-sum" class="gst-sum"></dl>
  </section>
  <section id="complaints" class="card" hidden>
    <h2>Complaints</h2>
    <p class="muted">Record each complaint as it comes in: it gets a ticket number. Acknowledge it within 48 hours,
    which emails the person the number and a copy of the complaint as recorded, and resolve it within one month.
    A complaint is deleted three years after it is resolved.</p>
    <form id="complaint-new">
      <div class="bill-grid">
        <div><label for="c-name">Name</label><input id="c-name" maxlength="80" autocomplete="off"></div>
        <div><label for="c-email">Email</label><input id="c-email" type="email" maxlength="254" autocomplete="off"></div>
        <div><label for="c-about">About <span class="muted">(optional)</span></label>
          <input id="c-about" maxlength="100" autocomplete="off" placeholder="A key, payment or invoice"></div>
        <div><label for="c-received">Received <span class="muted">(your time)</span></label><input id="c-received" type="datetime-local"></div>
        <div class="wide"><label for="c-text">The complaint, as received</label><textarea id="c-text" rows="5" maxlength="5000"></textarea></div>
      </div>
      <label class="check"><input id="c-ack" type="checkbox" checked> Email the acknowledgement now</label>
      <div class="tools"><button type="submit">Record the complaint</button></div>
    </form>
    <h3>The register</h3>
    <p id="c-count" class="muted"></p>
    <ol id="c-list" class="c-list"></ol>
  </section>
  <section id="withdrawals" class="card" hidden aria-labelledby="w-title">
    <h2 id="w-title" tabindex="-1">Withdrawals</h2>
    <p class="muted">Sent by buyers on the website, at <a href="/withdraw">/withdraw</a>, and confirmed to them by email with
    a copy to you. One marked To refund is refunded in full, in Razorpay, within ${REFUND_BY_DAYS} days of when it was sent: its key
    then goes off, its credit note is emailed and it shows as Refunded here, all by themselves. Answer any other, then
    close it. One is deleted three years after it is settled.</p>
    <p id="w-count" class="muted"></p>
    <ol id="w-list" class="c-list"></ol>
  </section>
  <section id="backup" class="card" hidden aria-labelledby="b-title">
    <h2 id="b-title" tabindex="-1">Backup</h2>
    <p class="muted">Every record here in one file: keys, orders, invoices, credit notes, monthly plans, complaints and
    withdrawals. Save one about once a month, and keep it somewhere private, away from this computer too: it has your
    customers' details and their keys. Keep the newest two and delete the older ones.</p>
    <p id="b-last"></p>
    <button id="b-save" type="button">Save a backup</button>
    <h3>Check or restore a backup</h3>
    <p class="muted">Choose a backup file to see that it is whole, and whether anything in it is missing here. Restoring
    adds what is missing, and changes or deletes nothing that is here.</p>
    <label for="b-file">Backup file</label>
    <input id="b-file" type="file" accept=".json,application/json">
    <div id="b-says" role="status"></div>
    <button id="b-restore" type="button" hidden>Restore what is missing</button>
  </section>
  <div class="hero"><b id="in-use">0</b><span>keys in use now: on a PC that checked in within ${IN_USE_DAYS} days</span></div>
  <div id="tiles" class="tiles"></div>
  <section class="card">
    <h2>Keys sold each month</h2>
    <p class="muted">The last 12 months, bought keys only; refunded ones are not counted.</p>
    <div id="chart"></div>
  </section>
  <div class="filters">
    <div class="grow"><label for="q">Search</label><input id="q" type="search" placeholder="Name, email, phone, PC or key" autocomplete="off"></div>
    <div><label for="status">Status</label><select id="status">
      <option value="">All</option><option value="use">In use</option><option value="quiet">Quiet</option>
      <option value="none">On no PC</option><option value="new">Not turned on yet</option>
      <option value="ended">Plan ended</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option><option value="test">Test, off</option>
    </select></div>
    <div><label for="source">Source</label><select id="source">
      <option value="">All</option><option value="bought">Bought</option><option value="given">Given</option><option value="test">Test keys</option>
    </select></div>
  </div>
  <p id="count" class="muted"></p>
  <table class="table">
    <thead><tr><th>Status</th><th>Owner</th><th>Key</th><th>Bought or given</th><th>PC</th><th>Turned on</th><th>Last seen</th><th><span class="sr-only">Actions</span></th></tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
<dialog id="gave" aria-labelledby="gave-title">
  <h2 id="gave-title"><span class="mark" aria-hidden="true">✓</span>Key given</h2>
  <p id="gave-to"></p>
  <code id="gave-key" class="key"></code>
  <p id="gave-bill" class="muted"></p>
  <p class="muted">The list below has it too: Show or Copy on its row.</p>
  <p id="gave-said" class="muted" role="status"></p>
  <div class="tools"><button id="gave-copy" type="button" autofocus>Copy the key</button><button id="gave-close" class="quiet" type="button">Close</button></div>
</dialog>
<div class="toasts"><p id="done" role="status"></p><p id="err" class="err" role="alert"></p></div>
<script nonce="${o.nonce}">
  const said = {
    passkey: 'That sign-in was refused. Try again.',
    pass: 'Signed out: 30 minutes after signing in, or 5 minutes after the last thing done. Sign in again.',
    'not-set-up': 'No device is set up here yet: set one up at /give first.',
    'too-many': 'That was a lot at once: wait a moment, then try again.',
    state: 'That key had changed meanwhile: it shows as it is now.',
    'no-key': 'That key is not here any more.',
    'no-invoice': 'That key has no invoice or bill: it was given or sold before they were made.',
    'no-credit': 'That key has no credit note: only a refund of a sale with an invoice makes one.',
    'bill-name': 'Type their name.',
    'bill-email': 'Type their email: the invoice or bill goes there.',
    'bill-country': 'Choose their country.',
    'bill-state': 'Choose their state in India.',
    'bill-gstin': 'That GSTIN is not right: check it, or leave it empty.',
    'bill-business': 'Type the legal name of the business, as its GSTIN has it.',
    'bill-address': 'Type the address: an invoice or bill abroad, or for a business, shows it.',
    invoiced: 'That key has an invoice already.',
    refunded: 'That key was refunded: its sale was undone, so it needs no invoice.',
    given: 'That key was given, not sold: it needs no invoice.',
    'no-price': 'What was paid for that key is not known yet: Refresh, then try again.',
    'no-gstin': 'The checkout has no GSTIN set, so it makes no invoices or bills, and gives no keys.',
    'no-mail': 'Nothing can be emailed: the checkout has no mail key set (docs/pro.md).',
    'complaint-name': 'Type the name of the person complaining.',
    'complaint-email': 'Type their email: the acknowledgement goes there.',
    'complaint-text': 'Type or paste the complaint as received.',
    'complaint-received': 'When it came in must be within the last year, and not later than now.',
    'complaint-resolution': 'Say how it was resolved.',
    'no-complaint': 'That complaint is not in the register any more.',
    'withdrawal-closing': 'Say how it was settled.',
    'no-withdrawal': 'That withdrawal is not in the list any more.',
    plan: 'Razorpay did not take the cancelling of its monthly plan, so nothing was changed. Try again, or cancel the subscription in Razorpay first.',
    failed: 'The email did not go: Resend refused it or could not be reached. Try again later.',
    'backup-big': 'These records have outgrown one file, so no backup was saved. It has to be split first (docs/pro.md, Backup).',
    'backup-not-one': 'That file is not a backup of these records.',
    'backup-newer': 'That backup is from a newer version of this website. Deploy that version first, then restore it.',
    'backup-damaged': 'That backup is damaged: it was cut short, or changed after it was saved. Nothing was changed here. Use another one.',
  };
${PASSKEY_SCRIPT}
  const IN_USE = ${IN_USE_DAYS * 86400};
  // A monthly plan's days after its month, while Razorpay tries a failed charge again.
  const GRACE = ${GRACE_DAYS * 86400};
  const $ = (id) => document.getElementById(id);
  const err = $('err');
  const done = $('done');
  // At the foot of the window: out of the page's pane, whose blur would hold them in it.
  document.body.append(document.querySelector('.toasts'));
  let pass = null;
  /** The month's GST figures shown, with their CSV. */
  let gstNow = null;
  let keys = [];
  /** The complaints register, the newest first, each with when it is due. */
  let complaints = [];
  /** The withdrawals, the newest first, each with how it stands. */
  let withdrawals = [];
  /** The last backup, what is new since, and when the next is due. */
  let backup = null;
  /** The backup file chosen, once it has been checked and something of it is missing here. */
  let backupFile = null;
  /** The complaints whose text is open, read from the page each time the register is drawn
   * again (every 4 minutes, as the page refreshes itself), so they stay open. */
  const openText = new Set();
  let live = false;
  let rz = 'ok';
  const shownKeys = new Set();

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  };
  const day = (t) => (t ? new Date(t * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  // Whole amounts without their cents ($100), others with them ($5.99).
  const money = (amount, currency) => {
    const digits = amount % 100 ? 2 : 0;
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount / 100);
    } catch {
      return (amount / 100).toFixed(digits) + ' ' + currency;
    }
  };
  const nowS = () => Math.floor(Date.now() / 1000);

  // Each key's state, as a filter names it and as it reads.
  function status(k) {
    if (k.revokedBy === 'refund') return { code: 'refunded', label: 'Refunded', tone: 'off' };
    if (k.revokedBy === 'owner') return { code: 'cancelled', label: 'Cancelled', tone: 'off' };
    if (k.source === 'test' && live) return { code: 'test', label: 'Test, off', tone: 'off' };
    // A monthly plan whose month ended unpaid (its grace days over), or that was cancelled.
    if (k.sub && nowS() > k.sub.until + (k.sub.ending ? 0 : GRACE)) return { code: 'ended', label: 'Plan ended', tone: 'off' };
    if (k.pc) {
      const seen = k.checked || k.activated || 0;
      return nowS() - seen <= IN_USE ? { code: 'use', label: 'In use', tone: 'good' } : { code: 'quiet', label: 'Quiet', tone: 'quiet' };
    }
    return k.activated ? { code: 'none', label: 'On no PC', tone: 'idle' } : { code: 'new', label: 'Not turned on yet', tone: 'idle' };
  }
  const owner = (k) => {
    if (k.source === 'given') {
      const gb = (k.invoice && k.invoice.bill) || {};
      const to = k.label || gb.name;
      return { name: to ? 'Given to ' + to : 'Given (no name)', email: gb.email || null, phone: null };
    }
    const b = k.buyer || {};
    const bill = (k.invoice && k.invoice.bill) || {};
    return { name: b.name || bill.name || k.label || null, email: b.email || bill.email || null, phone: b.phone || null };
  };
  const pcName = (k) => (k.about && k.about.name) || (k.pc ? 'PC ' + k.pc : '');
  const masked = (key) => key.slice(0, 5) + '…-' + key.slice(-5);

  function took(j) {
    pass = { pass: j.pass, by: j.by, at: j.at };
    if (j.keys) keys = j.keys;
    if (typeof j.live === 'boolean') live = j.live;
    if (j.razorpay) rz = j.razorpay;
    if (j.complaints) {
      complaints = j.complaints;
      register();
    }
    if (j.withdrawals) {
      withdrawals = j.withdrawals;
      withdrawn();
    }
    if (j.backup) {
      backup = j.backup;
      backupState();
    }
  }
  function signedOut(why) {
    pass = null;
    keys = [];
    shownKeys.clear();
    if ($('gave').open) $('gave').close();
    $('gave-key').textContent = '';
    $('give').reset();
    $('give').hidden = true;
    $('bill').hidden = true;
    $('gst').hidden = true;
    gstNow = null;
    complaints = [];
    openText.clear();
    $('complaints').hidden = true;
    $('c-list').replaceChildren();
    $('complaint-new').reset();
    withdrawals = [];
    $('withdrawals').hidden = true;
    $('w-list').replaceChildren();
    backup = null;
    $('backup').hidden = true;
    $('b-due').hidden = true;
    forgetFile();
    $('dash').hidden = true;
    $('ask').hidden = false;
    if (why) err.textContent = why;
  }

  function tiles() {
    const n = (f) => keys.filter(f).length;
    $('in-use').textContent = String(n((k) => status(k).code === 'use'));
    const sold = keys.filter((k) => k.source === 'bought');
    const kept = sold.filter((k) => k.revokedBy !== 'refund');
    const revenue = {};
    for (const k of kept) if (k.amount && k.currency) revenue[k.currency] = (revenue[k.currency] || 0) + k.amount * (k.sub ? k.sub.months : 1);
    const list = [
      [String(sold.length), 'bought'],
      ...(keys.some((k) => k.product === 'mac') ? [[String(n((k) => k.product === 'mac' && k.source !== 'test')), 'for Mac']] : []),
      ...(keys.some((k) => k.sub) ? [[String(n((k) => k.sub && !k.sub.ending && !k.revokedBy && k.source === 'bought' && status(k).code !== 'ended')), 'monthly plans running']] : []),
      ...Object.keys(revenue).sort().map((c) => [money(revenue[c], c), 'taken in ' + c + ', refunds left out']),
      [String(n((k) => k.source === 'given')), 'given'],
      [String(n((k) => status(k).code === 'quiet')), 'quiet: on a PC not seen in ' + Math.round(IN_USE / 86400) + ' days'],
      [String(n((k) => status(k).code === 'new')), 'not turned on yet'],
      [String(n((k) => k.revokedBy === 'owner')), 'cancelled'],
      [String(n((k) => k.revokedBy === 'refund')), 'refunded'],
    ];
    const tests = n((k) => k.source === 'test');
    if (tests) list.push([String(tests), live ? 'bought under Test keys: off' : 'bought under Test keys']);
    $('tiles').replaceChildren(
      ...list.map(([v, what]) => {
        const t = el('div', 'tile');
        t.append(el('b', null, v), el('span', null, what));
        return t;
      }),
    );
  }

  // Keys sold each month: one series, so no legend; each bar has its own tooltip, on hover and
  // on keyboard focus, and the table below has every key.
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    return e;
  };
  function chart() {
    const box = $('chart');
    const now = new Date();
    const months = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        y: d.getFullYear(),
        m: d.getMonth(),
        n: 0,
        short: d.toLocaleDateString(undefined, { month: 'short' }),
        long: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      });
    }
    for (const k of keys) {
      if (k.source !== 'bought' || k.revokedBy === 'refund') continue;
      const d = new Date(k.issued * 1000);
      const b = months.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
      if (b) b.n++;
    }
    // Its width as laid out without the old drawing, which would hold it wide.
    box.replaceChildren();
    const W = Math.max(240, box.clientWidth || 600);
    const H = 190;
    const top = 22;
    const bottom = 24;
    const left = 30;
    const right = 6;
    const most = Math.max(...months.map((b) => b.n));
    const step = most <= 4 ? 1 : Math.ceil(most / 4);
    const scale = Math.max(step, Math.ceil(most / step) * step);
    const plot = H - top - bottom;
    const band = (W - left - right) / months.length;
    const bw = Math.min(24, band * 0.6);
    const total = months.reduce((a, b) => a + b.n, 0);
    // A group, not an image: an image's parts are not read, and each month's bar is focused and
    // named on its own.
    const svg = svgEl('svg', { width: W, height: H, role: 'group', 'aria-label': 'Keys sold each month, the last 12 months: ' + total + ' in all' });
    for (let v = 0; v <= scale; v += step) {
      const y = top + plot - (v / scale) * plot;
      svg.append(svgEl('line', { x1: left, x2: W - right, y1: y, y2: y, stroke: 'var(--grid)', 'stroke-width': 1 }));
      const t = svgEl('text', { x: left - 8, y: y + 4, 'text-anchor': 'end', class: 'tick' });
      t.textContent = String(v);
      svg.append(t);
    }
    const tip = el('div', 'tip');
    tip.hidden = true;
    const every = band >= 34 ? 1 : 2;
    months.forEach((b, i) => {
      const x = left + i * band + (band - bw) / 2;
      const h = (b.n / scale) * plot;
      const yb = top + plot;
      const y = yb - h;
      const hit = svgEl('rect', { x: left + i * band, y: top, width: band, height: plot, class: 'hit', tabindex: 0, role: 'img', 'aria-label': b.long + ': ' + b.n + ' sold' });
      const mark = svgEl('path', {
        class: 'mark',
        fill: 'var(--bar)',
        d: h > 0 ? (() => {
          const r = Math.min(4, h, bw / 2);
          return 'M' + x + ',' + yb + 'L' + x + ',' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'L' + (x + bw - r) + ',' + y +
            'Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + 'L' + (x + bw) + ',' + yb + 'Z';
        })() : '',
      });
      const on = () => {
        mark.classList.add('on');
        tip.replaceChildren(el('b', null, b.n + (b.n === 1 ? ' key' : ' keys')), el('span', 'muted', b.long));
        tip.hidden = false;
        const tx = Math.min(Math.max(0, left + i * band + band / 2 - 60), W - 130);
        tip.style.left = tx + 'px';
        tip.style.top = Math.max(0, y - 52) + 'px';
      };
      const off = () => {
        mark.classList.remove('on');
        tip.hidden = true;
      };
      hit.addEventListener('pointerenter', on);
      hit.addEventListener('pointerleave', off);
      hit.addEventListener('focus', on);
      hit.addEventListener('blur', off);
      svg.append(hit, mark);
      if (i % every === (months.length - 1) % every) {
        const t = svgEl('text', { x: left + i * band + band / 2, y: H - 6, 'text-anchor': 'middle', class: 'tick' });
        t.textContent = b.short;
        svg.append(t);
      }
    });
    // The busiest month named on its bar; the rest are in the tooltips and the table.
    if (most > 0) {
      const i = months.findIndex((b) => b.n === most);
      const t = svgEl('text', { x: left + i * band + band / 2, y: top + plot - (most / scale) * plot - 6, 'text-anchor': 'middle', class: 'tick' });
      t.textContent = String(most);
      svg.append(t);
    }
    box.replaceChildren(svg, tip);
  }

  function matches(k) {
    const s = status(k);
    const want = $('status').value;
    if (want && s.code !== want) return false;
    const src = $('source').value;
    if (src && k.source !== src) return false;
    const q = $('q').value.trim().toLowerCase();
    if (!q) return true;
    const o = owner(k);
    const a = k.about || {};
    const iv = k.invoice || {};
    const cns = (k.credits || []).map((c) => c.number);
    return [o.name, o.email, o.phone, k.label, k.key, k.pc, a.name, a.cpu, a.gpu, a.windows, a.app, k.payment, k.order, iv.number, (iv.bill || {}).gstin, ...cns]
      .some((v) => v && String(v).toLowerCase().includes(q));
  }

  function cell(label, cls, ...parts) {
    const td = el('td', cls);
    td.dataset.label = label;
    td.append(...parts);
    return td;
  }
  function button(text, work, cancelled) {
    const b = el('button', 'quiet', text);
    b.type = 'button';
    b.addEventListener('click', () => run(b, work, cancelled));
    return b;
  }

  function rows() {
    const shown = keys.filter(matches);
    $('count').textContent = 'Showing ' + shown.length + ' of ' + keys.length + (keys.length === 1 ? ' key' : ' keys');
    $('rows').replaceChildren(
      ...shown.map((k) => {
        const tr = el('tr');
        const s = status(k);
        const o = owner(k);
        const who = el('div');
        who.append(el('b', null, o.name || (rz === 'ok' ? 'No name given' : 'Name not read from Razorpay')));
        if (o.email) who.append(el('span', 'muted', o.email));
        if (o.phone) who.append(el('span', 'muted', o.phone));
        if (k.source === 'bought' && !o.name && rz === 'ok') who.append(el('span', 'muted', 'Bought before names were asked'));
        const keyText = el('span', 'mono', shownKeys.has(k.lic) ? k.key : masked(k.key));
        if (k.product === 'mac') keyText.append(' ', el('span', 'badge quiet', 'Mac'));
        const keyTools = el('div', 'row-tools');
        keyTools.append(
          button(shownKeys.has(k.lic) ? 'Hide' : 'Show', async () => {
            if (shownKeys.has(k.lic)) shownKeys.delete(k.lic);
            else shownKeys.add(k.lic);
            rows();
          }),
          button('Copy', async () => {
            await navigator.clipboard.writeText(k.key);
            done.textContent = 'Copied.';
          }),
        );
        const src = el('div');
        src.append(el('b', null, k.source === 'given' ? 'Given' : k.source === 'test' ? 'Test key' : k.amount && k.currency ? money(k.amount, k.currency) + (k.sub ? ' a month' : '') : 'Bought'));
        src.append(el('span', 'muted', day(k.issued)));
        if (k.sub) {
          src.append(el('span', 'muted', k.sub.months + (k.sub.months === 1 ? ' month paid' : ' months paid')),
            el('span', 'muted', k.sub.ending ? 'Cancelled: ends ' + day(k.sub.until)
              : k.sub.status === 'pending' || k.sub.status === 'halted' ? 'A charge failed: paid until ' + day(k.sub.until)
              : 'Next charge ' + day(k.sub.until)));
        }
        if (k.invoice) {
          const iv = k.invoice;
          src.append(el('span', 'muted', iv.free ? 'Bill ' + iv.number + ' (' + money(0, 'INR') + ')' : iv.number),
            el('span', 'muted', iv.mailed ? 'Emailed ' + day(iv.mailed) : iv.tries ? 'Email failed' : 'Not emailed yet'));
        }
        for (const c of k.credits || []) {
          src.append(el('span', 'muted', 'Credit note ' + c.number + ': ' + money(c.total, k.invoice.currency) + ', ' +
            (c.mailed ? 'emailed ' + day(c.mailed) : c.tries ? 'email failed' : 'not emailed yet')));
        }
        const pc = el('div');
        if (k.pc) {
          pc.append(el('b', null, pcName(k)));
          const a = k.about;
          if (a) {
            const hw = [a.cpu, a.gpu].filter((x) => x).join(' · ');
            if (hw) pc.append(el('span', 'muted', hw));
            const sw = [a.windows, a.app ? 'Clokrix ' + a.app : ''].filter((x) => x).join(' · ');
            if (sw) pc.append(el('span', 'muted', sw));
            if (a.name) pc.append(el('span', 'muted', 'PC ' + k.pc));
          } else {
            pc.append(el('span', 'muted', 'Its details come once it runs Clokrix 2.6'));
          }
        } else {
          pc.append(el('span', 'muted', 'On no PC'));
        }
        const on = el('div');
        on.append(el('span', null, day(k.activated) || 'Never'));
        if (k.moved) on.append(el('span', 'muted', 'Moved ' + day(k.moved)));
        const seen = el('span', null, k.checked ? day(k.checked) : k.pc ? 'No check-in yet' : 'Never');
        const tools = el('div', 'row-tools');
        if (!k.revokedBy) tools.append(button('Cancel', () => cancelKey(k), ''));
        if (k.revokedBy === 'owner') tools.append(button('Restore', () => act('restore', k, {}, 'Restored: its PC is Pro again at its next check-in, or when the key is entered again.'), ''));
        if (k.pc) tools.append(button('Free from its PC', () => freeKey(k), ''));
        tools.append(button(k.label ? 'Rename' : 'Name', () => nameKey(k), ''));
        if (k.invoice) {
          const doc = k.invoice.free ? 'bill' : 'invoice';
          tools.append(button(doc === 'bill' ? 'Bill' : 'Invoice', () => invoiceOf(k, false), ''), button('Email ' + doc, () => mailInvoice(k, false), ''));
        }
        // A given key cancelled: off the list (its bill, if any, kept with the accounts).
        if (k.source === 'given' && k.revokedBy === 'owner') tools.append(button('Remove', () => removeKey(k), ''));
        if (k.credits && k.credits.length) tools.append(button('Credit note', () => invoiceOf(k, true), ''), button('Email credit note', () => mailInvoice(k, true), ''));
        if (k.source !== 'given' && !k.invoice && k.revokedBy !== 'refund' && k.amount) tools.append(button('Make invoice', async () => billFor(k), ''));
        tr.append(
          cell('Status', null, el('span', 'badge ' + s.tone, s.label)),
          cell('Owner', 'owner', who),
          cell('Key', null, keyText, keyTools),
          cell('Bought or given', 'date sale', src),
          cell('PC', 'pc', pc),
          cell('Turned on', 'date', on),
          cell('Last seen', 'date', seen),
          cell('', null, tools),
        );
        return tr;
      }),
    );
  }

  function render() {
    tiles();
    chart();
    rows();
    const n = $('notice');
    n.hidden = rz === 'ok';
    n.textContent =
      rz === 'failed'
        ? 'Razorpay could not be reached: buyers\\u2019 names, emails and phones are missing until Refresh works.'
        : 'This checkout has no Razorpay keys set: buyers are not shown.';
  }

  function show() {
    $('ask').hidden = true;
    $('dash').hidden = false;
    render();
  }

  // An action on one key, with the pass; the key comes back as it now is.
  function update(row) {
    if (!row) return;
    const i = keys.findIndex((x) => x.lic === row.lic);
    const buyer = i >= 0 ? keys[i].buyer : null;
    const next = Object.assign({}, row, { buyer: row.buyer || buyer });
    if (i >= 0) keys[i] = next;
    else keys.unshift(next);
  }
  async function act(what, k, extra, said) {
    try {
      const j = await api('/dashboard/' + what, Object.assign({}, pass, { lic: k.lic }, extra));
      took(j);
      update(j.row);
      render();
      done.textContent = said;
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) {
        took(x.body);
        update(x.body.row);
        render();
      }
      throw x;
    }
  }
  const nameOf = (k) => owner(k).name || pcName(k) || masked(k.key);
  async function cancelKey(k) {
    const paid = (k.sub && !k.sub.ending ? ' Its monthly plan is cancelled too, so nothing more is charged.' : '') + (k.source === 'bought' ? ' Cancelling refunds nothing: refunds are made in Razorpay, which then cancels the key by itself.' : '');
    if (!confirm('Cancel the key of ' + nameOf(k) + '? Its PC turns Free at its next weekly check-in, and it cannot be turned on again unless you restore it.' + paid)) return;
    await act('cancel', k, {}, 'Cancelled: its PC turns Free at its next weekly check-in.');
  }
  async function freeKey(k) {
    if (!confirm('Free the key of ' + nameOf(k) + ' from its PC? That PC turns Free at its next weekly check-in, and the key can then be entered on any PC.')) return;
    await act('free', k, {}, 'Freed: the key can be entered on any PC now.');
  }
  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // A sold key's tax invoice, or its latest credit note, as the PDF its buyer got.
  async function invoiceOf(k, credit) {
    let j;
    try {
      j = await api('/dashboard/invoice', Object.assign({}, pass, { lic: k.lic, credit }));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    save(new Blob([Uint8Array.from(atob(j.pdf), (c) => c.charCodeAt(0))], { type: 'application/pdf' }), j.name);
    done.textContent = 'Saved ' + j.name + '.';
  }
  // An invoice for a key sold before invoices were: the owner says who it is for.
  let billing = null;
  function syncBill() {
    const india = $('bill-country').value === 'IN';
    $('bill-india').hidden = !india;
    for (const d of document.querySelectorAll('#bill .in-india')) d.hidden = !india;
  }
  function billFor(k) {
    billing = k;
    const o = owner(k);
    $('bill-for').textContent = 'For the key ' + masked(k.key) + ', bought ' + day(k.issued) + ' for ' + money(k.amount, k.currency) +
      '. Dated today, it says when it was paid, and is emailed to the buyer with their key.';
    $('bill-name').value = o.name || '';
    $('bill-email').value = o.email || '';
    $('bill-country').value = k.currency === 'INR' ? 'IN' : '';
    for (const id of ['bill-state', 'bill-gstin', 'bill-business', 'bill-address']) $(id).value = '';
    syncBill();
    $('bill').hidden = false;
    $('bill').scrollIntoView({ block: 'start' });
    $('bill-name').focus();
  }
  async function makeBill() {
    const k = billing;
    if (!k) return;
    const india = $('bill-country').value === 'IN';
    const v = (id) => $(id).value.trim();
    const body = {
      lic: k.lic,
      name: v('bill-name'),
      email: v('bill-email'),
      country: $('bill-country').value,
      state: india ? $('bill-state').value : '',
      gstin: india ? v('bill-gstin') : '',
      business: india ? v('bill-business') : '',
      address: $('bill-address').value,
    };
    let j;
    try {
      j = await api('/dashboard/invoice/make', Object.assign({}, pass, body));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    update(j.row);
    render();
    $('bill').hidden = true;
    billing = null;
    done.textContent = 'Invoice ' + j.row.invoice.number + ' made, for ' + body.email + ': its row says when it is emailed.';
  }
  async function mailInvoice(k, credit) {
    const iv = k.invoice;
    const what = credit ? 'credit note ' + k.credits[k.credits.length - 1].number : (iv.free ? 'bill ' : 'invoice ') + iv.number + ' (with its key)';
    if (!confirm('Email ' + what + ' to ' + iv.bill.email + ' again?')) return;
    await act('mail', k, { credit }, 'Emailed to ' + iv.bill.email + '.');
  }
  async function nameKey(k) {
    const label = prompt(k.source === 'given' ? 'Who was this key given to?' : 'A name for this key (shown when the buyer gave none):', k.label || '');
    if (label === null) return;
    await act('label', k, { label }, label.trim() ? 'Named.' : 'Name cleared.');
  }

  async function signIn() {
    const j = await api('/dashboard/data', await signature());
    took(j);
    show();
    // From the reminder's link (backup.ts).
    if (location.hash === '#backup') openBackup();
  }
  async function refresh(quiet) {
    if (!pass) return;
    try {
      const j = await api('/dashboard/data', pass);
      took(j);
      render();
      if (!quiet) done.textContent = 'Up to date.';
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (!quiet) throw x;
    }
  }
  // Who a key is given to: the fields a purchase asks for, India's or elsewhere's, each required
  // while it applies, so the form is not sent until they are filled in.
  function syncGive() {
    const country = $('g-country').value;
    const india = country === 'IN';
    const gstin = india && $('g-gstin').value.trim() !== '';
    $('g-india').hidden = !india;
    for (const d of document.querySelectorAll('#give .in-india')) d.hidden = !india;
    $('g-state').required = india && !gstin;
    $('g-business').required = gstin;
    $('g-address').required = (country !== '' && !india) || gstin;
  }
  function giveBody() {
    const india = $('g-country').value === 'IN';
    const v = (id) => $(id).value.trim();
    return {
      name: v('g-name'),
      email: v('g-email'),
      country: $('g-country').value,
      state: india ? $('g-state').value : '',
      gstin: india ? v('g-gstin') : '',
      business: india ? v('g-business') : '',
      address: $('g-address').value,
      product: $('g-product').value,
    };
  }
  async function give() {
    const body = giveBody();
    // The details checked first, so a mistake costs no sign-in.
    await api('/dashboard/give', Object.assign({ check: true }, body));
    const j = await api('/dashboard/give', Object.assign(await signature(), body));
    took(j);
    update(j.row);
    render();
    for (const id of ['g-name', 'g-email', 'g-gstin', 'g-business', 'g-address']) $(id).value = '';
    syncGive();
    // Said in a window of its own (the owner, 2026-12-17: "there is no pop-up that the key is
    // generated"), with the key to copy.
    const iv = j.row && j.row.invoice;
    $('gave-to').textContent = 'A Clokrix Pro key for ' + body.name + ':';
    $('gave-key').textContent = j.key;
    $('gave-bill').textContent = 'Its bill' + (iv ? ', ' + iv.number + ' (' + money(0, 'INR') + '),' : '') + ' is on its way to ' + body.email +
      ' with the key, and a copy to you.';
    $('gave-said').textContent = '';
    $('gave').showModal();
    // The list as the checkout has it now, the new key in it.
    refresh(true);
  }
  async function removeKey(k) {
    const o = owner(k);
    if (!confirm('Remove the cancelled key of ' + (o.name || 'no name') + ' (' + masked(k.key) + ') from the list? It is deleted, and cannot be restored.' +
      (k.invoice ? ' Its bill, ' + k.invoice.number + ', is kept with the accounts.' : ''))) return;
    let j;
    try {
      j = await api('/dashboard/remove', Object.assign({}, pass, { lic: k.lic }));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    keys = keys.filter((x) => x.lic !== k.lic);
    shownKeys.delete(k.lic);
    render();
    done.textContent = 'Removed the key of ' + (o.name || 'no name') + '.';
  }
  function csv() {
    const head = ['Status', 'Name', 'Email', 'Phone', 'Given to', 'Key', 'Product', 'Source', 'Amount', 'Currency', 'Bought or given', 'PC', 'PC name',
      'Processor', 'Graphics', 'Windows', 'Clokrix', 'Turned on', 'Moved', 'Last seen', 'Cancelled or refunded', 'Months paid', 'Paid until',
      'Invoice', 'Invoice date', 'Billed to', 'Business', 'Buyer GSTIN', 'Country', 'State', 'Billing address', 'Place of supply', 'Tax treatment',
      'Taxable value', 'CGST', 'SGST', 'IGST', 'Invoice total', 'Credit notes', 'Credit note dates', 'Credited taxable value', 'Credited CGST',
      'Credited SGST', 'Credited IGST', 'Credited total'];
    const bad = '=+-@' + String.fromCharCode(9, 13);
    const q = (v) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (s && bad.includes(s[0])) s = "'" + s;
      return '"' + s.split('"').join('""') + '"';
    };
    // Dates as in India (IST, UTC+5:30), as the invoices and credit notes are dated: in UTC, a sale
    // before 5:30 in the morning took the day before, and on the 1st the month before.
    const iso = (t) => (t ? new Date((t + 19800) * 1000).toISOString().slice(0, 10) : '');
    const lines = [head.map(q).join(',')];
    for (const k of keys.filter(matches)) {
      const b = k.buyer || {};
      const a = k.about || {};
      const iv = k.invoice;
      const bill = (iv && iv.bill) || {};
      const sum = (v) => (iv ? v / 100 : '');
      const cn = k.credits || [];
      const credited = (f) => (cn.length ? cn.reduce((a, c) => a + c[f], 0) / 100 : '');
      lines.push([status(k).label, b.name, b.email, b.phone, k.label, k.key, k.product === 'mac' ? 'Mac' : 'Windows', k.source, k.amount ? k.amount / 100 : '', k.currency, iso(k.issued), k.pc,
        a.name, a.cpu, a.gpu, a.windows, a.app, iso(k.activated), iso(k.moved), iso(k.checked), iso(k.revoked),
        k.sub ? k.sub.months : '', k.sub ? iso(k.sub.until) : '',
        iv && iv.number, iv && iso(iv.issued), bill.name, bill.business, bill.gstin, bill.country, bill.state, bill.address, iv && iv.placeOfSupply,
        iv && iv.treatment, iv && sum(iv.taxable), iv && sum(iv.cgst), iv && sum(iv.sgst), iv && sum(iv.igst), iv && sum(iv.total),
        cn.map((c) => c.number).join(' '), cn.map((c) => iso(c.issued)).join(' '), credited('taxable'), credited('cgst'), credited('sgst'),
        credited('igst'), credited('total')].map(q).join(','));
    }
    save(new Blob([lines.join(String.fromCharCode(13, 10))], { type: 'text/csv' }), 'clokrix-keys-' + iso(Date.now() / 1000) + '.csv');
  }

  // A month's GST figures for the accountant (returns.ts): a few lines here, all of it in the CSV.
  const money2 = (amount, currency) => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount / 100);
    } catch {
      return (amount / 100).toFixed(2) + ' ' + currency;
    }
  };
  const monthLabel = (m) => {
    const [y, n] = m.split('-').map(Number);
    return new Date(Date.UTC(y, n - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  };
  async function gstFor(month) {
    let j;
    try {
      j = await api('/dashboard/gst', Object.assign({}, pass, month ? { month } : {}));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    gstNow = j;
    const sel = $('gst-month');
    sel.replaceChildren();
    for (const m of j.months.includes(j.month) ? j.months : [j.month].concat(j.months)) {
      const o = el('option', null, monthLabel(m));
      o.value = m;
      sel.append(o);
    }
    sel.value = j.month;
    const r = j.returns;
    const sum = $('gst-sum');
    sum.replaceChildren();
    const line = (name, list, f) => sum.append(el('dt', null, name), el('dd', null, list.length ? list.map(f).join('; ') : 'None'));
    const tax = (x) =>
      money2(x.taxable, x.currency) + ' taxable, ' +
      [['IGST', x.igst], ['CGST', x.cgst], ['SGST', x.sgst]].filter((t) => t[1]).map((t) => t[0] + ' ' + money2(t[1], x.currency)).join(', ');
    line('Invoices', r.totals.filter((t) => t.invoices), (t) => t.invoices + ' for ' + money2(t.value, t.currency));
    line('Credit notes', r.totals.filter((t) => t.credits), (t) => t.credits + ' for ' + money2(t.credited, t.currency));
    line('3B, 3.1(a): in India and abroad in rupees', r.outward, tax);
    line('3B, 3.1(b): exports', r.zeroRated, tax);
    if (r.test.invoices || r.test.credits) line('Left out', [r.test], (t) => t.invoices + ' Test-key invoices, ' + t.credits + ' Test-key credit notes');
    if (r.free) line('Given free', [r.free], (n) => n + (n === 1 ? ' bill' : ' bills') + ' for ' + money2(0, 'INR') + ': in 13 only, as their own series (GIV), in no figure');
    if (r.totals.some((t) => t.currency !== 'INR')) {
      sum.append(el('dt', null, 'Dollars'), el('dd', null, 'Dollar figures stay in dollars: GST is paid in rupees, so your accountant converts them at the rate they use.'));
    }
  }
  function gstCsv() {
    if (!gstNow) return;
    const name = 'clokrix-gst-' + gstNow.month + '.csv';
    // A byte-order mark first, so a spreadsheet reads the names and the rupee sign as UTF-8.
    save(new Blob([String.fromCharCode(0xfeff) + gstNow.csv], { type: 'text/csv' }), name);
    done.textContent = 'Saved ' + name + '.';
  }

  // The complaints register (complaints.ts). Times in India's, as the acknowledgement says them.
  const ist = (t) =>
    new Date(t * 1000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' IST';
  /** A day as India has it, as the emails say it. */
  const istDay = (t) => new Date(t * 1000).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
  // A list drawn again, focus put back where it was in it: the same control of the same item, or
  // its first button if that control is gone (its action done).
  function redraw(list, draw) {
    const f = document.activeElement;
    const had = f && list.contains(f) && f.closest('li') ? { n: f.closest('li').dataset.n, t: f.textContent } : null;
    draw();
    const back = had && [...list.children].find((x) => x.dataset.n === had.n);
    const to = back && ([...back.querySelectorAll('button, summary, a')].find((x) => x.textContent === had.t) || back.querySelector('button'));
    if (to) to.focus();
  }
  const open = () => complaints.filter((c) => !c.resolved);
  function register() {
    const n = open().length;
    $('complaints-open').textContent = n ? 'Complaints (' + n + ' open)' : 'Complaints';
    $('c-count').textContent = complaints.length
      ? complaints.length + (complaints.length === 1 ? ' complaint, ' : ' complaints, ') + n + ' open.'
      : 'None recorded.';
    redraw($('c-list'), () => drawRegister($('c-list')));
  }
  function drawRegister(list) {
    for (const li of list.children) {
      const d = li.querySelector('details');
      if (d && d.open) openText.add(li.dataset.n);
      else openText.delete(li.dataset.n);
    }
    list.replaceChildren();
    const now = nowS();
    for (const c of complaints) {
      const li = el('li', 'c-item');
      li.dataset.n = c.number;
      const late = (!c.acked && now > c.ackBy) || (!c.resolved && now > c.resolveBy);
      const state = c.resolved
        ? { label: 'Resolved', tone: 'good' }
        : late
          ? { label: 'Overdue', tone: 'off' }
          : c.acked
            ? { label: 'Acknowledged', tone: '' }
            : { label: 'To acknowledge', tone: 'quiet' };
      const head = el('div', 'c-head');
      head.append(el('span', 'badge ' + state.tone, state.label), el('b', 'mono', c.number));
      li.append(head);
      const who = el('p');
      const mail = el('a', null, c.email);
      mail.href = 'mailto:' + c.email;
      who.append(el('span', null, c.name + ' · '), mail);
      li.append(who, el('p', 'muted', 'Received ' + ist(c.received) + (c.about ? ' · About: ' + c.about : '')));
      const ack = c.acked
        ? el('p', null, 'Acknowledged ' + ist(c.acked) + (c.ackedBy === 'hand' ? ', by your own reply' : ', by email from here'))
        : el('p', now > c.ackBy ? 'late' : null, 'Acknowledge by ' + ist(c.ackBy) + (now > c.ackBy ? ': overdue' : ''));
      const res = c.resolved
        ? el('p', null, 'Resolved ' + ist(c.resolved) + ': ' + c.resolution)
        : el('p', now > c.resolveBy ? 'late' : null, 'Resolve by ' + ist(c.resolveBy) + (now > c.resolveBy ? ': overdue' : ''));
      li.append(ack, res);
      const d = el('details');
      d.append(el('summary', null, 'The complaint, as recorded'), el('p', 'c-text', c.text));
      d.open = openText.has(c.number);
      li.append(d);
      const tools = el('div', 'row-tools');
      const button = (label, f) => {
        const b = el('button', 'quiet', label);
        b.type = 'button';
        b.addEventListener('click', (e) => run(e.target, f, ''));
        tools.append(b);
      };
      if (!c.resolved) {
        button(c.acked ? 'Email it again' : 'Email acknowledgement', () => ackComplaint(c));
        if (!c.acked) button('Mark acknowledged', () => step('hand', c, {}, c.number + ': marked acknowledged, by your own reply.'));
        button('Resolve', async () => {
          const how = prompt('How was ' + c.number + ' resolved? (Kept with it, for you.)', '');
          if (how === null) return;
          await step('resolve', c, { resolution: how }, c.number + ': resolved.');
        });
      } else {
        button('Reopen', () => step('reopen', c, {}, c.number + ': open again.'));
      }
      li.append(tools);
      list.append(li);
    }
  }

  // Withdrawals (withdraw.ts): what to do about each, until it is refunded in Razorpay, which it
  // then shows by itself, or closed. The open ones first, the one due soonest at the top.
  function withdrawn() {
    const n = withdrawals.filter((w) => !w.settled).length;
    $('withdrawals-open').textContent = n ? 'Withdrawals (' + n + ' open)' : 'Withdrawals';
    $('w-count').textContent = withdrawals.length
      ? withdrawals.length + (withdrawals.length === 1 ? ' withdrawal, ' : ' withdrawals, ') + n + ' open.'
      : 'None sent yet.';
    const order = [...withdrawals].sort((a, b) => Number(a.settled) - Number(b.settled) || (a.settled ? b.at - a.at : a.at - b.at));
    redraw($('w-list'), () => $('w-list').replaceChildren(...order.map(withdrawal)));
  }
  function withdrawal(w) {
    const b = w.bought;
    const late = !w.settled && w.standing === 'refund' && nowS() > w.refundBy;
    const state = w.standing === 'refunded'
      ? { label: 'Refunded', tone: 'good' }
      : w.closed
        ? { label: 'Closed', tone: '' }
        : w.standing === 'refund'
          ? late ? { label: 'Refund overdue', tone: 'off' } : { label: 'To refund', tone: 'quiet' }
          : { label: 'To answer', tone: 'quiet' };
    const li = el('li', 'c-item');
    li.dataset.n = w.number;
    const head = el('div', 'c-head');
    head.append(el('span', 'badge ' + state.tone, state.label), el('b', 'mono', w.number));
    const who = el('p');
    const mail = el('a', null, w.email);
    mail.href = 'mailto:' + w.email;
    who.append(el('span', null, w.name + ' · '), mail);
    li.append(head, who, el('p', 'muted', 'Sent ' + ist(w.at) + ' · For ' + (w.purchase.startsWith('CLKX-') ? 'the key ' + masked(w.purchase) : w.purchase)));
    const paid = b && b.amount && b.currency ? money(b.amount, b.currency) : 'the full price';
    const todo = w.standing === 'refunded'
      ? 'Refunded ' + istDay(b.refunded) + '.'
      : w.closed
        ? 'Closed ' + ist(w.closed) + ': ' + w.closing
        : w.standing === 'refund'
          ? 'Refund ' + paid + ' by ' + istDay(w.refundBy) + (late ? ': overdue' : '') + '. Bought ' + istDay(b.paid) + ', withdrawn within its ' + b.days + ' days. In Razorpay, the payment is ' + b.payment + '.'
          : w.standing === 'late'
            ? 'Bought ' + istDay(b.paid) + ', withdrawn after its ' + b.days + ' days. Refund ' + paid + ' (payment ' + b.payment + '), or write to them and close it.'
            : w.standing === 'free'
              ? 'A key given free of charge: nothing was paid for it. Write to them, then close it.'
              : 'No purchase here has that with that email. Look for them in the list of keys below, or in Razorpay, write to them, then close it.';
    li.append(el('p', late ? 'late' : null, todo));
    if (b && !w.settled && !b.known && !b.free) li.append(el('p', null, (b.billed ? 'Its invoice went to ' + b.billed + ', not to that email: ask there whether' : 'It has no invoice to compare that email with: make sure') + ' it is the buyer who sent it, before refunding.'));
    if (b && !w.settled && b.plan) li.append(el('p', null, b.plan.ending ? 'Its monthly plan is cancelled: nothing more is charged.' : 'Its monthly plan still runs: refunding it ends the plan.'));
    li.append(el('p', 'muted', w.mailed ? 'Confirmed to them by email ' + ist(w.mailed) : w.tries ? 'Its confirmation did not go by email: email it from here.' : 'Its confirmation goes by email in a moment.'));
    const tools = el('div', 'row-tools');
    if (b && !w.settled && !b.free)
      tools.append(button('Copy payment id', async () => {
        await navigator.clipboard.writeText(b.payment);
        done.textContent = 'Copied: search for it in Razorpay, under Payments.';
      }, ''));
    tools.append(button(w.mailed ? 'Email confirmation again' : 'Email confirmation', async () => {
      if (w.mailed && !confirm('Email the confirmation of ' + w.number + ' to ' + w.email + ' again?')) return;
      await stepOn('withdrawal/mail', w, {}, w.number + ': confirmation emailed to ' + w.email + '.');
    }, ''));
    if (!w.settled)
      tools.append(button('Close', async () => {
        const how = prompt('How was ' + w.number + ' settled? (Kept with it, for you. A refund made in Razorpay settles it by itself.)', '');
        if (how === null) return;
        await stepOn('withdrawal/close', w, { closing: how }, w.number + ': closed.');
      }, ''));
    else if (w.standing !== 'refunded') tools.append(button('Open again', () => stepOn('withdrawal/reopen', w, {}, w.number + ': open again.'), ''));
    li.append(tools);
    return li;
  }
  const step = (what, c, extra, said) => stepOn('complaint/' + what, c, extra, said);
  /** One thing done to a complaint or a withdrawal, by its number: its list comes back with it. */
  async function stepOn(what, c, extra, said) {
    let j;
    try {
      j = await api('/dashboard/' + what, Object.assign({}, pass, { number: c.number }, extra));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    done.textContent = said;
  }
  async function ackComplaint(c) {
    if (c.acked && !confirm('Email the acknowledgement of ' + c.number + ' to ' + c.email + ' again?')) return;
    await step('ack', c, {}, c.number + ': acknowledgement emailed to ' + c.email + '.');
  }
  /** Now, as a datetime-local field takes it: this device's own time. */
  function localNow() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }
  async function recordComplaint() {
    const at = $('c-received').value;
    const body = {
      name: $('c-name').value,
      email: $('c-email').value.trim(),
      about: $('c-about').value,
      text: $('c-text').value,
      received: at ? Math.floor(new Date(at).getTime() / 1000) : null,
      ack: $('c-ack').checked,
    };
    let j;
    try {
      j = await api('/dashboard/complaint', Object.assign({}, pass, body));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    $('complaint-new').reset();
    $('c-received').value = localNow();
    const mailed =
      j.mailed === 'sent'
        ? ': its acknowledgement is emailed to ' + body.email + '.'
        : j.mailed === 'failed'
          ? ', but its acknowledgement did not go: Resend refused it or could not be reached. Email it from the register.'
          : j.mailed === 'no-mail'
            ? ', but nothing can be emailed: the checkout has no mail key set. Acknowledge it from your own email, then mark it.'
            : '. Acknowledge it within 48 hours.';
    done.textContent = 'Recorded as ' + j.number + mailed;
  }

  // A backup of every record (backup.ts): saved to a file, checked, and restored after a loss.
  /** Counts in words: "3 keys, 2 invoices and 1 withdrawal". */
  const counted = (c) => {
    const parts = [
      [c.keys, 'key', 'keys'], [c.invoices, 'invoice', 'invoices'], [c.credits, 'credit note', 'credit notes'],
      [c.plans, 'monthly plan', 'monthly plans'], [c.complaints, 'complaint', 'complaints'], [c.withdrawals, 'withdrawal', 'withdrawals'],
    ].filter((x) => x[0]).map((x) => x[0] + ' ' + (x[0] === 1 ? x[1] : x[2]));
    return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || '';
  };
  function backupState() {
    const b = backup;
    const due = b.due !== null && nowS() >= b.due;
    const news = counted(b.news);
    $('backup-open').textContent = due ? 'Backup (due)' : 'Backup';
    $('b-last').textContent = b.last
      ? 'Last saved ' + ist(b.last) + '. ' + (news ? 'New since then: ' + news + '.' : 'Nothing is new since then.')
      : news ? 'None saved yet. These records hold ' + news + '.' : 'There is nothing here to save. If records were lost, restore them from your last backup.';
    // An empty file saved after a loss would only push out a good one.
    $('b-save').disabled = !b.last && !news;
    $('b-due').hidden = !due;
    $('b-due-said').textContent = !due ? '' : b.last
      ? 'A backup is due: the last one was saved ' + istDay(b.last) + '. New since then: ' + news + '.'
      : 'No backup of these records has been saved yet. They hold ' + news + '.';
  }
  function openBackup() {
    const b = $('backup');
    b.hidden = false;
    b.scrollIntoView({ block: 'start' });
    $('b-title').focus({ preventScroll: true });
  }
  function forgetFile() {
    backupFile = null;
    $('b-file').value = '';
    $('b-says').replaceChildren();
    $('b-restore').hidden = true;
  }
  async function saveBackup() {
    let j;
    try {
      j = await api('/dashboard/backup', pass);
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    save(new Blob([JSON.stringify(j.file, null, 1)], { type: 'application/json' }), j.name);
    const holds = counted(j.holds);
    done.textContent = 'Saved ' + j.name + (holds ? ', with ' + holds : '') + '. Keep it somewhere private, away from this computer too.';
  }
  /** What a backup file holds, and what of it was missing here: before restoring it, or after. */
  function sayBackup(j, restored) {
    const said = $('b-says');
    const say = (text) => said.append(el('p', null, text));
    said.replaceChildren();
    const holds = counted(j.holds);
    say('Saved ' + ist(j.saved) + (j.site ? ', from ' + j.site : '') + '. ' + (holds ? 'It holds ' + holds + '.' : 'It holds no sales.'));
    const added = counted(j.added) || (j.rows ? j.rows + (j.rows === 1 ? ' smaller record' : ' smaller records') : '');
    say(restored ? (added ? 'Restored: ' + added + '.' : 'Nothing was missing here.')
      : added ? 'Missing here: ' + added + '. Nothing is changed until you restore them.'
      : j.clashes.length ? 'It is whole. Nothing that can be restored is missing here.' : 'It is whole, and everything in it is here: there is nothing to restore.');
    if (j.clashes.length) {
      say((j.clashes.length === 1 ? 'One record in it is left out, as its number is another\u2019s here: ' : j.clashes.length + ' records in it are left out, as their numbers are others\u2019 here: ') +
        j.clashes.slice(0, 10).join(', ') + (j.clashes.length > 10 ? ' and more' : '') + '. Keep the file: it has them.');
    }
    if (!added) return;
    if (!j.since) {
      say('Razorpay could not be asked what came after it was saved: look there for later payments and refunds.');
      return;
    }
    const n = j.since.paid.length;
    if (n) {
      say((n === 1 ? 'One payment came' : n + ' payments came') + ' after it was saved, so ' + (n === 1 ? 'its key is' : 'their keys are') +
        ' not in it. Your copies of the invoice emails have ' + (n === 1 ? 'it' : 'them') + ':');
      const list = el('ul');
      for (const p of j.since.paid.slice(0, 50)) list.append(el('li', null, [p.at ? istDay(p.at) : '', money(p.amount, p.currency), p.email || '', p.id].filter((x) => x).join(' · ')));
      said.append(list);
    }
    const r = j.since.refunded.length;
    if (r) say((r === 1 ? 'One refund came' : r + ' refunds came') + ' after it was saved: ' + (restored ? (r === 1 ? 'its key is off here too.' : 'their keys are off here too.') : (r === 1 ? 'its key goes off here too.' : 'their keys go off here too.')));
  }
  async function checkBackup() {
    const f = $('b-file').files[0];
    backupFile = null;
    $('b-says').replaceChildren();
    $('b-restore').hidden = true;
    if (!f) return;
    let file;
    try {
      file = JSON.parse(await f.text());
    } catch (x) {
      // One cut short does not read as a whole file either.
      throw new Error(said[f.name.startsWith('clokrix-backup') ? 'backup-damaged' : 'backup-not-one']);
    }
    let j;
    try {
      j = await api('/dashboard/backup/check', Object.assign({}, pass, { file }));
    } catch (x) {
      if (x.code === 'pass') signedOut(x.message);
      else if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    took(j);
    sayBackup(j, false);
    if (!j.rows) return;
    backupFile = file;
    $('b-restore').hidden = false;
  }
  async function restoreBackup() {
    const file = backupFile;
    if (!file || !confirm('Restore what is missing here from this backup? Nothing that is here is changed or deleted. Signing in again on this device does it.')) return;
    let j;
    try {
      j = await api('/dashboard/backup/restore', Object.assign(await signature(), { file }));
    } catch (x) {
      if (x.body && x.body.pass) took(x.body);
      throw x;
    }
    forgetFile();
    took(j);
    sayBackup(j, true);
    done.textContent = 'Restored ' + (counted(j.added) || 'what was missing') + '.';
    refresh(true);
  }

  // What was done fades from the foot of the window after a while, longer for more words.
  let doneTimer = 0;
  new MutationObserver(() => {
    clearTimeout(doneTimer);
    const t = done.textContent;
    if (t) doneTimer = setTimeout(() => done.textContent === t && (done.textContent = ''), Math.max(6000, t.length * 70));
  }).observe(done, { childList: true, characterData: true, subtree: true });

  async function run(button, work, cancelled) {
    err.textContent = '';
    done.textContent = '';
    button.disabled = true;
    try {
      await work();
    } catch (x) {
      err.textContent =
        x && x.name === 'NotAllowedError'
          ? (cancelled || 'That did not finish.') + why(x)
          : x && x.name && x.name !== 'Error'
            ? 'That did not work.' + why(x)
            : x.message;
    } finally {
      button.disabled = false;
    }
  }
  const signInCancelled = 'Signing in on this device did not finish: cancelled, timed out, or this device has no passkey for this page.';
  const go = $('go');
  if (go)
    go.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!window.PublicKeyCredential) {
        err.textContent = 'This browser cannot use passkeys.';
        return;
      }
      run(e.target.querySelector('button'), signIn, signInCancelled);
    });
  $('refresh').addEventListener('click', (e) => run(e.target, () => refresh(false), ''));
  $('give-open').addEventListener('click', () => {
    $('give').hidden = !$('give').hidden;
    if ($('give').hidden) return;
    syncGive();
    $('g-name').focus();
  });
  $('g-country').addEventListener('change', syncGive);
  $('g-gstin').addEventListener('input', syncGive);
  $('give').addEventListener('submit', (e) => {
    e.preventDefault();
    run(e.target.querySelector('button[type=submit]'), give, 'No key was given: signing in did not finish.');
  });
  $('gave-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('gave-key').textContent);
      $('gave-said').textContent = 'Copied.';
    } catch (x) {
      $('gave-said').textContent = 'Not copied: select the key and copy it.' + why(x);
    }
  });
  $('gave-close').addEventListener('click', () => $('gave').close());
  // Closed, back to the button that gave it: it was off while the key was given, so the browser
  // keeps nothing to go back to.
  $('gave').addEventListener('close', () => {
    if (!$('give').hidden) $('give').querySelector('button[type=submit]').focus();
  });
  $('csv').addEventListener('click', csv);
  $('gst-open').addEventListener('click', (e) => {
    if (!$('gst').hidden) {
      $('gst').hidden = true;
      return;
    }
    run(e.target, async () => {
      await gstFor(null);
      $('gst').hidden = false;
      $('gst').scrollIntoView({ block: 'start' });
      $('gst-month').focus();
    }, '');
  });
  $('gst-month').addEventListener('change', (e) => run(e.target, () => gstFor(e.target.value), ''));
  $('gst-csv').addEventListener('click', gstCsv);
  $('complaints-open').addEventListener('click', () => {
    const c = $('complaints');
    c.hidden = !c.hidden;
    if (c.hidden) return;
    if (!$('c-received').value) $('c-received').value = localNow();
    c.scrollIntoView({ block: 'start' });
    $('c-name').focus();
  });
  $('withdrawals-open').addEventListener('click', () => {
    const w = $('withdrawals');
    w.hidden = !w.hidden;
    if (w.hidden) return;
    w.scrollIntoView({ block: 'start' });
    $('w-title').focus({ preventScroll: true });
  });
  $('backup-open').addEventListener('click', () => {
    if ($('backup').hidden) openBackup();
    else $('backup').hidden = true;
  });
  $('b-due-open').addEventListener('click', openBackup);
  $('b-save').addEventListener('click', (e) => run(e.target, saveBackup, ''));
  $('b-file').addEventListener('change', (e) => run(e.target, checkBackup, ''));
  $('b-restore').addEventListener('click', (e) => run(e.target, restoreBackup, 'Nothing was restored: signing in did not finish.'));
  $('complaint-new').addEventListener('submit', (e) => {
    e.preventDefault();
    run(e.target.querySelector('button[type=submit]'), recordComplaint, '');
  });
  $('bill-country').addEventListener('change', syncBill);
  $('bill-cancel').addEventListener('click', () => {
    $('bill').hidden = true;
    billing = null;
  });
  $('bill').addEventListener('submit', (e) => {
    e.preventDefault();
    run(e.target.querySelector('button[type=submit]'), makeBill, '');
  });
  $('out').addEventListener('click', () => signedOut(''));
  for (const id of ['q', 'status', 'source']) $(id).addEventListener('input', rows);
  let resized = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resized);
    resized = setTimeout(() => pass && chart(), 150);
  });
  // Up to date while it is looked at: every 4 minutes, which also keeps the pass good, until 30
  // minutes after signing in.
  setInterval(() => {
    if (pass && !document.hidden) refresh(true);
  }, 240000);
</script>`,
  });
}
