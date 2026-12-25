import { describe, expect, it } from "vitest";
import { htmlToText } from "../gmail/google";
import { inEnglish } from "../gmail/languages";
import { readMail, type KnownCard } from "../gmail/parse";

// Invented emails in the common shapes banks use. No real card, amount or shop.
const accounts: KnownCard[] = [
  { id: "card", name: "Maple Mastercard", last4: "4321", bank: "Banque Érable" },
  { id: "bank", name: "Compte 7788", last4: null, bank: null, type: "bank" },
];
const read = (subject: string, text: string, home = "EUR") => readMail({ from: "alertes@banque.example", subject, text, receivedOn: "2026-12-10" }, accounts, home);

describe("card emails in other languages", () => {
  it.each([
    ["French", "Alerte d'achat", "Un achat de 54,20 $ a été effectué chez CAFÉ DÉPÔT le 9 décembre 2026 avec votre carte de crédit se terminant par 4321.", "CAD", 54.2, "CAFÉ DÉPÔT"],
    ["French labels", "Alerte de transaction", "Votre carte se terminant par 4321 a été utilisée.\nCommerçant : Épicerie du Coin\nMontant : 1 204,50 $\nDate : 2026-12-09", "CAD", 1204.5, "Épicerie du Coin"],
    ["Spanish", "Compra con tu tarjeta", "Has realizado una compra de 32,10 € en MERCADO SOL el 9 de diciembre de 2026 con tu tarjeta de crédito terminada en 4321.", "EUR", 32.1, "MERCADO SOL"],
    ["Spanish in Mexico", "Aviso de compra", "Se realizó un cargo por $1,250.00 en TIENDA AZUL con su tarjeta terminada en 4321 el 09/12/2026.", "MXN", 1250, "TIENDA AZUL"],
    ["Portuguese", "Compra aprovada", "Compra de R$ 89,90 aprovada no seu cartão de crédito com final 4321.\nEstabelecimento: PADARIA LUA\nData: 09/12/2026", "BRL", 89.9, "PADARIA LUA"],
    ["German", "Kartenzahlung", "Mit Ihrer Kreditkarte mit der Endung 4321 wurde am 9. Dezember 2026 eine Kartenzahlung über 45,00 € bei BÄCKEREI SONNE durchgeführt.", "EUR", 45, "BÄCKEREI SONNE"],
    ["Italian", "Pagamento con carta", "È stato effettuato un acquisto di 18,50 € presso BAR LUNA il 9 dicembre 2026 con la tua carta di credito che termina con 4321.", "EUR", 18.5, "BAR LUNA"],
    ["Dutch", "Aankoop met je creditcard", "Een aankoop van € 27,95 is gedaan bij BOEKHUIS op 9 december 2026 met je creditcard eindigend op 4321.", "EUR", 27.95, "BOEKHUIS"],
  ])("reads a purchase in %s", (_l, subject, text, home, amount, merchant) => {
    expect(read(subject, text, home)).toMatchObject({ kind: "purchase", amount, merchant, last4: "4321", accountId: "card", date: "2026-12-09" });
  });

  it.each([
    ["Paiement reçu", "Nous avons reçu votre paiement de 300,00 $ pour votre carte de crédit se terminant par 4321.", "CAD"],
    ["Pago recibido", "Hemos recibido su pago de 300,00 € para su tarjeta de crédito terminada en 4321.", "EUR"],
    ["Pagamento recebido", "Recebemos seu pagamento de R$ 300,00 do seu cartão de crédito com final 4321.", "BRL"],
    ["Zahlungseingang", "Ihre Zahlung von 300,00 € für Ihre Kreditkarte mit der Endung 4321 ist eingegangen.", "EUR"],
    ["Pagamento ricevuto", "Abbiamo ricevuto il tuo pagamento di 300,00 € per la tua carta di credito che termina con 4321.", "EUR"],
    ["Betaling ontvangen", "We hebben uw betaling van € 300,00 voor uw creditcard eindigend op 4321 ontvangen.", "EUR"],
  ])("reads a payment to the card: %s", (subject, text, home) => {
    expect(read(subject, text, home)).toMatchObject({ kind: "payment", amount: 300, accountId: "card" });
  });

  it.each([
    ["Votre relevé est disponible", "Votre relevé de carte de crédit se terminant par 4321 est disponible.\nSolde du relevé : 812,44 $\nPaiement minimum : 10,00 $\nDate d'échéance : 28 décembre 2026", "CAD"],
    ["Tu estado de cuenta está disponible", "Tarjeta de crédito terminada en 4321.\nTotal a pagar: 812,44 €\nPago mínimo: 10,00 €\nFecha límite de pago: 28 de diciembre de 2026 para su tarjeta", "EUR"],
    ["Sua fatura chegou", "Cartão de crédito com final 4321.\nTotal da fatura: R$ 812,44\nPagamento mínimo: R$ 10,00\nVencimento: 28/12/2026", "BRL"],
    ["Ihre Kreditkartenabrechnung ist verfügbar", "Kreditkarte mit der Endung 4321.\nRechnungsbetrag: 812,44 €\nMindestbetrag: 10,00 €\nZahlbar bis: 28.12.2026", "EUR"],
  ])("reads a bill: %s", (subject, text, home) => {
    expect(read(subject, text, home)).toMatchObject({ kind: "statement", amount: 812.44, minimum: 10, due: "2026-12-28", accountId: "card" });
  });

  it("reads a refund and bank account emails", () => {
    expect(read("Remboursement", "Un remboursement de 19,99 $ a été porté à votre carte de crédit se terminant par 4321.", "CAD")).toMatchObject({ kind: "refund", amount: 19.99, accountId: "card" });
    expect(read("Avis de débit", "Un montant de 80,00 $ a été débité de votre compte XX7788 le 9 décembre 2026.", "CAD")).toMatchObject({ kind: "purchase", amount: 80, last4: "7788", accountId: "bank", date: "2026-12-09" });
    expect(read("Gutschrift", "Ihrem Konto XX7788 wurden 1.500,00 € gutgeschrieben. Ihre Bank")).toMatchObject({ kind: "refund", amount: 1500, accountId: "bank" });
  });

  it("skips declined payments, codes and shops", () => {
    expect(read("Transaction refusée", "Un achat de 40,00 $ avec votre carte de crédit se terminant par 4321 a été refusé.", "CAD")).toBeNull();
    expect(read("Votre code de vérification", "Un achat de 40,00 $ avec votre carte de crédit se terminant par 4321.", "CAD")).toBeNull();
    expect(read("Su pedido", "Gracias por su compra de 40,00 €. Su pedido está en camino con el transportista.")).toBeNull();
    expect(read("Tarjeta rechazada", "Compra de 40,00 € con su tarjeta de crédito terminada en 4321.")).toBeNull();
  });

  it("leaves English and unknown emails alone", () => {
    expect(inEnglish("A purchase of $5.00 was made at LA CARTE with your card ending in 4321. Pour le français: votre carte de crédit, votre relevé.")).toBeNull();
    expect(inEnglish("Zakup kartą na kwotę 10,00 zł")).toBeNull();
    expect(inEnglish("Un achat de 5,00 $ chez LA CARTE avec votre carte de crédit")).toContain("at LA CARTE");
  });

  it("keeps accents written as HTML codes", () => {
    expect(htmlToText("<p>Relev&eacute; de 5,00&nbsp;&euro; &agrave; r&#233;gler, M&#xFC;ller &amp; fils</p>")).toBe("Relevé de 5,00 € à régler, Müller & fils");
  });
});
