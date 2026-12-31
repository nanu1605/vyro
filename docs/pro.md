# Clokrix Free and Pro (2.5)

Clokrix comes in two packages:

- **Free:** the Dashboard (with its layouts and editing), and Settings' own sections:
  Appearance, General, Units, Hidden sensors, Sensor service, Updates and Clokrix Pro.
- **Pro:** everything. That includes Health and alerts, Insights, Gaming, the Benchmark,
  Cooling (fan control), GPU tuning, History, My PC, every part of this PC (Hardware, Storage,
  Network, Displays, Devices, System, Processes, Sensors), desktop widgets, the game overlay,
  profiles and the phone app.

Pro costs **$100, once, for life, on one PC**, and **₹10,000 in India** (including all taxes;
the owner, 2026-11-16, from 2.5.2's checkout). From 3.4 it can also be paid for month by month:
**$5.99 a month**, and **₹199 in India** (The monthly plan, below). Jainav Infotech Private
Limited sells it, and Razorpay takes the payment.

- **Which price:** the checkout shows rupees to a buyer whose connection Cloudflare places in
  India, and dollars to the rest, with a link to pay the other instead (for travellers, VPNs and
  cards that pay only one). The app names the price for the country Windows is set to (2.5.2;
  2.5.0 and 2.5.1 say $100). The website names both.
- **Taxes:** ₹10,000 includes all taxes; GST comes out of it. $100 is the whole price, with
  no tax added. Each sale gets a tax invoice, emailed to the buyer (Tax invoices, below).

## The trial

Every PC is Pro for 7 days from the first start of 2.5 or later. That counts both a new install
and an update from 2.4 or earlier. The top bar shows the days left; the chip opens Settings →
Clokrix Pro.

When the trial ends, Clokrix says so once, and the PC turns Free:

- **Turned off, with their settings kept:**
  - fans go back to the BIOS, and fan control is turned off;
  - the GPU goes back to stock, with tuning and "Apply at start" turned off;
  - desktop widgets and the game overlay are hidden;
  - game watching stops (automatic profiles and frame rates);
  - the phone link closes;
  - alerts stop notifying.
- **In the tray:** Profile, Game overlay and Desktop widgets are greyed out. "Return fans to
  BIOS" and "Return GPU to stock" stay.
- **History** keeps recording, so it is all there once Pro is on.

A Pro view in Free shows what Pro adds, with Buy Pro and Enter a key. The sidebar marks Pro
views with a lock.

## Buying

1. **Monthly or For life** (Settings → Clokrix Pro, or any Pro view; Buy Pro before 3.4) opens
   the checkout in the browser with that choice made. The page link carries a one-time code the
   app made for this purchase.
2. **Pay ₹10,000 or $100 there.** Razorpay's own checkout takes cards and the rest (in rupees,
   also UPI and netbanking, as the Razorpay account allows).
3. **Pro turns on by itself.** While the page is open, the app asks the checkout every 5 seconds
   (for 30 minutes) whether the purchase is paid. Once it is, the app collects the key and turns
   Pro on. Closed the page before paying? Buy Pro opens the same purchase again (2.5.2; before
   it, the button stayed greyed out for those 30 minutes, across restarts too).
4. **The page shows the key.** Keep it: it sets Pro up again after reinstalling Windows, and it
   moves Pro to another PC. The tax invoice comes by email with the key, and Razorpay emails a
   receipt.

Bought from the website rather than the app, the page shows the key, which goes in at Settings →
Clokrix Pro → Already have a key?

## One PC

A key is Pro on one PC at a time:

- **Activation:** the checkout binds the key to the PC and signs an *activation* saying so. The
  app checks it at every start with the public key built into it. Pro works offline from then on.
- **Weekly check:** the app asks again at most once a week, when it is online. It turns Free only
  on a clear answer: the key was moved, freed, cancelled or refunded. A checkout it can't reach
  changes nothing. Nor, from 2026-12-24, does a key the checkout does not know: every key was made
  there, so that is a record lost, not a key gone (Backup, below).
- **Another PC:** entering the key there is refused while it is Pro here.
  - **Free this PC** (Settings → Clokrix Pro) releases the key; then enter it on the other PC.
  - **Move Pro here** is for a PC that is gone, or after Windows was reinstalled (the PC's id
    changes then). It takes the key from the other PC, which turns Free at its next check. It
    works once every 30 days.
- **Refund:** a refunded payment's key stops working (Razorpay's webhook tells the checkout).

## Pro for Mac (3.1)

Clokrix for Mac is a purchase of its own, with its own key (the owner, 2026-12-21: "15000",
then "$180 elsewhere"): **₹15,000 in India** (including all taxes; GST comes out of it as for
Windows: ₹12,711.86 and ₹2,288.14 of GST) and **$180 elsewhere**, once, for life, on one Mac
at a time. Windows' Pro stays ₹10,000 and $100.

- **Buying:** a Mac's Buy Pro opens the checkout with `p=mac`; the page names Clokrix Pro for
  Mac and its price, and the order carries the product. The website's Mac page buys it too.
- **The key knows its product:** the ledger keeps each licence's `product` (`windows` for every
  key sold before 3.1). A Mac's app says `platform: "mac"` when it activates; the checkout
  refuses a key of the other product (`other-product`), and the app says which computer the key
  is for. A Mac's activation is signed with `platform: "mac"`, and the app turns Pro on only
  with its own platform's activation (`edition::PLATFORM`): a Windows activation, which has no
  platform, never turns a Mac Pro, nor a Mac's a PC.
- **One Mac:** as for a PC. The Mac's id is a one-way hash of its hardware UUID
  (`IOPlatformUUID`); what it sends is its name on the network, chip, graphics, and macOS and
  Clokrix versions (privacy page, 21 December 2026).
- **Invoices, bills and credit notes** name the product (`Clokrix Pro for Mac: lifetime licence
  for one Mac`); GST works as for Windows.
- **The dashboard** marks each Mac key, counts each product, and Give a key asks which one.

## The monthly plan (3.4)

The owner, 2026-12-22: "the monthly user has to pay Rs 199 in India and for lifetime they have to
pay 10,000 rupees"; abroad, "$5.99 a month (Recommended)"; for a Mac, "₹299 and $8.99
(Recommended)". Lifetime prices stay as they were, and every lifetime key stays for life.

- **Starting one:** the checkout offers both ways beside each other. The buyer authorises Razorpay
  once; the first month is charged at once, and the key comes as a lifetime one does.
- **What holds it:** the key's activation says until when it is good: the month that was paid for
  and 5 days (`GRACE_DAYS`), in which Razorpay tries a failed charge again once a day for three
  days. After that the PC turns Free, saying so, with its settings and history kept.
- **The next month:** Razorpay charges it and tells the checkout (`subscription.charged`). A monthly
  key asks the checkout daily (a lifetime one weekly) and gets its next activation, so a PC on a
  monthly plan must be online at least once a month. A month paid late turns Pro on again by
  itself: the app goes on asking for 60 days.
- **Each month's tax invoice** is emailed, with the dates it covers.
- **Cancelling:** Settings → Clokrix Pro → Cancel the monthly plan, or `/cancel` on the website with
  the key and the email its invoices go to. Nothing more is charged, and Pro stays on to the end
  of the month that was paid for. From 3.6.1 the top bar counts down what is left on every view,
  in days and, on the last, in hours, as it does the trial.
- **For life after all:** Settings → Clokrix Pro offers the lifetime key while a plan runs. Bought
  there, it takes the monthly key's place and the plan is cancelled; if the checkout cannot be
  reached just then, the app asks again every 10 minutes until it is. A lifetime key typed in
  by hand does not cancel a plan, and the card says so, since that key may be meant for another PC.
- **Refunds:** the first month, asked for within 3 days, or 14 by a buyer in the EU or the UK
  (`refundDays`, `licence/src/rules.ts`). A month refunded ends its plan and turns its key off.
- **The dashboard** shows each monthly key's months paid, when it is charged next and whether it was
  cancelled. **Cancel** there cancels its plan too.
- **An app before 3.4** takes a monthly key, and learns at its weekly check that it has ended.

The checkout offers it only with `MONTHLY` set to `on` in `licence/wrangler.jsonc` (Setting it up,
step 8), and the app shows Monthly only while it does: before Pro, it asks `/plans` at start and
every 12 hours, with nothing about the PC in the request. So the app can be released first, and the
deploy alone opens the plan. Turned off, plans already running go on. Razorpay's plans, one for
each product and currency, are made by the checkout the first time each is needed.

## Keys given, not sold (2.5.5)

The seller can give a key without a sale, for the owner's own PCs or for testers (the owner,
2026-11-26: "build the key page"). Only the owner's own device gives one, once it has checked
them (the owner: "Use some safety and privacy so only i can generate the key in whole jainav
infotech"):

1. **Set up, once:** open `/give` on the website on your PC, type the setup passphrase (the
   GitHub secret `KEY_PAGE_PASSPHRASE`, at least 20 characters) and choose **Set up this device**.
   Windows asks for your fingerprint, face or PIN (Windows Hello) and keeps a passkey for the
   page on this PC. From then on the passphrase gives nothing.
2. **Each key** (from 2026-12-17): on the dashboard (`/dashboard`, The owner's dashboard), choose
   **Give a key**, fill in the billing details of the person it is for, and choose **Give a key
   and email its bill**. Windows checks you again; a window says the key was given, with the key
   to copy and where its bill went (Each key given, its bill, below). The key list has it too.
   `/give` no longer gives keys: it sets up and removes the devices that sign in.
3. **A backup device** (the owner: "A backup device for the key page"): on a device set up,
   choose **Add another device**. That device checks you first, then shows a code. Within 5
   minutes, either:
   - **on the other device itself** (your phone, or another PC): open `/give` there, choose
     **Set up this device with a code**, type the code, and let that device check you. It keeps
     its own passkey: no Bluetooth, nothing between the two;
   - **or from the PC:** choose **Set up the other device**, and in the browser's window pick a
     password manager that syncs (Google Password Manager, 1Password, Bitwarden), a security
     key, or your phone by its QR code (with Bluetooth on in both); not the PC's own Windows
     Hello, which is set up already.

   Either device can then sign in, so a PC reset or a lost PC keeps nobody out. Up to 5
   devices; an added one can add more. A code is good once; a step that does not finish says
   which it was, with the browser's reason, and can be tried again.
4. **Removing a device** (the owner, 2026-11-27: "build the remove device option"): on a device
   set up, choose **Devices set up here**. That device checks you, then lists each device with
   when it was set up and last signed in, named by the system and browser it was set up from
   ("Windows, Edge", "Android, Chrome"; one made from the browser's window: "A phone, by its QR
   code" or "A security key"). **Remove** takes one off: it can no longer sign in here, and the
   browser, where it can, stops offering its passkey. Within 5 minutes of that sign-in. Any
   device can remove another, or itself, but not the last one that signs in here. A device set
   up before names were kept is named at its next sign-in on itself.

Anyone else who opens the page sees only its devices, which they cannot change: their device has
no passkey for it. The passphrase in GitHub sets up a device only while none is set up; more are
added only from one set up. A device lost or in the wrong hands: remove it from another (step
4). To start again (every device lost, one in the wrong hands that removed the others first, or
a passphrase someone may have seen), change `KEY_PAGE_PASSPHRASE` and deploy: the page then
asks to be set up again, and every old device gives nothing more.

Nothing about the owner is kept or sent: the passkey's name is "Clokrix Pro keys" and its user
id is random. The checkout keeps its public key, when it was set up and last signed in, and its
device's name in the fixed words above (nothing else of the browser's User-Agent). A given key
works as a bought one: one PC at a time, Move Pro here, and on Live keys too. It has no order,
payment or receipt: the checkout records it as given. After 20 wrong setup passphrases in an
hour, setup takes none, the right one too, until the oldest is an hour old.

**Each key given, its bill** (the owner's accountant, 2026-12-17: a different series is fine,
but there must be a bill, priced ₹0, saying the key was given free):

- **Who it is for:** every billing detail a purchase asks for: name, email, country, the state
  in India, the address abroad or with a GSTIN, and a business's name and GSTIN if it has one.
  The dashboard sends none until they are filled in, and checks them before Windows asks for you,
  so a mistake costs no sign-in. No key is given without the seller's GSTIN.
- **The bill:** in its own series, `GIV/26-27/00001`, each financial year from 1: SAC 998313,
  priced ₹0, its tax at ₹0 (CGST and SGST in Madhya Pradesh, IGST elsewhere, as an invoice's),
  titled "Bill: free of charge" and saying, under the title and at its foot, that the key was
  given free of charge and nothing is due. No Razorpay lines.
- **Emailed** to them with the key, a copy to the seller, as an invoice is (retried the same
  way); the dashboard's row shows it, with **Bill** and **Email bill**.
- **GST for a month:** in table 13 alone, as their own series under Invoices for outward supply,
  and in no figure; the CSV and the card say how many.
- **Removing one:** a given key the owner cancelled has **Remove**, which deletes it from the
  list (and its PC's details); its bill, if it has one, stays with the accounts. Sold keys are
  never removed.

Keys given before 2026-12-17 have no bill. The owner's four were discarded: three cancelled,
and the one on their own PC to be cancelled once its new key is in (Pro does not switch off
between).

What the page cannot stop: someone who controls the company's GitHub or Cloudflare account can
change what is deployed. Keep both to yourself, with two-factor sign-in.

## Tax invoices (GST)

The owner, 2026-12-11: "Urgent: GST: 23AAHCJ6800H1ZS, SAC code: 998313, invoice format and
export treatment make them ASAP. When the purchase is made the mail should be sent to the buyer
with the attach invoice."

**What the buyer gives.** Before Pay, the checkout asks the name (as since 2.6), the email the
invoice and key go to, the country (the connection's first), and:

- **in India:** the state, and only in rupees (a billing country of India on the dollar page
  says "In India, Clokrix Pro is ₹10,000, GST included: pay in rupees", and Pay waits). The
  address is optional. A business registered for GST can give its GSTIN (checked, its check
  character too), its legal name and its address: the invoice is then made out to it, and the
  place of supply is the GSTIN's state;
- **elsewhere:** the address, which an export invoice must show.

**The tax**, always taken out of the price, never added (`licence/src/gst.ts`):

| The buyer | Paid in | The invoice | Tax in the price |
| --- | --- | --- | --- |
| In Madhya Pradesh, the seller's state | rupees | Tax invoice | CGST 9% + SGST 9% |
| Elsewhere in India | rupees | Tax invoice, place of supply their state | IGST 18% |
| Outside India | dollars | Export of services, with a Letter of Undertaking for that year | none (IGST 0%) |
| Outside India | dollars | Export of services, without one | IGST 18% (refundable) |
| Outside India | rupees | Not an export: not paid in foreign exchange | IGST 18% |

So ₹10,000 is ₹8,474.58 and ₹1,525.42 of GST; $100 is $100 under a Letter of Undertaking, else
$84.75 and $15.25 of IGST. The Letter of Undertaking is the Worker's `GST_LUT`, as
`<financial year>:<ARN>`: it counts only in that financial year, so a new year's exports pay
IGST until the new one is set. The company has none for now (the owner, 2026-12-14: "No Letter
of Undertaking ARN."), so every export pays IGST 18% out of the $100.

**The invoice** is one A4 PDF:

- **Who:** the seller's name, address, GSTIN and state, its CIN, email, phone and website (from
  2026-12-16; documents issued before are shown as issued, and a credit note against one takes
  the CIN, phone and website from the seller then); the buyer as given.
- **Its number and dates:** CLX/26-27/00001, in order through each financial year (April to
  March, in India's time), starting at 1 again each April; at most 16 characters, as GST's rules
  allow. Its date, the place of supply, reverse charge No, and Razorpay's payment and order.
- **The sale:** one line, "Clokrix Pro: lifetime licence for one PC", SAC 998313, quantity 1; the
  taxable value, each tax with its rate, the total, the amount and the tax in words, and "Paid
  in full".
- **For an export:** "Supply meant for export under bond or letter of undertaking without payment
  of integrated tax" (with the ARN), or "… on payment of integrated tax", and the country of
  destination.
- **Its foot:** "This is a computer-generated invoice" and the seller's name for the authorised
  signatory.

Payments under Razorpay's Test keys get their own series (TEST/26-27/00001), headed "Test
payment: not a tax invoice", so the owner can try it all before Live.

**The email**, from Resend (`licence/src/mail.ts`), seconds after the payment: thanks, the PDF
attached, and the key with how to enter it, centred on a card under Clokrix's moving logo (a GIF
the checkout serves at `/mail/clokrix-1.gif` on the website, made from the logo by
`scripts/mail-logo.mjs`; without `CLOKRIX_SITE_HOST`, the emails go without it). Credit notes and
complaints' acknowledgements look the same. The seller gets a copy (`CLOKRIX_CONTACT_EMAIL`, which
the buyer's reply goes to). A failed send is tried again 5 more times, the last about 16 hours
later; after that, or for any invoice, the dashboard's **Email invoice** sends it again. The page
with the key says where the invoice is going.

**A refund** (Razorpay's word of it, `refund.processed`) turns the key off, as before, and makes a
credit note against the sale's invoice (GST's section 34), emailed to the buyer the same way,
without the key:

- numbered CRN/26-27/00001 in a series of its own (TCRN/… under Test keys);
- naming the invoice and its date, Razorpay's refund and payment, and the buyer as invoiced;
- the amount refunded, its tax split as the invoice's was (CGST and SGST, or IGST, at the same
  rates), "Total credited", and in words;
- one for each refund, a part refund too, never more in all than the invoice's total.

A sale without an invoice gets none.

**On the dashboard:** each sold key shows its invoice number and whether it was emailed, with
**Invoice** (its PDF) and **Email invoice**; and each credit note, with **Credit note** and
**Email credit note** for the latest. Export CSV adds each invoice's number, date, buyer, GSTIN,
country, state, address, place of supply, treatment, taxable value, CGST, SGST, IGST and total,
and its credit notes' numbers, dates and credited taxable value, CGST, SGST, IGST and total, for
GST's returns. Its dates are in India's time, as the documents are dated.

**GST for a month** (the dashboard's toolbar), for the owner's accountant: a month's invoices and
credit notes, by India's date, grouped as GSTR-1 and GSTR-3B ask (`licence/src/returns.ts`). On
the page: the month's invoices and credit notes, and GSTR-3B's 3.1(a) and 3.1(b). **Download for
the accountant (CSV)** gives one file with each table under its heading:

| Table | What is in it |
| --- | --- |
| GSTR-1 4A, B2B | Each invoice to a GSTIN |
| GSTR-1 5, B2C (Large) | Each inter-state invoice to a buyer without a GSTIN over ₹1,00,000 (none at Clokrix Pro's price) |
| GSTR-1 6A, exports | Each export: WPAY with IGST paid (no Letter of Undertaking), WOPAY under one |
| GSTR-1 7, B2C (Others) | The rest, by place of supply (96, Other Countries, for rupees from abroad), net of the month's credit notes against them |
| GSTR-1 9B, CDNR and CDNUR | Each credit note to a GSTIN, and against an export or a B2C (Large) invoice, with its invoice |
| GSTR-1 12, HSN/SAC | SAC 998313, B2B and B2C, net of credit notes |
| GSTR-1 13, documents | Each series' first and last number in the month, none cancelled |
| GSTR-3B 3.1(a), 3.1(b), 3.2 | Taxable supplies, exports, and inter-state supplies to buyers without a GSTIN by place of supply, net of credit notes |

A credit note counts in the month it is issued. Every figure stays in its document's currency:
GST is paid in rupees, and Razorpay gives no rupee figure for a dollar payment, so the
accountant converts dollar rows at the rate they use for each document's date (the owner,
2026-12-15, chose to keep dollars). Test keys' documents are left out, and counted. It is not a
file the GST portal takes: the accountant enters it, or makes the portal's file from it.

**A key sold before invoices** has none until the owner makes one: **Make invoice** on its row
opens a form for the buyer's billing details, the name and email filled in from Razorpay. The
invoice is the next in the series, dated that day, with "Paid on" the sale's date, in what was
paid (dollars from a buyer in India too), and emailed with the key. It is not offered for a key
given, refunded, or with an invoice already. A refund of it after that makes a credit note.

**What it does not do yet:**

- A key refunded before it had an invoice gets neither.
- No e-invoice (IRN), which GST asks of a seller only above ₹5 crore a year.
- The PDF uses the viewer's Helvetica, so a name in another script (Devanagari, say) shows as
  "?"; the email shows it as typed.

The owner's accountant approved SAC 998313 (2026-12-15). This is not legal advice: the
accountant checks the rate and the rules above.

## The owner's dashboard (2.6)

The owner, 2026-11-27: "Make an admin panel dashboard where i can see keys which are currently in
use and also including the system the key is in use and names of the person who owns that key. I
need a full dashboard."

At `/dashboard` on the website, signed in with a device set up on the key page (above). Before
the sign-in it shows only Sign in. After it:

- **In use now**: keys on a PC that checked in within 8 days (the app checks weekly); then keys
  bought, the money taken in each currency (refunds left out), given, quiet (on a PC not seen in
  8 days), not turned on yet, cancelled and refunded.
- **Keys sold each month**, the last 12 months.
- **Every key**, searchable and filtered by status and source: its owner (the buyer's name from
  checkout, email and phone, read from Razorpay as the dashboard opens and never kept by the
  website; or who a given key was given to), the key (hidden until Show, or copied), the price
  and date, the PC (its name, processor, graphics card, Windows and Clokrix versions, which the
  app sends since 2.6; a short code of the PC's hash before that), when it was turned on or
  moved, and when its PC last checked in.
- **Cancel** turns a key off: its PC turns Free at its next weekly check-in, and the app says
  the key was cancelled. Cancelling refunds nothing; refunds are made in Razorpay, which then
  turns the key off by itself, for good, and drops its PC's details. **Restore** turns on again
  a key the owner cancelled, never one refunded. **Free from its PC** takes a key off its PC, so
  it can be entered on any other without waiting for a move. **Name** sets who a key was given
  to.
- **Give a key**, with its bill (Keys given, above), said in a window with the key to copy;
  **Remove** for a given key cancelled; **Export CSV** of the keys shown; **GST for a month**
  (Tax invoices, above).
- **Complaints** (2026-12-16): the register the website's terms promise. Each complaint recorded
  (who, their email, what it is about, when it came in, the complaint as received) gets a ticket,
  `GRV/26-27/00001`, each financial year from 1. Its acknowledgement, emailed from here through
  Resend (with a copy to the seller, who gets the replies), gives the number and the complaint
  as recorded; one sent from the owner's own email is marked instead. Each shows when it is due:
  acknowledged within 48 hours, resolved within a month (the same day of the next month, in
  India). Resolving it keeps how, in the owner's words; it can be opened again. A complaint is
  deleted three years after it is resolved, as the privacy page says. The toolbar's button counts
  the open ones.
- **Withdrawals** (2026-12-24): what buyers sent with the form at `/withdraw` (The website, below),
  the one due soonest at the top. Each says what to do:
  - **To refund:** it was sent within its days. Refund the payment it names in full, in Razorpay,
    by the day shown: 14 days after it was sent. The rest follows by itself: the key off, the
    credit note emailed, and Refunded here.
  - **To answer:** it was sent after its days, names a key given free, or names no purchase known
    here (an invoice's number counts only with the email that invoice went to). Write to them, then
    **Close** it, saying how it was settled.
  - When the email given is not the one the invoice went to, it shows that one: ask there whether
    the buyer sent it, before refunding. The page and the confirmation say so too, and promise
    nothing before that, since a key can be shared.
  - Its confirmation can be emailed again. One is deleted three years after it is settled, as the
    privacy page says.
- **Backup** (2026-12-24): every record in one file, and back again after a loss (Backup, below).

What was done, or went wrong, shows at the foot of the window: done fades after a few seconds,
an error stays until the next action.

A sign-in keeps the dashboard open for 30 minutes at most, each action within 5 minutes of the
one before (it refreshes itself every 4 minutes while it is looked at). A device removed on the
key page signs the dashboard out at its next action.

## Backup (2026-12-24)

The keys, invoices and plans are kept in one place: the checkout's database, in the company's
Cloudflare account. The owner, 2026-12-24: "Release, then backup".

**Save one about once a month:** on the dashboard, Backup → **Save a backup**. The browser saves
`clokrix-backup-<date>.json`.

- **In it:** every order, key, invoice, credit note, monthly plan and its months, complaint and
  withdrawal, each row as the database has it, and a SHA-256 of them all. Not the devices that sign
  in, so one that was removed never comes back from an old file.
- **Keep it** somewhere private, away from the computer it was saved on too: it has the buyers'
  details and their keys. Keep the newest two and delete the older ones, as the privacy page says.
- **The reminder:** 30 days after the last one (or, before the first, after the first sale), the
  dashboard says a backup is due and an email goes to the contact address, with what is new since
  and no buyer's name. The email comes once every 30 days until a backup is saved, and not while
  nothing is new.
- **To check one,** choose its file on the same card. It says whether the file is whole and whether
  anything in it is missing from the database. Checking changes nothing.

**After a loss:**

1. **Sell nothing until the records are back.** The PCs with Pro keep it meanwhile (One PC, above).
   To close the checkout, delete the Worker's secret `RAZORPAY_KEY_ID` in Cloudflare; the next
   deploy sets it again.
2. **If the database is still there but wrong,** Cloudflare can put it back as it was at any minute
   of the last 30 days (Durable Objects' point-in-time recovery). It needs a few lines of code, so
   ask for it first: it loses less than a file does.
3. **If it is gone,** deploy the checkout (Setting it up, step 5) with the same
   `LICENCE_SIGNING_KEY` as before. The apps take activations signed by that key only.
4. **Set this device up again** at `/give`, with the setup passphrase.
5. **Restore:** on the dashboard, Backup → choose the newest file → **Restore what is missing**,
   which asks for a sign-in. It adds the rows that are missing and changes or deletes nothing that
   is there. Nothing restored is emailed again.
6. **What came after the file was saved:** the card lists the payments Razorpay had since then.
   Their keys and invoices are in the seller's copies of the emails. A refund made since turns its
   key off here too. A monthly plan charged since is found out from Razorpay when its key next
   checks in.

After a restore the invoices' numbers go on past the ones already sent: as many are skipped as
Razorpay had payments since the backup, or 100 if it could not be asked; credit notes the same, by
its refunds. Bills for keys given, complaints and withdrawals skip 10. So no number is given twice.
A number taken by a new sale before the restore stays that sale's, and the card names it: the old
one's invoice is then only in the file.

A backup holds no secret. Two private keys are kept elsewhere, and neither GitHub nor Cloudflare
ever shows one again:

- **The updater's** (CONTRIBUTING.md, Releasing) is only in GitHub's secrets, so its file and its
  password are to be kept in a password manager too. Lost in both places, installed copies can
  never update again.
- **`LICENCE_SIGNING_KEY`** is in GitHub's secrets and in the Worker's, so the loss of one leaves
  the other at work. Lost in both, an update repairs it: a new pair, and an app that takes
  activations signed by either, so no PC loses Pro. That update needs the updater's key.

One file is made while the database is under 20 MB, some thousands of sales. Past that the dashboard
says so instead of saving part of it.

## What is sent, and to whom

**To the checkout** (Clokrix's own Cloudflare Worker, `licence/`):

- the purchase's one-time code;
- the key;
- the PC's id: a SHA-256 hash of Windows' installation id (`MachineGuid`) with a Clokrix salt,
  never the id itself;
- since 2.6, what the owner's dashboard shows of that PC: its name as Windows shows it, its
  processor and graphics card, and its Windows and Clokrix versions.

It is asked at most weekly whether the key is still good; on a monthly plan daily, and every 6 hours
once a month is over, until the next is paid.

The checkout keeps orders, keys, the price paid, the PC each key is on and what the app said of
it, and when that PC last checked in. Since invoices, it also keeps each sale's tax invoice: the
buyer's name, email and billing details, as Indian law has a seller keep its accounts. An order
never paid forgets its billing details after 7 days. A withdrawal sent on the website is kept as it
was sent (a name, the purchase, an email, and when). It keeps nothing else about the buyer.

**To Razorpay:** the buyer's name, typed on the checkout page before Pay (2.6), kept with the
order; and what the buyer types into Razorpay's own window. Razorpay keeps both under Jainav
Infotech Private Limited's account. The dashboard reads them from Razorpay when it opens; the
checkout keeps none of them.

**To Resend:** each invoice's email (its address, the PDF and the key), and the confirmation of
each withdrawal and complaint, which Resend sends from the website's domain. The reminder to save a
backup goes to the seller only, and names no buyer.

**From the website:** the emails' logo, which the reader's email app fetches (often through its
own image proxy): the same picture for everyone, with nothing in its address to tell who opened
which email; the checkout keeps no request logs.

Nothing else is sent.

## The website

The checkout also serves Clokrix's website, all naming Jainav Infotech Private Limited:

- `/`: what Clokrix is, Free and Pro, the price, the trial, Download and Buy Pro;
- `/terms`, `/privacy`, `/refunds` (a full refund within 3 days, on request; the owner,
  2026-12-22; 14 days in the EU and the UK, and for purchases before 23 December 2026),
  `/delivery` and `/contact` (the contact variables above); the terms, refunds, privacy and contact
  pages name the company (its CIN, registered office, email, phone and hours) and its Grievance
  Officer, who answers complaints (The owner's dashboard: Complaints);
- `/buy`: the payment page, with the same links at its foot;
- `/withdraw` (2026-12-24), called "Withdraw from contract here": at the foot of every page, a
  button on `/refunds`, and in each invoice's email with the invoice filled in. A form of three
  fields (the purchase, by its invoice number, payment id or key; a name; an email) and "Confirm
  withdrawal". What was sent is kept with the time, shown back and emailed at once, saying what
  happens next. The purchase's days decide that: 3, to the end of the third day after buying, in
  India's time; or 14 in the EU and the UK, to the end of the last one wherever the buyer is. A
  monthly plan stops being charged from then on, when the email is the one its invoices go to. The
  owner makes the refund (The owner's dashboard: Withdrawals). So that the form cannot email
  strangers without end:
  - 10 a day at most are confirmed by email to an address no invoice of the purchase went to; the
    owner can email more from the dashboard;
  - none past 100 a day that names no purchase known here is taken: the page then gives the
    seller's own email;
  - one purchase has 5 a day at most.

With `CLOKRIX_SITE_HOST` set, these pages are served only there: asked for on the workers.dev
address (which 2.5.0's Buy Pro opens), they send the browser to the website, the app's code
kept. The app's own requests and Razorpay's webhook work on either address. From 2.5.1,
`CLOKRIX_LICENCE_URL` is the website, so Buy Pro opens it directly and the app's requests go
there; 2.5.0 keeps using the workers.dev address, which must stay.

The policy pages were rewritten on 2026-12-16 from the owner's review, and say only what the
checkout and the app do. Each shows the date it last changed and lists its earlier versions,
served word for word at `/terms/v1` and so on with when each applied, since the terms of the day
of a purchase apply to it. To change one: set its date in `UPDATED` (`licence/src/site.ts`) to the
day it is deployed, and add the version it replaces to `licence/src/earlier.ts`, rendered from the
code before the change with the seller's details as placeholders (that file says how).

## The code

The code was public under MIT or Apache-2.0 until 2026-11-20, when the owner made the repository
private. It has been public again since 2026-11-26 (the owner: "for sometime i have made vyro repo
public until the quota is reset"), and the owner will make it private later (2026-12-24). Copies
published while it is public stay under those licences.

A build without the checkout's settings is Pro: forks, local builds and CI builds before the
settings are set. The official builds carry them. A copy of the code takes another name and logo
(README → License).

## Setting it up (the owner)

Nothing here works until these are done; the Release workflow refuses to publish without the
last two variables.

1. **Razorpay** (Dashboard → Account & Settings):
   - **International payments:** turn them on, to charge US dollars.
   - **API keys:** start in Test mode, then make the Live keys. Each is a key id and a key
     secret.
   - **Webhooks:** add one to `<checkout>/razorpay/webhook`, with a secret of your choosing, for
     the events `payment.captured`, `order.paid` and `refund.processed`, and for the monthly plan
     every `subscription.` event (step 8).
2. **The website:** Razorpay gives Live keys only after checking it, and takes live payments
   only from its domain. The checkout serves it (see The website below), so it needs only an
   address and the contact details:
   - **The domain:** the company's domain in the same Cloudflare account as the relay (Cloudflare
     → Add a domain). The website goes on a host of it, such as `clokrix.<company domain>`.
   - **The variables** (GitHub → Settings → Secrets and variables → Actions → Variables):
     `CLOKRIX_SITE_HOST` (the host alone, such as `clokrix.example.com`),
     `CLOKRIX_CONTACT_EMAIL`, `CLOKRIX_CONTACT_PHONE`, `CLOKRIX_CONTACT_ADDRESS` (the
     registered address, in lines) and `CLOKRIX_GRIEVANCE_OFFICER` (`<name>, <title>`, whom the
     policy pages name; 2026-12-16). They go on a public website, as Razorpay asks; with the
     host set, the deploy refuses to run without any of them. The company's CIN and hours are
     vars in `licence/wrangler.jsonc`, next to its GSTIN.
   - **Deploy** (step 5). The run's summary lists the website's pages. If the deploy is refused on
     the domain, give the Cloudflare token (`CLOUDFLARE_API_TOKEN`) the Zone permissions Workers
     Routes: Edit and DNS: Edit for that domain, and run it again.
   - **In Razorpay:** give `https://<host>` as the business website, with its pages' addresses
     when asked: `/terms`, `/privacy`, `/refunds`, `/delivery` and `/contact`.
3. **The signing keys:** `node scripts/licence-keygen.mjs` prints a pair.
   - The private half goes into the GitHub secret `LICENCE_SIGNING_KEY`, and nowhere else. The
     deploy (step 5) puts it in the Worker's secrets.
   - The public half goes into the variable `CLOKRIX_LICENCE_PUBKEY`.
   - Make it once: a new pair turns off every activation signed with the old one.
4. **GitHub** (Settings → Secrets and variables → Actions):
   - secrets `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` and
     `LICENCE_SIGNING_KEY` (the Cloudflare secrets are the relay's);
   - optional (2.5.5): the secret `KEY_PAGE_PASSPHRASE`, the key page's setup passphrase (Keys
     given, not sold).
5. **Deploy:** Actions → Licence → Run workflow, on your go. It tests the checkout, checks that
   the signing key matches `CLOKRIX_LICENCE_PUBKEY`, deploys it, sets its secrets and prints its
   address. Set the variable `CLOKRIX_LICENCE_URL` to that address, or, once the website is up,
   to the website, `https://<host>` (as from 2.5.1). It must start with `https://`: a build
   stops on an address without it. From 2.5.2 the deploy also makes the R2 bucket
   `clokrix-downloads`, from which the website gives Clokrix's installers and updates
   (CONTRIBUTING.md → Releasing): turn R2 on in the Cloudflare dashboard (R2 Object Storage)
   before that deploy.
6. **Try it in Test mode:** a CI test build carries both variables once they are set, so its
   trial runs as a release's will. Buy with one of Razorpay's test cards and check:
   - Pro turns on by itself;
   - the key is refused on a second PC;
   - Move Pro here works there, and the first PC turns Free at its next check.

   Then, once Razorpay has checked the website and given them, go live: in Razorpay's Live
   mode, add the webhook again (webhooks are kept per mode; same address and events, a new
   secret), switch the three Razorpay secrets to the Live key id, key secret and that webhook
   secret, and deploy again. From then on, keys bought under Test keys (with Razorpay's
   public test cards, the owner's own test included) no longer turn Pro on: a PC on one turns
   Free at its next check, and 2.5.0 says the key's payment was refunded.
7. **Tax invoices by email** (Tax invoices, above). The GSTIN is in `licence/wrangler.jsonc`.
   - **Resend** (resend.com): make an account, then Domains → Add domain: the website's host
     (`CLOKRIX_SITE_HOST`). Add the DNS records it shows in Cloudflare (Resend can add them
     itself when you sign in to Cloudflare there), and wait until it says Verified.
   - **Its API key:** API Keys → Create (sending access is enough). In Cloudflare → Workers &
     Pages → `clokrix-licence` → Settings → Variables and Secrets → Add, type **Secret**, name
     `MAIL_API_KEY`, the key as its value. A secret set there stays through every deploy.
     Invoices and credit notes made before the key was set are emailed at the checkout's next
     start with it (setting the secret, or a deploy, starts it again), whatever their age.
   - Invoices then come from `Clokrix <billing@<host>>`. For another address on a domain
     verified in Resend, add the secret `MAIL_FROM` the same way, such as `Clokrix
     <billing@example.com>`.
   - **Exports without IGST:** file a Letter of Undertaking for the financial year (GST portal →
     Services → User Services → Furnish Letter of Undertaking), then put its ARN in
     `licence/wrangler.jsonc` as `"GST_LUT": "2026-27:<ARN>"`, and deploy. Do it again each
     April.
   - **Try it** under Test keys: buy with a test card, and the TEST invoice comes to the email
     given, with a copy to the contact email.
8. **The monthly plan** (above), before `MONTHLY` is turned on:
   - **In Razorpay, in Live mode:** Subscriptions opens in the menu (if it asks for activation, ask
     for it there). For the price in dollars, ask Razorpay's support to confirm that foreign cards
     may be charged monthly on this account.
   - **The webhook:** edit the Live one and tick every event that starts with `subscription.`.
   - **Then deploy** with `"MONTHLY": "on"` in `licence/wrangler.jsonc`, on your go. Clokrix 3.4 and
     later show Monthly within 12 hours, or at their next start.
   - **Try it** with a purchase of your own: buy a month at ₹199, see the invoice's email, cancel it
     in Clokrix, see the subscription cancelled in Razorpay, then refund the payment there. The PC
     turns Free at its next check.
9. **Release:** on "release" and its version, as before.

The checkout's code and tests are in `licence/`. CI runs its tests with Razorpay played by a
local stand-in, and `licence.yml` deploys it.
