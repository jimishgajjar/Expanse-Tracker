/* Landing · "Intaglio": the household money book. One dark engraving-green hero with a
 * ruled ledger page; everything after it is quiet paper and type. */

import Link from "next/link";
import { cn } from "@/lib/utils";
import { getVisitorMoney } from "@/lib/visitor-currency";
import { ThemeToggle } from "@/components/theme-toggle";
import { Guilloche } from "@/components/guilloche";
import { BrandMark } from "@/components/brand-mark";
import { CardFace } from "@/components/card-face";
import { makeFormatters } from "@/lib/format";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring";

/** Server-rendered marketing page: no client JavaScript beyond the theme toggle. */
export async function Landing() {
  const { format, sample } = await getVisitorMoney();
  const [salary, rent, groceries, utilities] = sample;
  const saved = Math.round(salary * 0.15);
  const spent = rent + groceries + utilities;
  const kept = salary - spent;
  const minus = (n: number) => `−${format(n)}`;

  const rows: { day: string; entry: string; who: string; amount: string; kind: "in" | "out" | "move" }[] = [
    { day: "Nov 1", entry: "Pay", who: "Sam", amount: `+${format(salary)}`, kind: "in" },
    { day: "Nov 1", entry: "Rent", who: "Shared", amount: minus(rent), kind: "out" },
    { day: "Nov 3", entry: "To savings", who: "Sam", amount: format(saved), kind: "move" },
    { day: "Nov 6", entry: "Groceries", who: "Priya", amount: minus(groceries), kind: "out" },
    { day: "Nov 12", entry: "Electricity and internet", who: "Shared", amount: minus(utilities), kind: "out" },
  ];

  // Figures for the specimens below, in the visitor's own currency.
  const cardOwed = groceries + utilities;
  const cardLimit = Math.round((salary * 0.8) / 100) * 100;
  const everyday = Math.round(salary * 0.42);
  const safe = everyday - utilities - cardOwed;
  // One amount, written the way four countries write money.
  const written = ([["India", "₹", "en-IN", "INR"], ["France", "€", "fr-FR", "EUR"], ["Canada", "C$", "en-CA", "CAD"], ["Japan", "¥", "ja-JP", "JPY"]] as const)
    .map(([country, symbol, locale, code]) => ({ country, code, text: makeFormatters(symbol, locale, code).money(1234567.89) }));

  return (
    <div className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <a href="#landing-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-card focus:p-3">
        Skip to content
      </a>

      <div className="relative isolate bg-brand-deep text-brand-deep-foreground">
        <Guilloche className="absolute inset-x-0 bottom-0 -z-10 h-40 w-full text-brass opacity-40 [mask-image:linear-gradient(to_bottom,transparent,black_55%)] sm:h-56" />

        <header className="border-b border-white/10">
          <nav aria-label="Main navigation" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <Link href="/" className={cn("flex items-center gap-2.5 rounded-sm transition-opacity hover:opacity-90", focus)}>
              <BrandMark className="size-8 text-brand-deep-foreground" />
              <span className="font-display text-lg font-semibold tracking-[-0.01em]">Expense Tracker</span>
            </Link>
            <div className="flex items-center gap-1 sm:gap-2">
              <a href="#how" className={cn("hidden rounded-md px-3 py-2 text-sm text-brand-deep-foreground/80 transition-colors duration-150 hover:text-brand-deep-foreground md:inline-block", focus)}>How it works</a>
              <a href="#privacy" className={cn("hidden rounded-md px-3 py-2 text-sm text-brand-deep-foreground/80 transition-colors duration-150 hover:text-brand-deep-foreground md:inline-block", focus)}>Privacy</a>
              <a href="#questions" className={cn("hidden rounded-md px-3 py-2 text-sm text-brand-deep-foreground/80 transition-colors duration-150 hover:text-brand-deep-foreground md:inline-block", focus)}>Questions</a>
              <ThemeToggle />
              <Link href="/login" className={cn("rounded-md px-3 py-2 text-sm font-medium text-brand-deep-foreground transition-colors duration-150 hover:bg-white/10", focus)}>Sign in</Link>
            </div>
          </nav>
        </header>

        <main id="landing-content">
          <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 sm:pt-18 sm:pb-28 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-16">
            <div className="max-w-xl">
              <p className="mb-5 flex items-center gap-3 text-sm font-medium tracking-wide text-brand-deep-foreground/75">
                <span aria-hidden className="inline-block h-px w-6 bg-brass/80" />
                Personal &amp; household money book
              </p>
              <h1 className="font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[1.02] font-semibold tracking-[-0.025em] text-balance">
                One money book for the whole household
              </h1>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-pretty text-brand-deep-foreground/85">
                Write down what comes in and goes out, move money between your accounts, and see where the month stands. No bank logins.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/signup" className={cn("press inline-flex h-12 items-center rounded-lg bg-brand-deep-foreground px-6 text-[15px] font-semibold text-brand-deep shadow-sm transition-all duration-200 hover:bg-white hover:shadow-md", focus)}>
                  Create a free account
                </Link>
                <Link href="/login" className={cn("press inline-flex h-12 items-center rounded-lg border border-white/25 px-6 text-[15px] font-medium text-brand-deep-foreground transition-colors duration-200 hover:border-white/40 hover:bg-white/10", focus)}>
                  Sign in
                </Link>
              </div>
            </div>

            {/* A page from the book: ruled lines, a red margin rule, a running total at the foot. */}
            <figure className="relative min-w-0 overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-black/10 shadow-[0_28px_64px_-20px_rgba(4,24,18,0.65)] dark:ring-white/10">
              <div className="flex items-baseline justify-between gap-3 border-b border-border px-5 pt-5 pb-3.5 sm:px-6">
                <p className="font-display text-xl font-semibold tracking-[-0.01em]">November</p>
                <p className="text-sm text-muted-foreground">Sam and Priya</p>
              </div>
              <table className="w-full text-sm">
                <caption className="sr-only">Sample month of household entries</caption>
                <thead className="sr-only"><tr><th>Date</th><th>Entry</th><th>Who</th><th>Amount</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.entry} className="border-b border-border/70 last:border-b-0">
                      <td className="w-[4.75rem] py-3.5 pl-5 align-top whitespace-nowrap text-muted-foreground sm:pl-6">{r.day}</td>
                      <td className="border-l-2 border-negative/40 py-3.5 pl-3.5 align-top">
                        <span className={cn("block font-medium", r.kind === "move" && "text-muted-foreground")}>{r.entry}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{r.kind === "move" ? "Transfer, not counted as spending" : r.who}</span>
                      </td>
                      <td className={cn("amount py-3.5 pr-5 text-right align-top font-medium whitespace-nowrap sm:pr-6",
                        r.kind === "in" ? "text-positive" : r.kind === "out" ? "text-foreground" : "text-muted-foreground")}>
                        {r.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <figcaption className="grid grid-cols-2 gap-4 border-t-2 border-double border-border bg-muted/50 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Spent</p>
                  <p className="display-figure mt-1.5 text-2xl">{format(spent)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-muted-foreground">Kept</p>
                  <p className="display-figure mt-1.5 text-2xl text-positive">{format(kept)}</p>
                </div>
              </figcaption>
            </figure>
          </section>
        </main>
      </div>

      {/* Each claim sits beside the real thing from the book, not a picture of it. */}
      <section id="how" aria-labelledby="how-title" className="scroll-mt-4 mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <h2 id="how-title" className="font-display max-w-2xl text-[clamp(1.9rem,3.5vw,2.75rem)] leading-tight font-semibold tracking-[-0.02em] text-balance">
          Built around how a household actually handles money
        </h2>

        <div className="mt-14 grid gap-y-16 sm:gap-y-24">
          <article className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
            <div className="md:col-span-5">
              <p className="font-mono text-xs tracking-wider text-brass">01</p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-balance">Moving money isn&apos;t spending</h3>
              <p className="mt-3 max-w-[52ch] leading-relaxed text-pretty text-muted-foreground">
                Put money into savings and it shows as a transfer. Both balances change. Your spending and income for the month don&apos;t.
              </p>
            </div>
            <div className="md:col-span-7">
              <dl className="overflow-hidden rounded-xl border border-border bg-card text-sm">
                <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
                  <dt className="font-medium">Bank account</dt>
                  <dd className="amount text-muted-foreground">{minus(saved)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-border/70 px-5 py-3.5">
                  <dt className="font-medium">Savings</dt>
                  <dd className="amount text-muted-foreground">+{format(saved)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t-2 border-double border-border bg-muted/50 px-5 py-3.5">
                  <dt className="text-muted-foreground">Spending this month</dt>
                  <dd className="font-medium">Unchanged</dd>
                </div>
              </dl>
            </div>
          </article>

          <article className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
            <div className="md:order-2 md:col-span-5">
              <p className="font-mono text-xs tracking-wider text-brass">02</p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-balance">Credit cards counted once</h3>
              <p className="mt-3 max-w-[52ch] leading-relaxed text-pretty text-muted-foreground">
                A purchase counts on the day you make it. Paying the bill is a transfer from the account you choose, so it is never counted as spending twice. You are reminded when a bill arrives and before it is due.
              </p>
            </div>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center md:order-1 md:col-span-7">
              <div className="w-full max-w-72 shrink-0">
                <CardFace card={{ name: "Everyday Visa", bank: null, network: "visa", holder: "Sam Rivera", last4: "4821" }} />
              </div>
              <dl className="min-w-0 flex-1 overflow-hidden rounded-xl border border-border bg-card text-sm">
                <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Owed</dt>
                  <dd className="amount font-semibold">{format(cardOwed)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-border/70 px-4 py-3">
                  <dt className="text-muted-foreground">Due 30 Nov</dt>
                  <dd className="amount font-semibold">{format(groceries)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-border/70 bg-muted/40 px-4 py-3">
                  <dt className="text-muted-foreground">Available</dt>
                  <dd className="amount font-semibold">{format(cardLimit - cardOwed)}</dd>
                </div>
              </dl>
            </div>
          </article>

          <article className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
            <div className="md:col-span-5">
              <p className="font-mono text-xs tracking-wider text-brass">03</p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-balance">What is safe to spend</h3>
              <p className="mt-3 max-w-[52ch] leading-relaxed text-pretty text-muted-foreground">
                One figure for the days until payday: what is in your everyday accounts, less the bills due before then and what you already owe on cards.
              </p>
            </div>
            <div className="md:col-span-7">
              <dl className="overflow-hidden rounded-xl border border-border bg-card text-sm">
                <div className="flex items-baseline justify-between gap-4 px-5 py-3.5">
                  <dt>In everyday accounts</dt>
                  <dd className="amount">{format(everyday)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-border/70 px-5 py-3.5">
                  <dt>Bills due before payday</dt>
                  <dd className="amount">{minus(utilities)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t border-border/70 px-5 py-3.5">
                  <dt>Owed on cards</dt>
                  <dd className="amount">{minus(cardOwed)}</dd>
                </div>
                <div className="flex items-end justify-between gap-4 border-t-2 border-double border-border bg-muted/50 px-5 py-4">
                  <dt>
                    <span className="block text-xs font-medium text-muted-foreground">Safe to spend</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">about {format(Math.round(safe / 12))} a day for 12 days</span>
                  </dt>
                  <dd className="display-figure text-2xl text-positive">{format(safe)}</dd>
                </div>
              </dl>
            </div>
          </article>

          <article className="grid items-center gap-8 md:grid-cols-12 md:gap-12">
            <div className="md:order-2 md:col-span-5">
              <p className="font-mono text-xs tracking-wider text-brass">04</p>
              <h3 className="mt-2 font-display text-2xl font-semibold tracking-[-0.01em] text-balance">Written the way your country writes money</h3>
              <p className="mt-3 max-w-[52ch] leading-relaxed text-pretty text-muted-foreground">
                Choose your country, currency and time zone. Amounts, bank suggestions and due dates follow them. About 160 currencies are available.
              </p>
            </div>
            <div className="md:order-1 md:col-span-7">
              <dl className="overflow-hidden rounded-xl border border-border bg-card">
                {written.map((w, i) => (
                  <div key={w.country} className={cn("flex items-baseline justify-between gap-4 px-5 py-3.5", i > 0 && "border-t border-border/70")}>
                    <dt className="flex items-baseline gap-2.5 text-sm text-muted-foreground">
                      <span>{w.country}</span>
                      <span className="font-mono text-xs opacity-70">{w.code}</span>
                    </dt>
                    <dd className="amount text-lg font-medium">{w.text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>
        </div>
      </section>

      <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-4 border-y border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
          <h2 id="privacy-title" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-semibold tracking-[-0.02em] text-balance">
            You type it in, or import a statement file you chose. We never ask for your bank login.
          </h2>
          <ul className="grid content-start divide-y divide-border/70 text-[15px] leading-relaxed text-muted-foreground">
            <li className="pb-4 text-pretty"><strong className="font-semibold text-foreground">Nothing connects to your bank.</strong> There are no bank passwords to store and no connection to break.</li>
            <li className="py-4 text-pretty"><strong className="font-semibold text-foreground">Only the people you invite.</strong> Shared trackers are open to the members you add, and private trackers only to you.</li>
            <li className="pt-4 text-pretty"><strong className="font-semibold text-foreground">Yours to keep.</strong> Export everything to Excel at any time, or delete your account and its data.</li>
          </ul>
        </div>
      </section>

      {/* A real sequence, so it is numbered. */}
      <section aria-labelledby="steps-title" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
        <h2 id="steps-title" className="font-display max-w-2xl text-[clamp(1.9rem,3.5vw,2.75rem)] leading-tight font-semibold tracking-[-0.02em] text-balance">
          Your first month, in three steps
        </h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-12">
          {[
            ["Add your accounts", "Bank, cash, savings and credit cards, each with what is in it or owed on it today. No bank login, and nothing is connected."],
            ["Write things down as they happen", "Type an entry, or a sentence such as “40 groceries yesterday”. Import a statement file when you would sooner not type."],
            ["Read the month", "See what came in, what went out, what is safe to spend before payday, and which card bill is due next."],
          ].map(([title, body], i) => (
            <li key={title} className="border-t border-border pt-6">
              <p className="display-figure text-3xl text-brand" aria-hidden>{i + 1}</p>
              <h3 className="mt-3.5 text-lg font-semibold text-balance">{title}</h3>
              <p className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-pretty text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="questions" aria-labelledby="questions-title" className="scroll-mt-4 border-t border-border bg-card">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <h2 id="questions-title" className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight font-semibold tracking-[-0.02em] text-balance lg:sticky lg:top-10 lg:self-start">
            Questions people ask before they start
          </h2>
          <div className="divide-y divide-border border-y border-border">
            {[
              ["Does it connect to my bank?", "No. You type entries in or import a statement file you downloaded yourself. There is no bank password to give us."],
              ["Can my partner use it with me?", "Yes. Invite them to the household tracker and you both see the same book. Each of you can also keep a private tracker."],
              ["Which countries and currencies does it work in?", "Any. Choose your country, currency and time zone in Settings. Bank suggestions are available for Canada, the United States, India, the United Kingdom and Australia so far; everywhere else you type your bank's name."],
              ["How are credit cards handled?", "A purchase counts as spending on the day you make it. Paying the bill is recorded as a transfer, so the same money is never counted twice."],
              ["Can I get my records out?", "Yes. Export everything to an Excel workbook whenever you like, and delete your account and its data from Settings."],
              ["Is there a phone app?", "The website works on a phone and can be installed to your home screen. A separate phone app is in development."],
            ].map(([q, a]) => (
              <details key={q} className="group py-1">
                <summary className={cn("-mx-2 flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md px-2 py-3 text-[15px] font-semibold transition-colors duration-150 hover:bg-hover [&::-webkit-details-marker]:hidden", focus)}>
                  {q}
                  <span aria-hidden className="grid size-6 shrink-0 place-items-center text-xl leading-none font-normal text-muted-foreground transition-transform duration-150 group-open:rotate-45 motion-reduce:transition-none">+</span>
                </summary>
                <p className="max-w-[62ch] pb-4 leading-relaxed text-pretty text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="start-title" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-xl">
            <h2 id="start-title" className="font-display text-[clamp(1.9rem,3.5vw,2.75rem)] leading-tight font-semibold tracking-[-0.02em] text-balance">
              Start this month&apos;s page
            </h2>
            <p className="mt-3 leading-relaxed text-pretty text-muted-foreground">
              Add your accounts with the balance in each, then write down the next thing you spend.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/signup" className={cn("press inline-flex h-12 shrink-0 items-center rounded-lg bg-brand px-6 text-[15px] font-semibold text-brand-foreground transition-colors duration-200 hover:bg-brand-deep", focus)}>
              Create a free account
            </Link>
            <Link href="/login" className={cn("press inline-flex h-12 shrink-0 items-center rounded-lg border border-border px-5 text-[15px] font-medium text-foreground transition-colors duration-200 hover:bg-hover", focus)}>
              Sign in
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2 text-foreground">
            <BrandMark className="size-6 text-brand" />
            <span className="font-display font-semibold">Expense Tracker</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
            <Link href="/help" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Privacy and support</Link>
            <Link href="/login" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Sign in</Link>
            <Link href="/signup" className={cn("inline-flex min-h-11 items-center rounded-sm px-1 transition-colors hover:text-foreground", focus)}>Create an account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
