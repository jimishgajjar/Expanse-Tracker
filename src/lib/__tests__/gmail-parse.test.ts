import { describe, expect, it } from "vitest";
import { readMail, type KnownCard } from "../gmail/parse";

// Invented emails in the common shapes banks use. No real card, amount or shop.
const cards: KnownCard[] = [
  { id: "card-1", name: "Maple Mastercard", last4: "4321", bank: "Maple Bank" },
  { id: "card-2", name: "Other Visa", last4: "9876", bank: "Birch Trust" },
];
const mail = (subject: string, text: string, from = "alerts@maplebank.example") => ({ from, subject, text, receivedOn: "2026-12-10" });

describe("readMail", () => {
  it("reads a purchase alert", () => {
    const r = readMail(mail("Transaction alert", "A purchase of $54.20 was made at FRESH MART #12 on December 9, 2026 with your Maple Bank Mastercard ending in 4321."), cards);
    expect(r).toMatchObject({ kind: "purchase", amount: 54.2, merchant: "FRESH MART #12", last4: "4321", accountId: "card-1", date: "2026-12-09" });
  });
  it("reads labelled fields and thousands separators", () => {
    const r = readMail(mail("Purchase notification", "Card number: **** **** **** 9876\nMerchant: Corner Fuel Stop\nAmount: CAD 1,204.50\nDate: 2026-12-08"), cards);
    expect(r).toMatchObject({ kind: "purchase", amount: 1204.5, merchant: "Corner Fuel Stop", accountId: "card-2", date: "2026-12-08" });
  });
  it("reads a payment received", () => {
    const r = readMail(mail("Thank you for your payment", "We received your payment of $300.00 on Dec 7, 2026 for your credit card ending in 4321."), cards);
    expect(r).toMatchObject({ kind: "payment", amount: 300, accountId: "card-1", date: "2026-12-07", merchant: "" });
  });
  it("reads a statement with its due date and minimum", () => {
    const r = readMail(mail("Your statement is ready", "Your Maple Bank statement is now available.\nStatement balance: $812.44\nMinimum payment: $10.00\nPayment due date: December 28, 2026"), cards);
    expect(r).toMatchObject({ kind: "statement", amount: 812.44, minimum: 10, due: "2026-12-28", accountId: "card-1" });
  });
  it("keeps a statement email that names no balance", () => {
    expect(readMail(mail("Your e-statement is available", "Sign in to Maple Bank to view it."), cards)).toMatchObject({ kind: "statement", amount: null, accountId: "card-1" });
  });
  it("reads a refund", () => {
    expect(readMail(mail("Refund posted", "A refund of $19.99 from BOOK NOOK was posted to your card ending in 4321."), cards)).toMatchObject({ kind: "refund", amount: 19.99, accountId: "card-1" });
  });
  it("leaves the card open when the digits are unknown", () => {
    expect(readMail(mail("Transaction alert", "A purchase of $5.00 was made with your credit card ending in 0000.", "x@other.example"), cards)).toMatchObject({ accountId: null, last4: "0000" });
  });
  it("never dates an entry in the future", () => {
    expect(readMail(mail("Transaction alert", "A purchase of $5.00 was made on December 25, 2026 with your card ending in 4321."), cards)?.date).toBe("2026-12-10");
  });
  it("reads the shop after \"Details:\"", () => {
    const r = readMail(mail("Purchase amount alert", "$31.05 on Dec 9, 2026 on your credit card ending in 4321. Details: CORNER MART #77. Learn how to manage account alerts."), cards);
    expect(r).toMatchObject({ kind: "purchase", amount: 31.05, merchant: "CORNER MART #77", accountId: "card-1", date: "2026-12-09" });
  });
  it("reads a recurring payment as a purchase", () => {
    const r = readMail(mail("Recurring payment alert", "A recurring payment of $4.99 on Dec 8, 2026 on your credit card ending in 4321. Details: CLOUD *STORAGE.\nThank you."), cards);
    expect(r).toMatchObject({ kind: "purchase", amount: 4.99, merchant: "CLOUD *STORAGE", accountId: "card-1", date: "2026-12-08" });
    expect(readMail(mail("Upcoming recurring payment", "A recurring payment of $4.99 will be charged to your card ending in 4321."), cards)).toBeNull();
  });
  it("reads a bill total written on the line below its label", () => {
    const text = "Your electronic statement is now available for account ending in\n4321.\n\nMinimum payment: $12.00\n\nPayment due date: December 28, 2026\n\nAmount due:\n$640.10";
    expect(readMail(mail("Your statement is available", text), cards)).toMatchObject({ kind: "statement", amount: 640.1, minimum: 12, due: "2026-12-28", accountId: "card-1" });
    expect(readMail(mail("Your statement is available", "Card ending in 4321.\nMinimum amount due: $12.00\nAmount due: $640.10"), cards)).toMatchObject({ amount: 640.1, minimum: 12 });
  });
  it("ignores what is not a card movement", () => {
    expect(readMail(mail("Your order has shipped", "Your purchase of $40.00 is on its way.", "shop@store.example"), cards)).toBeNull();
    expect(readMail(mail("Transaction declined", "A purchase of $40.00 on your card ending in 4321 was declined."), cards)).toBeNull();
    expect(readMail(mail("Your payment is due soon", "Your Maple Bank credit card payment of $25.00 is due."), cards)).toBeNull();
    expect(readMail(mail("Earn 5% back", "Use your Maple Bank Mastercard this week."), cards)).toBeNull();
    expect(readMail(mail("Transaction alert", "A purchase was made with your card ending in 4321."), cards)).toBeNull();
  });

  // Every way of writing an amount, in a tracker that uses that currency.
  it.each([
    ["€12,50", "EUR", 12.5], ["€1.234,56", "EUR", 1234.56], ["1 234,56 €", "EUR", 1234.56], ["EUR 1.250", "EUR", 1250], ["45 €", "EUR", 45],
    ["Rs.1,25,000.50", "INR", 125000.5], ["INR 500", "INR", 500], ["Rs. 1,250", "INR", 1250], ["₹99.00", "INR", 99], ["Rs 750", "PKR", 750],
    ["AED 150.00", "AED", 150], ["150.00 AED", "AED", 150], ["CHF 1'234.50", "CHF", 1234.5], ["KWD 12.500", "KWD", 12.5], ["SAR 1,204.75", "SAR", 1204.75],
    ["A$45.20", "AUD", 45.2], ["S$8.90", "SGD", 8.9], ["R$ 1.999,90", "BRL", 1999.9], ["¥5,000", "JPY", 5000], ["5000 JPY", "JPY", 5000],
    ["249,00 kr", "SEK", 249], ["89,99 zł", "PLN", 89.99], ["RM 32.10", "MYR", 32.1], ["£20", "GBP", 20], ["$1,204.50", "CAD", 1204.5], ["$1,204.50", "USD", 1204.5],
  ])("reads %s in a %s tracker", (written, home, amount) => {
    const r = readMail(mail("Transaction alert", `A purchase of ${written} was made at FRESH MART with your card ending in 4321.`), cards, home);
    expect(r).toMatchObject({ kind: "purchase", amount, foreign: null, merchant: "FRESH MART", accountId: "card-1" });
  });
  it("never passes another currency off as the tracker's own", () => {
    const read = (written: string, home: string) => readMail(mail("Transaction alert", `A purchase of ${written} was made at FRESH MART with your card ending in 4321.`), cards, home);
    expect(read("AED 150.00", "CAD")).toMatchObject({ amount: null, foreign: "AED 150.00", merchant: "FRESH MART" });
    expect(read("US$20.00", "CAD")).toMatchObject({ amount: null, foreign: "US$20.00" });
    expect(read("$20.00", "INR")).toMatchObject({ amount: null, foreign: "$20.00" });
    const bill = readMail(mail("Your statement is ready", "Card ending in 4321.\nStatement balance: EUR 80,00\nMinimum payment: EUR 10,00"), cards, "CAD");
    expect(bill).toMatchObject({ kind: "statement", amount: null, foreign: "EUR 80,00", minimum: null });
  });
  it("does not mistake card digits or words for money", () => {
    expect(readMail(mail("Transaction alert", "Card ending in 4321 CAD 50.00 was charged at FRESH MART."), cards, "CAD")).toMatchObject({ amount: 50, last4: "4321" });
    expect(readMail(mail("Transaction alert", "A purchase was made with your card ending in 4321. We will try 3 times."), cards, "TRY")).toBeNull();
    expect(readMail(mail("Transaction alert", "Purchase on card ending in 4321. Earn $5% back."), cards, "CAD")).toBeNull();
  });
  it.each([
    ["20-12-2026", "2026-12-24", "2026-12-20"], ["20/12/26", "2026-12-24", "2026-12-20"], ["12/20/2026", "2026-12-24", "2026-12-20"], ["20.12.2026", "2026-12-24", "2026-12-20"],
    ["20-Dec-26", "2026-12-24", "2026-12-20"], ["2026/12/20", "2026-12-24", "2026-12-20"], ["05/12/2026", "2026-12-06", "2026-12-05"], ["12/05/2026", "2026-12-06", "2026-12-05"], ["45/12/2026", "2026-12-06", "2026-12-06"],
  ])("reads the date %s in an email from %s", (written, receivedOn, date) => {
    expect(readMail({ ...mail("Transaction alert", `A purchase of $5.00 was made on ${written} with your card ending in 4321.`), receivedOn }, cards)?.date).toBe(date);
  });
});

describe("bank account emails", () => {
  const accounts: KnownCard[] = [...cards, { id: "bank-1", name: "Maple 7788", last4: null, bank: null, type: "bank" }, { id: "bank-2", name: "Cedar Union", last4: null, bank: null, type: "bank" }, { id: "bank-3", name: "Bank", last4: null, bank: null, type: "bank" }];
  const read = (subject: string, text: string, from?: string, home = "INR") => readMail(mail(subject, text, from), accounts, home);

  it("reads a UPI payment", () => {
    expect(read("UPI transaction", "Rs.500.00 has been debited from account XX7788 to VPA freshmart@okbank FRESH MART on 09-12-26. Available balance Rs.9,000.00."))
      .toMatchObject({ kind: "purchase", amount: 500, merchant: "FRESH MART", last4: "7788", accountId: "bank-1", date: "2026-12-09" });
    expect(read("Alert", "INR 250 debited from A/c no. XX1111 on 09-12-2026. UPI ID: corner.store@okbank. Not you? Call us."))
      .toMatchObject({ kind: "purchase", amount: 250, merchant: "corner.store@okbank", accountId: null });
  });
  it("reads money in", () => {
    expect(read("Credit alert", "Your A/c XX7788 is credited with Rs.25,000.00 on 09-Dec-2026 by NEFT from ACME WORKS.")).toMatchObject({ kind: "refund", amount: 25000, merchant: "ACME WORKS", accountId: "bank-1", date: "2026-12-09" });
    expect(read("INTERAC e-Transfer: money received", "You received $50.00 from Sam Lee. It has been deposited to your account at Cedar Union.", "notify@pay.example", "CAD")).toMatchObject({ kind: "refund", amount: 50, merchant: "Sam Lee", accountId: "bank-2" });
  });
  it("calls it money out when it left your account first", () => {
    expect(read("Alert", "Rs.80 debited from A/c XX7788 and credited to a/c XX2222.")).toMatchObject({ kind: "purchase", amount: 80, last4: "7788" });
  });
  it("never puts an account email on a card from the same bank", () => {
    expect(read("Alert", "Maple Bank: Rs.80 debited from A/c XX5555.")).toMatchObject({ accountId: null, last4: "5555" });
  });
  it("still reads a card payment from the card's bank that names no account number", () => {
    expect(read("Payment received", "Maple Bank: your payment of $300.00 was credited to your account.", undefined, "CAD")).toMatchObject({ kind: "payment", amount: 300, accountId: "card-1" });
  });
  it("ignores shops, promises, codes and account statements", () => {
    expect(read("Order update", "Your refund of Rs.80 will be credited to your bank account.", "shop@store.example")).toBeNull();
    expect(read("Order paid", "You paid Rs.80 with UPI. Thank you for shopping.", "shop@store.example")).toBeNull();
    expect(read("OTP for your transaction", "Rs.80 will be debited from A/c XX7788.")).toBeNull();
    expect(read("Your e-statement is ready", "Rs.80 debited from A/c XX7788.")).toBeNull();
  });
});

describe("Interac e-Transfers", () => {
  const accounts: KnownCard[] = [...cards, { id: "bank-2", name: "Cedar Union", last4: null, bank: null, type: "bank" }];
  const person = "Priya Shah <notify@payments.interac.example>";
  const read = (subject: string, text: string, from = person) => readMail(mail(subject, text, from), accounts, "CAD");

  it.each([
    ["Interac e-Transfer: You've received $31.50 from Priya Shah and it has been automatically deposited.", "Hi Sam,\nYour funds have been automatically deposited into your account at Cedar Union.\nReference number: CA1", "bank-2"],
    ["Interac e-Transfer: Priya Shah sent you money.", "Hi Sam,\nPriya Shah sent you $31.50 (CAD).\nMessage: dinner request\nExpiry Date: January 9, 2027\nDeposit your money", null],
    ["Interac e-Transfer: You've received $31.50 from Priya Shah.", "Hi Sam,\nDeposit funds\nExpires: January 9, 2027", null],
    ["INTERAC e-Transfer: A money transfer from Priya Shah has arrived.", "Dear Sam,\nPriya Shah has sent you a money transfer for the amount of $31.50 (CAD) and the money is ready to be deposited into your bank account.", null],
    ["Virement Interac : Priya Shah vous a envoyé de l'argent", "Bonjour Sam,\nPriya Shah vous a envoyé 31,50 $ (CAD).\nDate d'expiration : 9 janvier 2027", null],
  ])("reads money received: %s", (subject, text, accountId) => {
    for (const from of [person, "notify@payments.interac.example"])
      expect(read(subject, text, from)).toMatchObject({ kind: "refund", amount: 31.5, merchant: "Priya Shah", date: "2026-12-10", accountId });
  });
  it.each([
    ["Interac e-Transfer: Priya Shah accepted your money transfer.", "Hi Sam,\nThe money transfer you sent to Priya Shah for the amount of $31.50 (CAD) was deposited."],
    ["Interac e-Transfer: Your transfer to Priya Shah was deposited.", "Hi Sam,\nYour $31.50 transfer to Priya Shah was successfully deposited."],
    ["Interac e-Transfer: Your $31.50 transfer to Priya Shah has been successfully deposited.", "Hi Sam,\nYour transfer has been deposited."],
    ["Interac e-Transfer: You've sent $31.50 to Priya Shah", "Hi Sam,\nWe'll let you know when it is deposited."],
  ])("reads money sent: %s", (subject, text) => {
    for (const from of [person, "Cedar Union Trust <catch@payments.interac.example>", "notify@payments.interac.example"])
      expect(read(subject, text, from)).toMatchObject({ kind: "purchase", amount: 31.5, merchant: "Priya Shah", date: "2026-12-10" });
  });
  it.each(["Priya Shah requests money from you.", "Your transfer to Priya Shah expired", "Reminder: Priya Shah sent you money", "Your transfer to Priya Shah was cancelled", "Priya Shah declined your transfer", "You have registered for Autodeposit"])
  ("skips: %s", (subject) => expect(read(`Interac e-Transfer: ${subject}`, "Hi Sam,\nPriya Shah sent you $31.50 (CAD).")).toBeNull());
  it("leaves another currency for the member", () => {
    expect(readMail(mail("Interac e-Transfer: Priya Shah sent you money.", "Priya Shah sent you $31.50 (CAD).", person), accounts, "INR")).toMatchObject({ amount: null, foreign: "$31.50" });
  });
});
