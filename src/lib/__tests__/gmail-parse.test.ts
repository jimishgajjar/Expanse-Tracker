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
});
