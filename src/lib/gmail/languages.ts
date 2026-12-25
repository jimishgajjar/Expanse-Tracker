// Bank emails in other languages. Each known phrase is swapped for the English one, so the reader in parse.ts
// keeps a single set of rules. Anything not listed stays as it is, and a phrase nobody listed means the
// email is skipped, never guessed.

type Language = { small: string; words: [string, string][] };
const words = (table: string): [string, string][] => table.trim().split("\n").map((l) => l.split("=").map((x) => x.trim()) as [string, string])
  // "|" separates phrases; inside a phrase, "(?:a/b)" is a choice of words. Longest first, so "carte de credit" is read before "carte".
  .flatMap(([from, to]) => from.split("|").map((f) => [f.trim(), to] as [string, string])).sort((a, b) => b[0].length - a[0].length);

/** `small` holds everyday words that show which language an email is in. Plain letters also match accented ones. */
const LANGUAGES: Language[] = [
  { small: "votre|vous|avec|une|est|nous|sur|le|les|des", words: words(`
carte de credit = credit card
carte de debit|carte bancaire = debit card
carte = card
numero de carte = card number
numero de compte = account number
se terminant par|finissant par|qui se termine par = ending in
commercant|marchand = merchant
beneficiaire = merchant
achat de|achat d'un montant de|paiement par carte de|depense de = purchase of
achat|paiement par carte|operation par carte = purchase
operation = transaction
vous avez depense|vous avez paye = you spent
a ete effectue|a ete effectuee = was made
a ete utilisee = was used
nous avons (?:bien )?recu votre paiement = we received your payment
merci pour votre paiement|merci de votre paiement = thank you for your payment
paiement recu = payment received
paiement de = payment of
paiement minimum|paiement minimal|versement minimum = minimum payment
paiement = payment
a ete recu|a ete applique|a ete porte = was received
montant total|total = total
montant dû|montant à payer|solde à payer = amount due
montant = amount
nouveau solde = new balance
solde du releve|solde de votre releve = statement balance
nouveau releve = new statement
releve electronique|releve en ligne = e-statement
releve de compte|releve de carte|releve de carte de credit|releve = statement
est maintenant disponible|est disponible|est pret|est arrive = is available
date limite de paiement|date d'echeance|echeance = due date
date de l'operation|date de la transaction|date de l'achat = transaction date
remboursement de = refund of
remboursement|rembourse|remboursee = refund
a ete debite|a ete debitee|a ete preleve|a ete prelevee|debite|debitee|preleve|prelevee|prelevement = debited
a ete credite|a ete creditee|credite|creditee = credited
retrait = withdrawn
depot direct = direct deposit
depot|a ete depose = deposited
virement recu = deposited
virement = transferred
compte = account
refusee?|refuse|rejetee?|n'a pas ete approuvee? = declined
code de verification|code de securite|code a usage unique|mot de passe a usage unique = verification code
a venir = upcoming
au profit de|en faveur de = to
chez = at
le = on`) },
  { small: "su|tu|con|una|para|por|el|los|ha|usted", words: words(`
tarjeta de credito = credit card
tarjeta de debito|tarjeta bancaria = debit card
tarjeta = card
numero de tarjeta = card number
numero de cuenta = account number
terminada en|termina en|terminacion|que termina en|finalizada en = ending in
comercio|establecimiento = merchant
beneficiario = merchant
compra de|compra por|cargo de|cargo por|gasto de|consumo de|consumo por = purchase of
compra|consumo|pago con tarjeta = purchase
operacion|transaccion = transaction
has gastado|ha gastado = you spent
se realizo|se ha realizado|has realizado|ha realizado|realizada|realizado = was made
hemos recibido (?:su/tu) pago|recibimos (?:su/tu) pago = we received your payment
gracias por (?:su/tu) pago = thank you for your payment
pago recibido|pago acreditado = payment received
pago de|pago por = payment of
pago minimo = minimum payment
pago = payment
fue recibido|ha sido recibido|se ha recibido = was received
importe total|monto total = total
pago para no generar intereses|total a pagar|importe a pagar|monto a pagar = amount due
importe|monto|cantidad = amount
nuevo saldo = new balance
saldo del estado de cuenta|saldo al corte = statement balance
estado de cuenta electronico = e-statement
estado de cuenta|extracto = statement
ya esta disponible|esta disponible|ya esta listo|esta listo = is available
fecha limite de pago|fecha de vencimiento|fecha limite|vencimiento = due date
fecha de la operacion|fecha de la compra = transaction date
fecha = date
reembolso de|devolucion de = refund of
reembolso|reembolsado|devolucion = refund
se ha cargado|cargado|adeudo|adeudado|debitado|domiciliacion = debited
abonado|abono|acreditado|ingresado = credited
retiro|retirada|retirado = withdrawn
transferencia recibida|has recibido|ha recibido = deposited
transferencia = transferred
cuenta = account
rechazada|rechazado|denegada|denegado = declined
codigo de verificacion|codigo de seguridad|clave de un solo uso = verification code
proximo pago = upcoming
a favor de = to
en = at
el = on`) },
  { small: "sua|seu|voce|com|uma|foi|em|para|no|na", words: words(`
cartao de credito = credit card
cartao de debito = debit card
cartao = card
numero do cartao = card number
numero da conta = account number
com final|final|terminado em|terminacao = ending in
estabelecimento|loja = merchant
favorecido|beneficiario = merchant
compra de|compra no valor de = purchase of
compra = purchase
transacao = transaction
voce gastou = you spent
foi realizada|foi realizado|realizada|foi aprovada|aprovada = was made
recebemos (?:o )?seu pagamento = we received your payment
obrigado pelo (?:seu )?pagamento = thank you for your payment
pagamento recebido|pagamento confirmado = payment received
pagamento de = payment of
pagamento minimo|valor minimo = minimum payment
pagamento = payment
foi recebido = was received
valor total|total = total
total da fatura|valor da fatura = statement balance
valor a pagar|total a pagar = amount due
valor = amount
novo saldo = new balance
fatura|extrato = statement
ja esta disponivel|esta disponivel|esta pronta|esta fechada|fechou|chegou = is available
data de vencimento|data do vencimento|vencimento = due date
data da compra|data da transacao = transaction date
data = date
reembolso de|estorno de = refund of
reembolso|reembolsado|estorno|estornado|estornada = refund
debitado|debitada|debito em conta = debited
creditado|creditada = credited
saque = withdrawn
pix recebido|voce recebeu|transferencia recebida = deposited
pix enviado|transferencia enviada|transferencia = transferred
conta = account
recusada|recusado|negada|nao aprovada|nao autorizada = declined
codigo de verificacao|codigo de seguranca = verification code
proximo pagamento = upcoming
em = at
no dia|em = on`) },
  { small: "ihre|ihrer|ihr|sie|mit|und|wurde|ist|der|die|das|von", words: words(`
kreditkarte = credit card
debitkarte|girocard|girokarte|bankkarte|ec-karte = debit card
karte = card
kartennummer = card number
kontonummer = account number
mit der endung|endend auf|endet auf|mit den endziffern|endziffern|endnummer = ending in
handler|haendler|empfanger|empfaenger|auftraggeber|verwendungszweck = merchant
kartenzahlung von|kartenzahlung uber|kartenzahlung in hohe von|kauf von|kauf uber|einkauf von|einkauf uber|umsatz von|umsatz uber = purchase of
kartenzahlung|kauf|einkauf|kartenumsatz|umsatz = purchase
transaktion|buchung = transaction
sie haben bezahlt|ausgegeben|bezahlt = spent
durchgefuhrt|getatigt = was made
vielen dank fur (?:ihre/deine) zahlung = thank you for your payment
zahlungseingang|zahlung erhalten = payment received
zahlung von|zahlung uber|zahlung in hohe von = payment of
mindestbetrag|mindestzahlung|mindestrate = minimum payment
zahlung = payment
ist eingegangen|eingegangen|erhalten|wurde verbucht = received
gesamtbetrag = total
falliger betrag|zu zahlender betrag|rechnungsbetrag|offener betrag = amount due
betrag = amount
neuer saldo = new balance
kreditkartenabrechnung|kontoauszug|abrechnung = statement
ist jetzt verfugbar|ist verfugbar|steht bereit|ist da|liegt bereit|steht zur verfugung = is available
falligkeitsdatum|fallig am|fallig bis|zahlbar bis = due date
buchungsdatum|kaufdatum|datum = date
ruckerstattung von|erstattung von|gutschrift von|gutschrift uber = refund of
ruckerstattung|erstattung|erstattet|ruckbuchung = refund
wurde abgebucht|abgebucht|lastschrift|belastet = debited
wurde gutgeschrieben|gutgeschrieben|gutschrift = credited
abhebung|abgehoben = withdrawn
geldeingang = deposited
uberweisung|uberwiesen = transferred
girokonto|konto = account
abgelehnt = declined
bestatigungscode|sicherheitscode|einmalpasswort|tan = verification code
bevorstehende = upcoming
zugunsten von|zugunsten = to
bei = at
am = on`) },
  { small: "tua|tuo|sua|suo|con|una|del|della|il|di|presso", words: words(`
carta di credito = credit card
carta di debito|carta prepagata|bancomat = debit card
carta = card
numero carta|numero della carta = card number
numero di conto = account number
che termina con|terminante con|terminante in|che termina in|con finale = ending in
esercente|negozio = merchant
beneficiario|ordinante = merchant
acquisto di|spesa di|pagamento con carta di = purchase of
acquisto|spesa|pagamento con carta = purchase
operazione|transazione = transaction
hai speso|ha speso = you spent
e stato effettuato|e stata effettuata|effettuato|effettuata|autorizzata|autorizzato = was made
abbiamo ricevuto (?:il )?(?:tuo/suo) pagamento = we received your payment
grazie per (?:il )?(?:tuo/suo) pagamento = thank you for your payment
pagamento ricevuto = payment received
pagamento di = payment of
pagamento minimo|rata minima|importo minimo = minimum payment
pagamento = payment
e stato ricevuto = was received
importo totale|totale = total
totale da pagare|importo da pagare|importo dovuto = amount due
importo = amount
nuovo saldo = new balance
estratto conto = statement
e ora disponibile|e disponibile|e pronto = is available
data di scadenza|scadenza = due date
data operazione|data dell'operazione = transaction date
data = date
rimborso di|storno di = refund of
rimborso|rimborsato|storno|stornato = refund
addebitato|addebitata|addebito = debited
accreditato|accreditata|accredito = credited
prelievo|prelevato = withdrawn
bonifico ricevuto|hai ricevuto|ha ricevuto = deposited
bonifico = transferred
conto corrente|conto = account
rifiutata|rifiutato|negata|negato|non autorizzata = declined
codice di verifica|codice di sicurezza|codice otp = verification code
in arrivo = upcoming
a favore di = to
presso = at
il = on`) },
  { small: "uw|je|met|een|het|van|is|wij|we|op", words: words(`
creditcard|kredietkaart = credit card
betaalpas|pinpas|bankpas|bankkaart = debit card
kaart = card
kaartnummer = card number
rekeningnummer = account number
eindigend op|die eindigt op|eindigt op = ending in
winkel|handelaar|begunstigde|ontvanger = merchant
aankoop van|kaartbetaling van = purchase of
aankoop|kaartbetaling|pinbetaling = purchase
transactie = transaction
u heeft uitgegeven|uitgegeven = spent
is gedaan|gedaan = was made
bedankt voor (?:uw/je) betaling = thank you for your payment
betaling ontvangen = payment received
betaling van = payment of
minimumbedrag|minimale betaling = minimum payment
betaling = payment
is ontvangen|ontvangen|is verwerkt = received
totaalbedrag = total
te betalen bedrag|openstaand bedrag = amount due
bedrag = amount
nieuw saldo = new balance
rekeningafschrift|afschrift|rekeningoverzicht = statement
is beschikbaar|staat klaar|is klaar = is available
vervaldatum|uiterste betaaldatum = due date
datum = date
terugbetaling van = refund of
terugbetaling|terugbetaald|terugboeking = refund
is afgeschreven|afgeschreven|automatische incasso = debited
is bijgeschreven|bijgeschreven = credited
geldopname|opgenomen = withdrawn
overgemaakt|overschrijving = transferred
betaalrekening|rekening = account
geweigerd|afgewezen = declined
verificatiecode|beveiligingscode = verification code
aankomende = upcoming
ten gunste van = to
bij = at
op = on`) },
];

const ACCENTS: Record<string, string> = { a: "aàáâãä", c: "cç", e: "eèéêë", i: "iìíîï", n: "nñ", o: "oòóôõö", u: "uùúûü" };
/** A pattern for one phrase. Letters written plainly here match with or without their accent. */
const pattern = (phrase: string) => phrase.replace(/\(\?:|[aceinou]/g, (c) => (c === "(?:" ? c : `[${ACCENTS[c]}]`)).replace(/'/g, "['’]").replace(/ /g, "\\s+").replace(/\//g, "|");
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])", EDGE_AFTER = "(?![\\p{L}\\p{N}])";
/** Little words mean something else in most places: "at" only before a name, "on" only before a day. */
const NEXT: Record<string, string> = { at: "(?=\\s+[\\p{Lu}\\d])", on: "(?=\\s+\\d)", date: "(?=\\s*:)" };

const RULES = LANGUAGES.map((l) => ({
  small: new RegExp(`${EDGE_BEFORE}(?:${l.small})${EDGE_AFTER}`, "giu"),
  list: l.words.map(([from, to]) => ({
    to, little: to === "at" || to === "on" || to === "to" || to === "total",
    find: new RegExp(`${EDGE_BEFORE}(?:${pattern(from)})${EDGE_AFTER}${NEXT[to] ?? ""}`, "giu"),
  })),
}));
const ENGLISH = /\b(the|your|you|was|with|and|of|has|been)\b/gi;

const MONTH_NAMES: [string, string][] = [
  ["Jan", "janvier|janv|enero|ene|janeiro|januar|gennaio|gen|januari"], ["Feb", "fevrier|fevr|fev|febrero|fevereiro|februar|febbraio|februari"],
  ["Mar", "mars|marzo|março|märz|maerz|maart|mrt"], ["Apr", "avril|avr|abril|abr|aprile"], ["May", "mai|mayo|maio|maggio|mag|mei"],
  ["Jun", "juin|junio|junho|juni|giugno|giu"], ["Jul", "juillet|juil|julio|julho|juli|luglio|lug"], ["Aug", "août|aout|agosto|ago|augustus|august"],
  ["Sep", "septembre|septiembre|setembro|set|settembre"], ["Oct", "octobre|octubre|outubro|out|oktober|okt|ottobre|ott"],
  ["Nov", "novembre|noviembre|novembro"], ["Dec", "decembre|diciembre|dic|dezembro|dez|dezember|dicembre"],
];
const MONTHS = MONTH_NAMES.map(([to, names]) => ({ to, find: new RegExp(`(\\d{1,2})(?:er|[.º°])?[\\s-]+(?:de\\s+)?(?:${pattern(names)})${EDGE_AFTER}\\.?,?[\\s-]+(?:del?\\s+)?(?=\\d{4}|\\d{2}(?!\\d))`, "giu") }));

const count = (text: string, find: RegExp) => text.match(find)?.length ?? 0;

/** The email with its bank words in English, or null when it isn't in one of these languages. */
export function inEnglish(source: string): string | null {
  const text = source.normalize("NFC");
  const english = count(text, ENGLISH);
  let best: (typeof RULES)[number] | null = null, most = 0;
  for (const l of RULES) {
    const known = l.list.filter((w) => !w.little && text.search(w.find) >= 0).length;
    const small = count(text, l.small);
    // Two bank phrases and mostly that language's own small words. An English email with a line in French stays English.
    if (known < 2 || small < english) continue;
    if (known * 3 + small > most) { best = l; most = known * 3 + small; }
  }
  if (!best) return null;
  let out = text;
  for (const m of MONTHS) out = out.replace(m.find, `$1 ${m.to} `);
  // A shop's own name is mostly written in capitals: "LA CARTE" is not a card.
  for (const w of best.list) out = out.replace(w.find, (hit) => (hit.length > 2 && hit === hit.toUpperCase() ? hit : w.to));
  return out;
}
