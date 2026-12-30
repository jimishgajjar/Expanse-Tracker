"use client";

import { Nfc } from "lucide-react";
import { Guilloche } from "./guilloche";
import { cn } from "@/lib/utils";
import { useSettings } from "./settings-provider";
import { cardLook, type CardFace as Face } from "@/lib/card-look";

/** A credit card drawn like the one in your wallet. Never holds more than the last 4 digits. */
export function CardFace({ card, small = false }: { card: Face; small?: boolean }) {
  const { bank, ground, network } = cardLook(card, useSettings().country);
  const title = bank ?? (card.name || "Your bank");
  const product = card.name && card.name !== title ? card.name : null;
  return (
    <div
      className={cn("relative isolate flex aspect-[1.586] w-full max-w-80 flex-col justify-between overflow-hidden text-white ring-1 ring-inset ring-white/20", small ? "rounded-[10px] p-3" : "rounded-[14px] p-4")}
      style={{ background: ground }}
      role="img"
      aria-label={[title, product, network, card.last4 && `ending ${card.last4}`, card.holder && `name on card ${card.holder}`].filter(Boolean).join(", ")}
    >
      <Guilloche className="absolute inset-x-0 top-[22%] -z-10 h-[62%] w-full text-white opacity-[0.13]" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("truncate leading-tight font-semibold tracking-tight", small ? "text-sm" : "text-lg")}>{title}</p>
          {product && <p className={cn("truncate", small ? "text-[11px] leading-tight" : "text-xs")}>{product}</p>}
        </div>
        <Nfc className={cn("shrink-0", small ? "size-4" : "size-5")} />
      </div>
      <svg viewBox="0 0 40 30" className={cn("w-auto self-start", small ? "h-5" : "h-7")} aria-hidden>
        <rect x="0.5" y="0.5" width="39" height="29" rx="5" fill="#d9bd83" stroke="#8c6a2c" />
        <path d="M0 10h13v10H0M40 10H27v10h13M13 10c0-4 3-5 3-9.5M27 10c0-4-3-5-3-9.5M13 20c0 4 3 5 3 9.5M27 20c0 4-3 5-3 9.5M13 10h14M13 20h14" fill="none" stroke="#8c6a2c" />
      </svg>
      <div>
        <p className={cn("amount whitespace-nowrap", small ? "text-xs leading-tight tracking-[0.08em]" : "text-base tracking-[0.14em]")}>•••• •••• •••• {card.last4 || "••••"}</p>
        <div className={cn("flex items-baseline justify-between", small ? "gap-2 text-xs leading-tight" : "mt-1 gap-3 text-sm")}>
          <p className="min-w-0 truncate">{card.holder}</p>
          {network && <p className={cn("shrink-0 font-semibold", !small && "text-base")}>{network}</p>}
        </div>
      </div>
    </div>
  );
}

/** The same card at list size: enough to recognise it by colour, network and last digits. */
export function CardThumb({ card, className }: { card: Face; className?: string }) {
  const { ground, network } = cardLook(card, useSettings().country);
  return (
    <div aria-hidden className={cn("relative isolate flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[10px] p-2 text-[11px] leading-none text-white ring-1 ring-inset ring-white/20", className)} style={{ background: ground }}>
      <Guilloche className="absolute inset-x-0 top-[22%] -z-10 h-[62%] w-full text-white opacity-[0.13]" />
      <span className="flex items-start justify-between gap-1">
        <span className="h-3 w-4 shrink-0 rounded-[3px] bg-[#d9bd83] ring-1 ring-inset ring-[#8c6a2c]" />
        <span className="hidden truncate font-semibold sm:inline">{network}</span>
      </span>
      <span className="amount whitespace-nowrap">{card.last4 ? `•• ${card.last4}` : "••••"}</span>
    </div>
  );
}
