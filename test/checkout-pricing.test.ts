import { describe, expect, it } from 'vitest';
import { estimateCheckoutPricing } from '@/lib/checkout-pricing';

describe('cart and checkout pricing estimate', () => {
  it('honors a free shipping fee below the configured threshold', () => {
    expect(estimateCheckoutPricing(650, 50, { shipping_fee: 0, free_shipping_threshold: 999 }))
      .toEqual({ shippingFee: 0, total: 600, remainingForFreeShipping: 0 });
  });

  it('honors a zero threshold even with a positive base fee', () => {
    expect(estimateCheckoutPricing(650, 0, { shipping_fee: 79, free_shipping_threshold: 0 }))
      .toEqual({ shippingFee: 0, total: 650, remainingForFreeShipping: 0 });
  });

  it('charges shipping when a coupon drops the total below the threshold', () => {
    expect(estimateCheckoutPricing(1_019, 21, {}))
      .toEqual({ shippingFee: 79, total: 1_077, remainingForFreeShipping: 1 });
  });

  it('waives shipping at exactly the threshold after a coupon', () => {
    expect(estimateCheckoutPricing(1_019, 20, {}))
      .toEqual({ shippingFee: 0, total: 999, remainingForFreeShipping: 0 });
  });

  it('keeps an empty cart total at zero', () => {
    expect(estimateCheckoutPricing(0, 0, {}).total).toBe(0);
  });

  it('uses defaults for settings explicitly returned as null', () => {
    expect(estimateCheckoutPricing(650, 50, { shipping_fee: null, free_shipping_threshold: null }))
      .toEqual({ shippingFee: 79, total: 679, remainingForFreeShipping: 399 });
  });
});
