import { addMonths, format, parseISO } from "date-fns";

/** Months are yyyy-MM, as the server sends them. */
export const thisMonth = () => format(new Date(), "yyyy-MM");
export const addMonth = (month: string, by: number) => format(addMonths(parseISO(`${month}-01`), by), "yyyy-MM");
export const longMonth = (month: string) => format(parseISO(`${month}-01`), "MMMM yyyy");
export const monthName = (month: string) => format(parseISO(`${month}-01`), "MMMM");
