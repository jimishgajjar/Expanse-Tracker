/* Landing: a sample month drawn as the app's own money map, then each promise beside the real thing. */

import Link from "next/link";
import { cn } from "@/lib/utils";
import { getVisitorMoney } from "@/lib/visitor-currency";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMark } from "@/components/brand-mark";
import { CardFace } from "@/components/card-face";
import { MoneyStream, band } from "@/components/money-stream";
import { makeFormatters } from "@/lib/format";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring";
const onDeep = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand-deep-foreground";
const title = "font-display text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.035em] text-balance";
const tile = "flex min-w-0 flex-col justify-between gap-10 rounded-[28px] p-6 sm:p-8";

const STEPS = [
  ["Add your accounts", "Bank, cash, savings and credit cards, each with what is in it or owed on it today. No bank login, and nothing is connected."],
  ["Write things down as they happen", "Type an entry, or a sentence such as “40 groceries yesterday”. Import a statement file when you would sooner not type."],
  ["Read the month", "See what came in, what went out, what is safe to spend before payday, and which card bill is due next."],
];

const QUESTIONS = [
  ["Does it connect to my bank?", "No. You type entries in or import a statement file you downloaded yourself. There is no bank password to give us."],
  ["Can my partner use it with me?", "Yes. Invite them to the household tracker and you both see the same book. Each of you can also keep a private tracker."],
  ["Which countries and currencies does it work in?", "Any. Choose your country, currency and time zone in Settings. Bank suggestions are available for Canada, the United States, India, the United Kingdom and Australia so far; everywhere else you type your bank's name."],
  ["How are credit cards handled?", "A purchase counts as spending on the day you make it. Paying the bill is recorded as a transfer, so the same money is never counted twice."],
  ["Can I get my records out?", "Yes. Export everything to an Excel workbook whenever you like, and delete your account and its data from Settings."],
  ["Is there a phone app?", "The website works on a phone and can be installed to your home screen. A separate phone app is in development."],
];

/** Server-rendered marketing page: no client JavaScript beyond the theme toggle. */
export async function Landing() {
  const { format: exact, sample } = await getVisitorMoney();
  // Every sample is a whole amount, so the cents only take room.
  const format = (n: number) => exact(n).replace(/[.,]00$/, "");
  const [salary, rent, groceries, utilities] = sample;
  const saved = Math.round(salary * 0.15);
  const minus = (n: number) => `−${format(n)}`;

  // Figures for the examples below, in the visitor's own currency.
  const cardOwed = groceries + utilities;
  const cardLimit = Math.round((salary * 0.8) / 100) * 100;
  const everyday = Math.round(salary * 0.42);
  const safe = everyday - utilities - cardOwed;
  const parts = [
    { label: "Safe to spend", amount: safe, tone: "bg-brand" },
    { label: "Bills due before payday", amount: utilities, tone: "bg-foreground/60" },
    { label: "Owed on cards", amount: cardOwed, tone: "bg-foreground/25" },
  ];
  // One amount, written the way four countries write money.
  const written = ([["India", "₹", "en-IN", "INR"], ["France", "€", "fr-FR", "EUR"], ["Canada", "C$", "en-CA", "CAD"], ["Japan", "¥", "ja-JP", "JPY"]] as const)
    .map(([country, symbol, locale, code]) => ({ country, code, text: makeFormatters(symbol, locale, code).money(1234567.89) }));

  return (
    <div className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <a href="#landing-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">
        Skip to content
      </a>

      <div className="m-2 overflow-hidden rounded-[28px] bg-brand-deep text-brand-deep-foreground sm:m-4">
        <header>
          <nav aria-label="Main navigation" className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 lg:h-22">
            <Link href="/" className={cn("flex min-h-11 items-center gap-2.5 rounded-sm transition-opacity hover:opacity-90", onDeep)}>
              <BrandMark className="size-8" />
              <span className="font-display text-lg font-semibold tracking-[-0.01em] whitespace-nowrap max-[359px]:hidden">Expense Tracker</span>
            </Link>
            <div className="flex items-center gap-1 [&_button]:size-11 [&_button]:text-brand-deep-foreground [&_button]:hover:bg-white/10">
              {[["#how", "How it works"], ["#privacy", "Privacy"], ["#questions", "Questions"]].map(([href, label]) => (
                <a key={href} href={href} className={cn("hidden rounded-full px-4 py-2 text-[15px] text-brand-deep-foreground/85 transition-colors duration-150 hover:bg-white/10 hover:text-brand-deep-foreground md:inline-block", onDeep)}>{label}</a>
              ))}
              <ThemeToggle />
              <Link href="/login" className={cn("inline-flex min-h-11 items-center rounded-full px-3 text-[15px] font-medium whitespace-nowrap transition-colors duration-150 hover:bg-white/10 sm:px-4", onDeep)}>Sign in</Link>
            </div>
          </nav>
        </header>

        <main id="landing-content">
          <section className="pt-8 pb-10 sm:pt-12 lg:pb-14">
            <div className="mx-auto grid max-w-7xl gap-7 px-4 sm:px-8 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-16">
              <h1 className="font-display text-[clamp(2.75rem,6.4vw,5.5rem)] leading-[0.98] font-semibold tracking-[-0.04em] text-balance">
                One money book for the whole household
              </h1>
              <div className="lg:pb-2">
                <p className="max-w-md text-lg leading-relaxed text-pretty text-brand-deep-foreground/85">
                  Write down what comes in and goes out, move money between your accounts, and see where the month stands. No bank logins.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link href="/signup" className={cn("press add-button inline-flex h-13 items-center rounded-full px-7 text-base", onDeep)}>
                    Create a free account
                  </Link>
                  <Link href="/login" className={cn("press inline-flex h-13 items-center rounded-full border border-white/25 px-7 text-base font-medium transition-colors duration-200 hover:border-white/40 hover:bg-white/10", onDeep)}>
                    Sign in
                  </Link>
                </div>
              </div>
            </div>

            <MonthMap
              pay={{ label: "Pay", text: `+${format(salary)}` }}
              total={salary}
              flows={[
                { label: "Rent", text: minus(rent), amount: rent, tone: "fill-brand-deep-foreground/50" },
                { label: "Groceries", text: minus(groceries), amount: groceries, tone: "fill-brand-deep-foreground/80" },
                { label: "Power, internet", text: minus(utilities), amount: utilities, tone: "fill-brand-deep-foreground/80" },
                { label: "To savings", text: format(saved), amount: saved, tone: "fill-flow-in" },
                { label: "Still yours", text: format(salary - rent - groceries - utilities - saved), amount: salary - rent - groceries - utilities - saved, tone: "fill-lime" },
              ]}
            />
          </section>
        </main>
      </div>

      {/* Each claim sits beside the real thing from the app, not a picture of it. */}
      <section id="how" aria-labelledby="how-title" className="mx-auto max-w-7xl scroll-mt-4 px-4 py-20 sm:px-8 sm:py-28">
        <h2 id="how-title" className={cn(title, "max-w-3xl")}>Built around how a household actually handles money</h2>

        <div className="mt-12 grid gap-3 sm:gap-4 lg:grid-cols-12">
          <article className={cn(tile, "bg-card lg:col-span-7")}>
            <TileText heading="Moving money isn't spending">
              Put money into savings and it shows as a transfer. Both balances change. Your spending and income for the month don&apos;t.
            </TileText>
            <div>
              <div className="grid h-24 grid-cols-[auto_1fr_auto] sm:h-36">
                <Balance label="Bank account" amount={minus(saved)} className="rounded-l-2xl" />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="h-24 w-full sm:h-36">
                  <path className="fill-mint" d={band({ x: 0, y: 0, h: 100 }, { x: 50, y: 38, h: 24 }) + band({ x: 50, y: 38, h: 24 }, { x: 100, y: 0, h: 100 })} />
                </svg>
                <Balance label="Savings" amount={`+${format(saved)}`} className="rounded-r-2xl text-right" />
              </div>
              <p className="mt-4 flex items-baseline justify-between gap-4 text-[15px]">
                <span className="text-muted-foreground">Spending this month</span><span className="font-semibold">Unchanged</span>
              </p>
            </div>
          </article>

          <article className={cn(tile, "bg-mint lg:col-span-5")}>
            <TileText heading="What is safe to spend" className="text-foreground/80">
              One figure for the days until payday: what is in your everyday accounts, less the bills due before then and what you already owe on cards.
            </TileText>
            <div>
              <p className="display-figure text-[clamp(2.75rem,5vw,4rem)] leading-none tracking-[-0.04em]">{format(safe)}</p>
              <p className="mt-2 text-[15px] text-foreground/80">about {format(Math.round(safe / 12))} a day for 12 days</p>
              <div aria-hidden className="mt-6 flex h-3 gap-1">
                {parts.map((p) => <span key={p.label} className={cn("rounded-full", p.tone)} style={{ flexGrow: p.amount, flexBasis: 0 }} />)}
              </div>
              <dl className="mt-4 grid gap-2 text-[15px]">
                <div className="flex justify-between gap-4"><dt>In everyday accounts</dt><dd className="amount font-medium">{format(everyday)}</dd></div>
                {parts.slice(1).map((p) => (
                  <div key={p.label} className="flex justify-between gap-4">
                    <dt className="flex items-center gap-2"><span aria-hidden className={cn("size-2.5 rounded-full", p.tone)} />{p.label}</dt>
                    <dd className="amount font-medium">{minus(p.amount)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>

          <article className={cn(tile, "bg-card lg:col-span-5")}>
            <TileText heading="Written the way your country writes money">
              Choose your country, currency and time zone. Amounts, bank suggestions and due dates follow them. About 160 currencies are available.
            </TileText>
            <dl className="grid gap-3.5">
              {written.map((w) => (
                <div key={w.country} className="flex items-baseline justify-between gap-4">
                  <dt className="text-[15px] text-muted-foreground">{w.country}</dt>
                  <dd className="amount text-[clamp(1.25rem,2.4vw,1.625rem)] font-semibold tracking-[-0.02em]">{w.text}</dd>
                </div>
              ))}
            </dl>
          </article>

          <article className={cn(tile, "bg-brand-deep text-brand-deep-foreground lg:col-span-7")}>
            <TileText heading="Credit cards counted once" className="text-brand-deep-foreground/85">
              A purchase counts on the day you make it. Paying the bill is a transfer from the account you choose, so it is never counted as spending twice. You are reminded when a bill arrives and before it is due.
            </TileText>
            <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,19rem)_1fr] sm:gap-8">
              <CardFace card={{ name: "Everyday Visa", bank: null, network: "visa", holder: "Sam Rivera", last4: "4821" }} />
              <dl className="flex flex-wrap justify-between gap-x-3 gap-y-4 sm:grid sm:gap-5">
                {[["Owed", cardOwed], ["Due 30 Nov", groceries], ["Available", cardLimit - cardOwed]].map(([label, n]) => (
                  <div key={label}>
                    <dt className="text-sm text-brand-deep-foreground/80">{label}</dt>
                    <dd className="amount mt-0.5 text-lg font-semibold sm:text-2xl">{format(Number(n))}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>
        </div>
      </section>

      <section id="privacy" aria-labelledby="privacy-title" className="mx-auto max-w-7xl scroll-mt-4 px-4 sm:px-8">
        <h2 id="privacy-title" className="max-w-5xl font-display text-[clamp(2rem,5vw,4rem)] leading-[1.04] font-semibold tracking-[-0.035em] text-balance">
          You type it in, or import a statement file you chose. We never ask for your bank login.
        </h2>
        <ul className="mt-12 grid gap-8 text-base leading-relaxed text-muted-foreground md:grid-cols-3 md:gap-10">
          <li className="text-pretty"><strong className="mb-1.5 block text-lg font-semibold text-foreground">Nothing connects to your bank.</strong> There are no bank passwords to store and no connection to break.</li>
          <li className="text-pretty"><strong className="mb-1.5 block text-lg font-semibold text-foreground">Only the people you invite.</strong> Shared trackers are open to the members you add, and private trackers only to you.</li>
          <li className="text-pretty"><strong className="mb-1.5 block text-lg font-semibold text-foreground">Yours to keep.</strong> Export everything to Excel at any time, or delete your account and its data.</li>
        </ul>
      </section>

      {/* A real sequence, so it is numbered. */}
      <section aria-labelledby="steps-title" className="mx-auto max-w-7xl px-4 py-20 sm:px-8 sm:py-28">
        <div className="rounded-[28px] bg-card p-6 sm:p-10 lg:p-14">
          <h2 id="steps-title" className={title}>Your first month, in three steps</h2>
          <ol className="mt-10 grid gap-9 md:grid-cols-3 md:gap-10 lg:mt-14">
            {STEPS.map(([heading, body], i) => (
              <li key={heading}>
                <span aria-hidden className="display-figure grid size-12 place-items-center rounded-full bg-mint text-xl text-mint-foreground">{i + 1}</span>
                <h3 className="mt-5 text-xl font-semibold tracking-[-0.015em] text-balance">{heading}</h3>
                <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-pretty text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="questions" aria-labelledby="questions-title" className="mx-auto grid max-w-7xl scroll-mt-6 gap-10 px-4 pb-20 sm:px-8 sm:pb-28 lg:grid-cols-[1fr_1.5fr] lg:gap-16">
        <h2 id="questions-title" className={cn(title, "lg:sticky lg:top-10 lg:self-start")}>Questions people ask before they start</h2>
        <div className="grid gap-2">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} className="group rounded-[20px] bg-card">
              <summary className={cn("flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-[20px] px-5 py-4 text-[17px] font-semibold sm:px-6 [&::-webkit-details-marker]:hidden", focus)}>
                {q}
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-mint text-mint-foreground transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none">
                  <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth="1.75" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>
                </span>
              </summary>
              <p className="max-w-[62ch] px-5 pb-5 leading-relaxed text-pretty text-muted-foreground sm:px-6 sm:pb-6">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="start-title" className="m-2 overflow-hidden rounded-[28px] bg-brand-deep text-brand-deep-foreground sm:m-4">
        <MoneyStream stretch className="h-52 w-full sm:h-72" />
        <div className="mx-auto grid max-w-7xl gap-7 px-4 pt-8 pb-10 sm:px-8 sm:pb-14 lg:grid-cols-[1.45fr_1fr] lg:items-end lg:gap-16">
          <h2 id="start-title" className="font-display text-[clamp(2.5rem,5.6vw,4.75rem)] leading-none font-semibold tracking-[-0.04em] text-balance">Start this month&apos;s page</h2>
          <div>
            <p className="max-w-md text-lg leading-relaxed text-pretty text-brand-deep-foreground/85">
              Add your accounts with the balance in each, then write down the next thing you spend.
            </p>
            <Link href="/signup" className={cn("press add-button mt-7 inline-flex h-13 items-center rounded-full px-7 text-base", onDeep)}>
              Create a free account
            </Link>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-2 text-foreground">
          <BrandMark className="size-6 text-brand" />
          <span className="font-display font-semibold">Expense Tracker</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href="/help" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Privacy and support</Link>
          <Link href="/login" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Sign in</Link>
          <Link href="/signup" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Create an account</Link>
        </nav>
      </footer>
    </div>
  );
}

function TileText({ heading, children, className }: { heading: string; children: React.ReactNode; className?: string }) {
  return (
    <div>
      <h3 className="font-display text-[1.625rem] leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-[1.875rem]">{heading}</h3>
      <p className={cn("mt-3 max-w-[54ch] text-base leading-relaxed text-pretty", className ?? "text-muted-foreground")}>{children}</p>
    </div>
  );
}

function Balance({ label, amount, className }: { label: string; amount: string; className: string }) {
  return (
    <div className={cn("flex flex-col justify-center bg-mint px-4 text-mint-foreground sm:px-6", className)}>
      <p className="text-sm">{label}</p>
      <p className="amount mt-1 text-lg font-semibold sm:text-2xl">{amount}</p>
    </div>
  );
}

const BAND = 190, LABEL = 46, GAP = 10;

/** One month as the app's money map. Heights are pixels and to scale; only the width stretches. */
function MonthMap({ pay, total, flows }: { pay: { label: string; text: string }; total: number; flows: { label: string; text: string; amount: number; tone: string }[] }) {
  const sized = flows.map((f) => ({ ...f, h: (f.amount / total) * BAND }));
  const slot = (h: number) => Math.max(h, LABEL) + GAP;
  const height = sized.reduce((y, f) => y + slot(f.h), -GAP);
  const top = (height - BAND) / 2;
  const before = (i: number, size: (h: number) => number) => sized.slice(0, i).reduce((y, f) => y + size(f.h), 0);
  const placed = sized.map((f, i) => ({ ...f, from: top + before(i, (h) => h), slotTop: before(i, slot), slotHeight: slot(f.h) - GAP }));
  return (
    <figure className="mt-10 lg:mt-14">
      <div className="relative" style={{ height }}>
        <div className="absolute left-0 z-10 flex w-28 flex-col justify-center bg-brand-deep-foreground pl-4 text-brand-deep sm:w-44 sm:pl-8" style={{ top, height: BAND }}>
          <span className="text-sm font-medium">{pay.label}</span>
          <span className="amount text-base font-semibold sm:text-2xl">{pay.text}</span>
        </div>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden focusable="false" className="stream-in absolute inset-y-0 left-28 h-full w-[calc(100%-7rem-8.75rem)] sm:left-44 sm:w-[calc(100%-11rem-13rem)]">
          {placed.map((f) => <path key={f.label} className={f.tone} d={band({ x: 0, y: f.from, h: f.h }, { x: 100, y: f.slotTop + (f.slotHeight - f.h) / 2, h: f.h })} />)}
        </svg>
        <ul className="absolute inset-y-0 right-0 w-35 sm:w-52">
          {placed.map((f) => (
            <li key={f.label} className="absolute inset-x-0 flex flex-col justify-center pl-3 leading-tight sm:pl-5" style={{ top: f.slotTop, height: f.slotHeight }}>
              <span className="text-sm text-brand-deep-foreground/85">{f.label}</span>
              <span className="amount text-base font-semibold sm:text-xl">{f.text}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="mx-auto mt-6 max-w-7xl px-4 text-sm text-brand-deep-foreground/75 sm:px-8">A sample month, drawn to scale</figcaption>
    </figure>
  );
}
