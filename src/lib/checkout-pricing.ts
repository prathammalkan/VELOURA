type ShippingSettings = {
  free_shipping_threshold?: number | null;
  shipping_fee?: number | null;
};

/** Shopper-facing estimate only; create_secure_order computes the stored total. */
export function estimateCheckoutPricing(
  subtotal: number,
  couponDiscount: number,
  settings: ShippingSettings,
) {
  const discountedSubtotal = Math.max(0, subtotal - couponDiscount);
  // The SQL checkout defaults missing settings via COALESCE; zero is a configured value.
  const threshold = settings.free_shipping_threshold ?? 999;
  const baseFee = settings.shipping_fee ?? 79;
  const remainingForFreeShipping = baseFee === 0 ? 0 : Math.max(0, threshold - discountedSubtotal);
  const shippingFee = subtotal === 0 || remainingForFreeShipping === 0 ? 0 : baseFee;

  return {
    shippingFee,
    total: discountedSubtotal + shippingFee,
    remainingForFreeShipping,
  };
}
