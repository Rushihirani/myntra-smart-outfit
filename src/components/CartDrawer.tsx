import { CheckCircle2, Minus, Plus, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { formatINR } from '../format.ts';
import type {
  CartResponse,
  EvaluatedCoupon,
  Order,
  Product,
  RecommendedProduct,
  SizeCode,
} from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface CartDrawerProps {
  open: boolean;
  cart: CartResponse;
  defaultCustomerName: string;
  recommendedSize: SizeCode | null;
  onClose: () => void;
  onUpdateQty: (id: string, quantity: number) => Promise<void>;
  onRemoveItem: (id: string) => Promise<void>;
  onCartUpdated: (cart: CartResponse) => void;
  onQuickAddProduct: (product: Product, size: SizeCode) => Promise<void>;
  onPlaceOrder: (payload: {
    customerName: string;
    phone: string;
    address: string;
    postalCode: string;
    paymentMethod: 'COD' | 'UPI' | 'Card';
  }) => Promise<Order>;
  onGoToFeedback: () => void;
}

const SIZES: SizeCode[] = ['S', 'M', 'L', 'XL'];

export function CartDrawer({
  open,
  cart,
  defaultCustomerName,
  recommendedSize,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCartUpdated,
  onQuickAddProduct,
  onPlaceOrder,
  onGoToFeedback,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Card' | 'COD'>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Coupons & Upsell Suggestions
  const [coupons, setCoupons] = useState<EvaluatedCoupon[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [couponMsg, setCouponMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [showCoupons, setShowCoupons] = useState(false);
  const [upsells, setUpsells] = useState<RecommendedProduct[]>([]);
  const [addingUpsellId, setAddingUpsellId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || step !== 'bag') return;
    let active = true;
    Promise.all([api.getCoupons(), api.getCartSuggestions()])
      .then(([couponRes, upsellRes]) => {
        if (!active) return;
        setCoupons(couponRes.coupons);
        setUpsells(upsellRes.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, step, cart.subtotal, cart.itemCount, cart.appliedCoupon]);

  if (!open) return null;

  const remainingFreeShipping = Math.max(0, cart.freeShippingThreshold - cart.subtotal);
  const shippingPct = Math.min(100, (cart.subtotal / cart.freeShippingThreshold) * 100);

  const handleClose = () => {
    setError(null);
    setCouponMsg(null);
    if (step === 'confirmed') setStep('bag');
    onClose();
  };

  const handleApplyCoupon = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setCouponMsg(null);
    try {
      const res = await api.applyCoupon(clean);
      onCartUpdated(res.cart);
      setCouponInput('');
      setCouponMsg({ text: res.message, isError: false });
      setShowCoupons(false);
    } catch (err) {
      setCouponMsg({
        text: err instanceof Error ? err.message : 'Unable to apply coupon.',
        isError: true,
      });
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponMsg(null);
    try {
      const res = await api.removeCoupon();
      onCartUpdated(res.cart);
    } catch {
      // ignore
    }
  };

  const handleUpsellAdd = async (product: Product) => {
    const chosen =
      recommendedSize && product.stock[recommendedSize] > 0
        ? recommendedSize
        : SIZES.find((s) => product.stock[s] > 0) ?? 'M';
    setAddingUpsellId(product.id);
    try {
      await onQuickAddProduct(product, chosen);
    } finally {
      setAddingUpsellId(null);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const order = await onPlaceOrder({
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        postalCode: postalCode.trim(),
        paymentMethod,
      });
      setConfirmedOrder(order);
      setStep('confirmed');
      setPhone('');
      setAddress('');
      setPostalCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
      onClick={handleClose}
    >
      <div
        className="flex h-dvh w-full max-w-[460px] flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-5 py-4 sm:px-6">
          <h2 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
            {step === 'bag'
              ? `Your Bag (${cart.itemCount})`
              : step === 'checkout'
              ? 'Checkout Details'
              : 'Order Confirmed'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[#E4E4E7] text-[#111113] hover:border-[#111113] sm:h-9 sm:w-9"
            aria-label="Close bag"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="py-4 sm:py-6">
              <div className="flex items-center gap-3 text-[#15803D]">
                <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-mono text-xs text-[#5C5C66]">
                    Order {confirmedOrder.orderNumber}
                  </div>
                  <div className="text-lg font-semibold text-[#111113]">
                    Confirmed — Preparing Shipment
                  </div>
                </div>
              </div>

              <div className="mt-6 border border-[#E4E4E7] bg-[#FBFBFB] p-4 text-sm">
                <div className="font-medium text-[#111113]">{confirmedOrder.customerName}</div>
                <div className="mt-1 text-xs text-[#5C5C66]">
                  {confirmedOrder.address} · {confirmedOrder.postalCode}
                </div>
                <div className="mt-1 text-xs text-[#5C5C66]">
                  Phone: {confirmedOrder.phone} · Payment: {confirmedOrder.paymentMethod}
                </div>

                <div className="mt-4 space-y-2 border-t border-[#E4E4E7] pt-3 text-xs">
                  {confirmedOrder.items.map((item) => (
                    <div
                      key={`${item.productId}-${item.selectedSize}`}
                      className="flex justify-between gap-2"
                    >
                      <span className="text-[#111113]">
                        {item.quantity} × {item.title} ({item.selectedSize})
                      </span>
                      <span className="font-mono text-[#111113] tabular-nums shrink-0">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                  {Boolean(confirmedOrder.discountAmount && confirmedOrder.discountAmount > 0) && (
                    <div className="flex justify-between text-[#15803D]">
                      <span>Coupon ({confirmedOrder.couponCode})</span>
                      <span className="font-mono tabular-nums">
                        −{formatINR(confirmedOrder.discountAmount ?? 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#E4E4E7] pt-2 font-semibold text-[#111113]">
                    <span>Total Paid</span>
                    <span className="font-mono tabular-nums">{formatINR(confirmedOrder.total)}</span>
                  </div>
                </div>
              </div>

              <p className="mt-5 text-xs leading-relaxed text-[#5C5C66]">
                Once your pieces arrive, log how they fit in our Insights tab to help refine size confidence scores across the storefront.
              </p>

              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onGoToFeedback();
                }}
                className="mt-5 min-h-[46px] w-full cursor-pointer bg-[#111113] py-3 text-sm font-medium text-white hover:bg-[#C81E51]"
              >
                Leave Fit Feedback &amp; View Insights
              </button>
            </div>
          ) : step === 'checkout' ? (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              <div className="border-b border-[#E4E4E7] pb-3 text-xs text-[#5C5C66]">
                Mock checkout for demo order placement—no real payment is charged.
              </div>

              <div>
                <label htmlFor="co-name" className="block text-xs font-medium text-[#111113]">
                  Full Name
                </label>
                <input
                  id="co-name"
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Rohan Sharma"
                  className="mt-1 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="co-phone" className="block text-xs font-medium text-[#111113]">
                    Phone Number
                  </label>
                  <input
                    id="co-phone"
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
                  />
                </div>
                <div>
                  <label htmlFor="co-pin" className="block text-xs font-medium text-[#111113]">
                    Postal Code
                  </label>
                  <input
                    id="co-pin"
                    required
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="560038"
                    className="mt-1 h-11 w-full border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-sm focus:border-[#111113] focus:outline-none sm:h-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="co-addr" className="block text-xs font-medium text-[#111113]">
                  Delivery Address
                </label>
                <textarea
                  id="co-addr"
                  required
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat no., street, city"
                  className="mt-1 w-full border border-[#E4E4E7] bg-[#FBFBFB] p-3 text-sm focus:border-[#111113] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[#111113]">Payment Method</span>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(['UPI', 'Card', 'COD'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`min-h-[42px] cursor-pointer border px-1 py-2 text-xs font-medium transition-colors ${
                        paymentMethod === method
                          ? 'border-[#111113] bg-[#111113] text-white'
                          : 'border-[#E4E4E7] bg-white text-[#111113] hover:border-[#111113]'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {error && <p className="text-xs text-[#C81E51]">{error}</p>}
            </form>
          ) : cart.items.length === 0 ? (
            <div className="py-12 text-center">
              <p className="font-editorial text-xl font-semibold text-[#111113]">
                Your bag is empty
              </p>
              <p className="mt-2 text-sm text-[#5C5C66]">
                Browse the catalog or build a complete outfit to add pieces here.
              </p>
            </div>
          ) : (
            <div>
              {/* Free shipping meter */}
              <div className="mb-5 border-b border-[#E4E4E7] pb-4">
                <div className="flex justify-between gap-2 text-xs text-[#5C5C66]">
                  <span>
                    {remainingFreeShipping === 0
                      ? 'You qualify for free express delivery.'
                      : `Add ${formatINR(remainingFreeShipping)} more for free delivery.`}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">{Math.round(shippingPct)}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full bg-[#EFEFF2]">
                  <div
                    className="h-full bg-[#111113] transition-[width] duration-200"
                    style={{ width: `${shippingPct}%` }}
                  />
                </div>
              </div>

              {/* Cart Items */}
              <div className="divide-y divide-[#E4E4E7]">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex gap-3.5 py-4">
                    <div className="w-20 shrink-0 overflow-hidden bg-[#F3F3F5]">
                      <GarmentVisual product={item.product} className="aspect-[3/4] w-full" />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="truncate text-xs text-[#5C5C66]">
                            {item.product.brand}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#8E8E98] hover:text-[#C81E51]"
                            aria-label={`Remove ${item.product.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-0.5 text-sm font-semibold leading-snug text-[#111113]">
                          {item.product.title}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#5C5C66]">
                          Size {item.selectedSize}
                          {item.recommendedSize
                            ? ` · Rec: ${item.recommendedSize}${
                                item.fitConfidencePct !== null
                                  ? ` (${item.fitConfidencePct}%)`
                                  : ''
                              }`
                            : ''}
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#E4E4E7]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#111113] hover:bg-[#F3F3F5]"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                            className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#111113] hover:bg-[#F3F3F5]"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-medium text-[#111113] tabular-nums">
                          {formatINR(item.lineTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupons & Offers Panel */}
              <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111113]">
                    <Tag className="h-3.5 w-3.5 text-[#C81E51]" aria-hidden="true" />
                    <span>Coupons &amp; Offers</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCoupons((v) => !v)}
                    className="cursor-pointer text-xs font-medium text-[#C81E51] hover:underline"
                  >
                    {showCoupons ? 'Hide offers' : `View offers (${coupons.length})`}
                  </button>
                </div>

                {cart.appliedCoupon ? (
                  <div className="mt-2.5 flex items-center justify-between border border-[#15803D]/40 bg-[#F0FDF4] px-3 py-2 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-[#15803D]">
                        {cart.appliedCoupon}
                      </span>
                      <span className="ml-2 text-[#166534]">
                        Saved {formatINR(cart.discountAmount)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="cursor-pointer text-xs font-medium text-[#166534] underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5 flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder={cart.bestCouponCode ? `Try ${cart.bestCouponCode}` : 'Enter code'}
                      aria-label="Coupon code"
                      className="h-9 flex-1 border border-[#E4E4E7] bg-[#FBFBFB] px-3 font-mono text-xs uppercase focus:border-[#111113] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyCoupon(couponInput || cart.bestCouponCode || '')}
                      className="h-9 cursor-pointer border border-[#111113] px-3.5 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {couponMsg && (
                  <p
                    className={`mt-1.5 text-xs ${
                      couponMsg.isError ? 'text-[#C81E51]' : 'text-[#15803D]'
                    }`}
                  >
                    {couponMsg.text}
                  </p>
                )}

                {showCoupons && (
                  <div className="mt-3 space-y-2">
                    {coupons.map((c) => (
                      <div
                        key={c.code}
                        className="flex items-start justify-between gap-3 border border-[#E4E4E7] bg-[#FBFBFB] p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#111113]">{c.code}</span>
                            {c.isBest && (
                              <span className="text-[10px] font-medium text-[#15803D]">
                                · Best deal
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5C5C66]">{c.description}</div>
                          <div
                            className={`mt-0.5 text-[10.5px] ${
                              c.eligible ? 'text-[#15803D]' : 'text-[#8E8E98]'
                            }`}
                          >
                            {c.reason}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!c.eligible}
                          onClick={() => handleApplyCoupon(c.code)}
                          className="cursor-pointer border border-[#111113] px-2.5 py-1 text-[11px] font-medium text-[#111113] hover:bg-[#111113] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Smart Bag Upsells */}
              {upsells.length > 0 && (
                <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                  <div className="text-xs font-semibold text-[#111113]">
                    Complete Your Bag
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {upsells.map(({ product, reason }) => (
                      <div
                        key={product.id}
                        className="flex items-center justify-between gap-3 border border-[#E4E4E7] p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="w-11 shrink-0 overflow-hidden bg-[#F3F3F5]">
                            <GarmentVisual product={product} className="aspect-[3/4] w-full" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[10px] font-medium text-[#C81E51]">
                              {reason}
                            </div>
                            <div className="truncate text-xs font-semibold text-[#111113]">
                              {product.title}
                            </div>
                            <div className="font-mono text-[11px] text-[#5C5C66] tabular-nums">
                              {formatINR(product.price)}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={addingUpsellId === product.id}
                          onClick={() => handleUpsellAdd(product)}
                          className="h-8 cursor-pointer border border-[#111113] px-2.5 text-[11px] font-medium text-[#111113] hover:bg-[#111113] hover:text-white disabled:opacity-50 shrink-0"
                        >
                          {addingUpsellId === product.id ? 'Adding…' : '+ Add'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Totals & CTA */}
        {step !== 'confirmed' && cart.items.length > 0 && (
          <div className="border-t border-[#E4E4E7] bg-[#FBFBFB] px-5 py-4 sm:px-6">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5C5C66]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(cart.subtotal)}</span>
              </div>
              {cart.discountAmount > 0 && cart.appliedCoupon && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Coupon ({cart.appliedCoupon})</span>
                  <span className="font-mono tabular-nums">−{formatINR(cart.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5C5C66]">
                <span>Shipping</span>
                <span className="font-mono tabular-nums">
                  {cart.shippingFee === 0 ? 'Free' : formatINR(cart.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E4E4E7] pt-2 text-sm font-semibold text-[#111113]">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatINR(cart.total)}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="mt-4 min-h-[46px] w-full cursor-pointer bg-[#C81E51] py-3 text-sm font-medium text-white transition-colors hover:bg-[#A91642]"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('bag');
                  }}
                  className="min-h-[46px] cursor-pointer border border-[#E4E4E7] px-4 py-3 text-xs font-medium text-[#111113] hover:border-[#111113]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="min-h-[46px] flex-1 cursor-pointer bg-[#C81E51] py-3 text-sm font-medium text-white transition-colors hover:bg-[#A91642] disabled:opacity-50"
                >
                  {submitting ? 'Placing Order…' : `Place Order · ${formatINR(cart.total)}`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
