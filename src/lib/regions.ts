// Where a tracker is used. Nothing here is a default for everyone: a tracker's country, number
// format and time zone are its own, chosen in Settings.

// country:currency:number format:usual time zone. Formats that would print non-Latin digits in
// an English interface use the English form for that country instead.
const TABLE = `CA:CAD:en-CA:America/Toronto US:USD:en-US:America/New_York MX:MXN:es-MX:America/Mexico_City
BR:BRL:pt-BR:America/Sao_Paulo AR:ARS:es-AR:America/Argentina/Buenos_Aires CL:CLP:es-CL:America/Santiago
CO:COP:es-CO:America/Bogota PE:PEN:es-PE:America/Lima
GB:GBP:en-GB:Europe/London IE:EUR:en-IE:Europe/Dublin FR:EUR:fr-FR:Europe/Paris DE:EUR:de-DE:Europe/Berlin
ES:EUR:es-ES:Europe/Madrid IT:EUR:it-IT:Europe/Rome NL:EUR:nl-NL:Europe/Amsterdam BE:EUR:nl-BE:Europe/Brussels
AT:EUR:de-AT:Europe/Vienna PT:EUR:pt-PT:Europe/Lisbon FI:EUR:fi-FI:Europe/Helsinki GR:EUR:el-GR:Europe/Athens
HR:EUR:hr-HR:Europe/Zagreb SK:EUR:sk-SK:Europe/Bratislava SI:EUR:sl-SI:Europe/Ljubljana EE:EUR:et-EE:Europe/Tallinn
LV:EUR:lv-LV:Europe/Riga LT:EUR:lt-LT:Europe/Vilnius LU:EUR:fr-LU:Europe/Luxembourg CY:EUR:el-CY:Asia/Nicosia
MT:EUR:en-MT:Europe/Malta BG:EUR:bg-BG:Europe/Sofia
CH:CHF:de-CH:Europe/Zurich SE:SEK:sv-SE:Europe/Stockholm NO:NOK:nb-NO:Europe/Oslo DK:DKK:da-DK:Europe/Copenhagen
PL:PLN:pl-PL:Europe/Warsaw CZ:CZK:cs-CZ:Europe/Prague HU:HUF:hu-HU:Europe/Budapest RO:RON:ro-RO:Europe/Bucharest
UA:UAH:uk-UA:Europe/Kyiv TR:TRY:tr-TR:Europe/Istanbul RU:RUB:ru-RU:Europe/Moscow IL:ILS:he-IL:Asia/Jerusalem
AE:AED:en-AE:Asia/Dubai SA:SAR:en-SA:Asia/Riyadh QA:QAR:en-QA:Asia/Qatar KW:KWD:en-KW:Asia/Kuwait
BH:BHD:en-BH:Asia/Bahrain OM:OMR:en-OM:Asia/Muscat EG:EGP:en-EG:Africa/Cairo MA:MAD:fr-MA:Africa/Casablanca
ZA:ZAR:en-ZA:Africa/Johannesburg NG:NGN:en-NG:Africa/Lagos KE:KES:en-KE:Africa/Nairobi GH:GHS:en-GH:Africa/Accra
TZ:TZS:en-TZ:Africa/Dar_es_Salaam UG:UGX:en-UG:Africa/Kampala ET:ETB:en-ET:Africa/Addis_Ababa
IN:INR:en-IN:Asia/Kolkata PK:PKR:en-PK:Asia/Karachi BD:BDT:en-BD:Asia/Dhaka LK:LKR:en-LK:Asia/Colombo
NP:NPR:en-NP:Asia/Kathmandu CN:CNY:zh-CN:Asia/Shanghai JP:JPY:ja-JP:Asia/Tokyo KR:KRW:ko-KR:Asia/Seoul
TW:TWD:zh-TW:Asia/Taipei HK:HKD:en-HK:Asia/Hong_Kong SG:SGD:en-SG:Asia/Singapore MY:MYR:en-MY:Asia/Kuala_Lumpur
ID:IDR:id-ID:Asia/Jakarta TH:THB:th-TH:Asia/Bangkok VN:VND:vi-VN:Asia/Ho_Chi_Minh PH:PHP:en-PH:Asia/Manila
AU:AUD:en-AU:Australia/Sydney NZ:NZD:en-NZ:Pacific/Auckland`;

export type Region = { code: string; name: string; currency: string; locale: string; timezone: string };

const names = (() => { try { return new Intl.DisplayNames("en", { type: "region" }); } catch { return null; } })();
export const REGIONS: Region[] = TABLE.split(/\s+/).map((row) => {
  const [code, currency, locale, ...zone] = row.split(":");
  return { code, currency, locale, timezone: zone.join(":"), name: names?.of(code) ?? code };
}).sort((a, b) => a.name.localeCompare(b.name));
const BY_CODE = new Map(REGIONS.map((r) => [r.code, r]));

export const regionOf = (code: string | null | undefined): Region | null => (code && BY_CODE.get(code.toUpperCase())) || null;

/** The first day of the week where a number format is used: 0 Sunday to 6 Saturday. Monday when unknown. */
export function weekStartOf(locale: string | null | undefined): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  try {
    const l = new Intl.Locale(locale || "en-GB") as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const first = (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay;
    return (typeof first === "number" ? first % 7 : 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  } catch { return 1; }
}

/** The zone as it was given, or null when it isn't a real time zone. Systems spell some zones
 * differently (Kyiv and Kiev), so the name is kept exactly as chosen. */
export function validTimezone(zone: string | null | undefined): string | null {
  if (!zone || zone.length > 64) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); return zone; } catch { return null; }
}

/** Every time zone this system knows, for the picker. */
export function timezones(): string[] {
  try { return Intl.supportedValuesOf("timeZone"); } catch { return [...new Set(REGIONS.map((r) => r.timezone))].sort(); }
}

/** The calendar date in a time zone, as yyyy-mm-dd. Without a zone, the date in UTC. */
export function todayIn(zone: string | null | undefined, now = new Date()): string {
  const safe = validTimezone(zone) ?? "UTC";
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: safe, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
