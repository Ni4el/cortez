"use client";

import { useLocale } from "@/components/locale-provider";
import { formatPrice, getArtworkPrice, type Artwork } from "@/lib/catalog";

export function ArtworkPrice({ artwork }: { artwork: Pick<Artwork, "prices" | "price"> }) {
  const { currency, currencies } = useLocale();
  const currencyFormat = currencies.find((item) => item.code === currency);
  const price = getArtworkPrice(artwork, currency);
  if (typeof price !== "number" || !currencyFormat) return null;
  return <p className="artwork-price">{formatPrice(price, currency, currencyFormat)}</p>;
}
