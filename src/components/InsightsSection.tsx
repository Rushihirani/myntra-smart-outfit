import { Check } from 'lucide-react';
import { useState } from 'react';
import { formatINR, formatShortDate } from '../format.ts';
import type { FitRating, Order, StoreInsights } from '../types.ts';

interface InsightsSectionProps {
  orders: Order[];
  insights: StoreInsights | null;
  onSubmitFeedback: (
    orderId: string,
    payload: {
      productId: string;
      fitRating: FitRating;
      returnReason: string;
      note: string;
    }
  ) => Promise<void>;
  onOpenOutfitBySlug: (slug: string) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

const FIT_RATINGS: FitRating[] = ['Too Tight', 'Just Right', 'Too Loose'];

const RETURN_REASONS = [
  'No issue — keeping item',
  'Tight at chest or shoulders',
  'Waist or hip runs narrow',
  'Length or silhouette too boxy',
  'Toe box feels snug',
  'Fabric drape differs from expectation',
];

export function InsightsSection({
  orders,
  insights,
  onSubmitFeedback,
  onOpenOutfitBySlug,
  onCancelOrder,
}: InsightsSectionProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [rating, setRating] = useState<FitRating>('Just Right');
  const [reason, setReason] = useState<string>(RETURN_REASONS[0]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const openForm = (orderId: string, productId: string) => {
    const key = `${orderId}:${productId}`;
    setActiveKey((curr) => (curr === key ? null : key));
    setRating('Just Right');
    setReason(RETURN_REASONS[0]);
    setNote('');
    setError(null);
  };

  const handleRatingPick = (next: FitRating) => {
    setRating(next);
    if (next === 'Just Right') {
      setReason('No issue — keeping item');
    } else if (next === 'Too Tight' && reason === 'No issue — keeping item') {
      setReason('Tight at chest or shoulders');
    } else if (next === 'Too Loose' && reason === 'No issue — keeping item') {
      setReason('Length or silhouette too boxy');
    }
  };

  const handleSubmit = async (e: React.FormEvent, orderId: string, productId: string) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitFeedback(orderId, {
        productId,
        fitRating: rating,
        returnReason: reason,
        note: note.trim(),
      });
      setActiveKey(null);
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="border-b border-[#E4E4E7] pb-6">
        <h2 className="font-editorial text-[clamp(1.75rem,3vw,2.4rem)] font-bold tracking-[-0.025em] text-[#111113]">
          Orders, Fit Feedback &amp; Store Insights
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-[#5C5C66]">
          Every post-order fit report feeds straight into our live store dashboard—highlighting which outfits shoppers save most and which styles need sizing adjustments.
        </p>
      </div>

      {/* Top KPI Summary Strip */}
      {insights && (
        <div className="mt-7 grid grid-cols-1 border border-[#E4E4E7] bg-white sm:mt-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border-b border-[#E4E4E7] p-5 sm:border-r lg:border-b-0">
            <div className="text-xs text-[#5C5C66]">Just-Right Fit Rate</div>
            <div className="mt-1 font-mono text-2xl font-medium text-[#111113] tabular-nums">
              {insights.summary.justRightRatePct}%
            </div>
            <div className="mt-1 text-[11px] text-[#5C5C66]">
              Across {insights.summary.totalFeedbackCount} verified reports
            </div>
          </div>

          <div className="border-b border-[#E4E4E7] p-5 lg:border-r lg:border-b-0">
            <div className="text-xs text-[#5C5C66]">Sizing Issue Reports</div>
            <div className="mt-1 font-mono text-2xl font-medium text-[#C81E51] tabular-nums">
              {insights.summary.returnIntentRatePct}%
            </div>
            <div className="mt-1 text-[11px] text-[#5C5C66]">
              Logged return or fit mismatches
            </div>
          </div>

          <div className="border-b border-[#E4E4E7] p-5 sm:border-r sm:border-b-0">
            <div className="text-xs text-[#5C5C66]">Total Outfit Saves</div>
            <div className="mt-1 font-mono text-2xl font-medium text-[#111113] tabular-nums">
              {insights.summary.totalOutfitSaves}
            </div>
            <div className="mt-1 text-[11px] text-[#5C5C66]">
              Community lookbook bookmarks
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#5C5C66]">Placed Orders</div>
            <div className="mt-1 font-mono text-2xl font-medium text-[#111113] tabular-nums">
              {insights.summary.totalOrders}
            </div>
            <div className="mt-1 text-[11px] text-[#5C5C66]">
              Eligible for fit feedback
            </div>
          </div>
        </div>
      )}

      {/* Insights Two-Column Grid */}
      {insights && (
        <div className="mt-7 grid grid-cols-1 gap-6 lg:mt-8 lg:grid-cols-12 lg:gap-8">
          {/* Most-Saved Outfits */}
          <div className="border border-[#E4E4E7] bg-white p-5 sm:p-6 lg:col-span-5">
            <h3 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
              Most-Saved Outfits
            </h3>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Ranked by shopper bookmarks across the lookbook studio.
            </p>

            <div className="mt-5 divide-y divide-[#E4E4E7]">
              {insights.mostSavedOutfits.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs text-[#8E8E98]">
                        0{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenOutfitBySlug(row.shareSlug)}
                        className="cursor-pointer truncate text-left text-sm font-semibold text-[#111113] hover:text-[#C81E51]"
                      >
                        {row.name}
                      </button>
                    </div>
                    <div className="mt-0.5 pl-6 text-xs text-[#5C5C66]">
                      {row.occasion} · {row.itemCount} pieces ·{' '}
                      <span className="font-mono tabular-nums">{formatINR(row.totalPrice)}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-sm font-medium text-[#111113] tabular-nums">
                    {row.savesCount}
                    <span className="block font-sans text-[10px] font-normal text-[#5C5C66]">
                      saves
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Sizing Issues — Cards on mobile, crisp table on md+ */}
          <div className="border border-[#E4E4E7] bg-white p-5 sm:p-6 lg:col-span-7">
            <h3 className="font-editorial text-xl font-bold tracking-[-0.02em] text-[#111113]">
              Top Sizing Issues
            </h3>
            <p className="mt-0.5 text-xs text-[#5C5C66]">
              Post-order fit distribution per product. Compare Tight vs. Just Right vs. Loose reports.
            </p>

            {/* Mobile stacked card layout */}
            <div className="mt-5 divide-y divide-[#E4E4E7] md:hidden">
              {insights.topSizingIssues.map((issue) => {
                const total = Math.max(1, issue.totalReports);
                const tightW = (issue.tightCount / total) * 100;
                const rightW = (issue.justRightCount / total) * 100;
                const looseW = (issue.looseCount / total) * 100;
                return (
                  <div key={issue.productId} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#111113]">{issue.title}</div>
                        <div className="text-[11px] text-[#5C5C66]">
                          {issue.brand} · {issue.fitType}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-medium ${
                          issue.dominantIssue === 'Too Tight'
                            ? 'text-[#C81E51]'
                            : issue.dominantIssue === 'Too Loose'
                            ? 'text-[#B45309]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {issue.dominantIssue}
                      </span>
                    </div>
                    <div className="mt-2.5 flex h-2 w-full overflow-hidden bg-[#F3F3F5]">
                      {tightW > 0 && <div className="bg-[#C81E51]" style={{ width: `${tightW}%` }} />}
                      {rightW > 0 && <div className="bg-[#15803D]" style={{ width: `${rightW}%` }} />}
                      {looseW > 0 && <div className="bg-[#B45309]" style={{ width: `${looseW}%` }} />}
                    </div>
                    <div className="mt-1 font-mono text-[10.5px] text-[#5C5C66] tabular-nums">
                      {issue.tightCount} tight · {issue.justRightCount} right · {issue.looseCount} loose
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop/tablet table layout */}
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E7] text-[#5C5C66]">
                    <th className="pb-2.5 font-medium">Piece</th>
                    <th className="pb-2.5 font-medium">Pattern</th>
                    <th className="pb-2.5 font-medium">Distribution</th>
                    <th className="pb-2.5 text-right font-medium">Signal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {insights.topSizingIssues.map((issue) => {
                    const total = Math.max(1, issue.totalReports);
                    const tightW = (issue.tightCount / total) * 100;
                    const rightW = (issue.justRightCount / total) * 100;
                    const looseW = (issue.looseCount / total) * 100;

                    return (
                      <tr key={issue.productId}>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-[#111113]">{issue.title}</div>
                          <div className="text-[11px] text-[#5C5C66]">{issue.brand}</div>
                        </td>
                        <td className="py-3 pr-3 text-[#5C5C66] whitespace-nowrap">
                          {issue.fitType}
                        </td>
                        <td className="w-40 py-3 pr-3">
                          <div className="flex h-2 w-full overflow-hidden bg-[#F3F3F5]">
                            {tightW > 0 && (
                              <div className="bg-[#C81E51]" style={{ width: `${tightW}%` }} title={`Too Tight: ${issue.tightCount}`} />
                            )}
                            {rightW > 0 && (
                              <div className="bg-[#15803D]" style={{ width: `${rightW}%` }} title={`Just Right: ${issue.justRightCount}`} />
                            )}
                            {looseW > 0 && (
                              <div className="bg-[#B45309]" style={{ width: `${looseW}%` }} title={`Too Loose: ${issue.looseCount}`} />
                            )}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-[#5C5C66] tabular-nums">
                            {issue.tightCount} tight · {issue.justRightCount} right · {issue.looseCount} loose
                          </div>
                        </td>
                        <td className="py-3 text-right font-medium whitespace-nowrap">
                          <span
                            className={
                              issue.dominantIssue === 'Too Tight'
                                ? 'text-[#C81E51]'
                                : issue.dominantIssue === 'Too Loose'
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                            }
                          >
                            {issue.dominantIssue}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Return Reason Bars */}
            {insights.returnReasons.length > 0 && (
              <div className="mt-7 border-t border-[#E4E4E7] pt-5">
                <h4 className="text-xs font-semibold text-[#111113]">
                  Reported Return Reasons
                </h4>
                <div className="mt-3 space-y-3">
                  {insights.returnReasons.map((r) => (
                    <div
                      key={r.reason}
                      className="grid grid-cols-[1fr_2.75rem] items-center gap-x-3 gap-y-1 text-xs sm:grid-cols-[1fr_7.5rem_2.75rem]"
                    >
                      <span className="truncate text-[#5C5C66]">{r.reason}</span>
                      <span className="text-right font-mono text-[#111113] tabular-nums sm:order-3">
                        {r.pct}%
                      </span>
                      <div className="col-span-2 h-1.5 w-full bg-[#F3F3F5] sm:col-span-1 sm:order-2">
                        <div className="h-full bg-[#111113]" style={{ width: `${Math.max(4, r.pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Post-Order Fit Feedback Loop */}
      <div className="mt-10 border-t border-[#E4E4E7] pt-10 sm:mt-12">
        <h3 className="font-editorial text-2xl font-bold tracking-[-0.025em] text-[#111113]">
          Your Orders &amp; Fit Feedback
        </h3>
        <p className="mt-1 text-sm text-[#5C5C66]">
          Submit a quick fit check on any ordered item to update the live metrics above.
        </p>

        <div className="mt-6 space-y-5">
          {orders.map((order) => (
            <div key={order.id} className="border border-[#E4E4E7] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] bg-[#FBFBFB] px-4 py-3 text-xs sm:px-5">
                <div className="flex flex-wrap items-center gap-2 text-[#5C5C66]">
                  <span className="font-mono font-medium text-[#111113]">
                    {order.orderNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatShortDate(order.placedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      order.status === 'Cancelled'
                        ? 'font-medium text-[#C81E51]'
                        : 'text-[#15803D]'
                    }
                  >
                    {order.status}
                  </span>
                  {order.couponCode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#15803D]">
                        {order.couponCode} (−{formatINR(order.discountAmount ?? 0)})
                      </span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono font-medium text-[#111113] tabular-nums">
                    {formatINR(order.total)} · {order.paymentMethod}
                  </span>
                  {order.status !== 'Cancelled' &&
                    (confirmCancelId === order.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={async () => {
                            setCancellingId(order.id);
                            try {
                              await onCancelOrder(order.id);
                              setConfirmCancelId(null);
                            } finally {
                              setCancellingId(null);
                            }
                          }}
                          className="cursor-pointer bg-[#C81E51] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-50"
                        >
                          {cancellingId === order.id ? 'Cancelling…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="cursor-pointer text-[11px] text-[#5C5C66] hover:text-[#111113]"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="cursor-pointer text-[11px] font-medium text-[#5C5C66] underline underline-offset-2 hover:text-[#C81E51]"
                      >
                        Cancel
                      </button>
                    ))}
                </div>
              </div>

              <div className="divide-y divide-[#E4E4E7]">
                {order.items.map((item) => {
                  const key = `${order.id}:${item.productId}`;
                  const submitted = Boolean(order.feedbackSubmitted[item.productId]);
                  const isOpen = activeKey === key;

                  return (
                    <div key={key} className="px-4 py-4 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#111113]">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-xs text-[#5C5C66]">
                            {item.brand} · Size {item.selectedSize}
                            {item.recommendedSize
                              ? ` (Advisor suggested ${item.recommendedSize})`
                              : ''}{' '}
                            · Qty {item.quantity}
                          </div>
                        </div>

                        {submitted ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Feedback recorded</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openForm(order.id, item.productId)}
                            className="min-h-[38px] cursor-pointer border border-[#111113] px-3.5 py-1.5 text-xs font-medium text-[#111113] hover:bg-[#111113] hover:text-white"
                          >
                            {isOpen ? 'Cancel' : 'Report Fit'}
                          </button>
                        )}
                      </div>

                      {isOpen && !submitted && (
                        <form
                          onSubmit={(e) => handleSubmit(e, order.id, item.productId)}
                          className="mt-4 space-y-4 border-t border-[#E4E4E7] pt-4"
                        >
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <span className="block text-xs font-medium text-[#111113]">
                                How did it fit?
                              </span>
                              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                                {FIT_RATINGS.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => handleRatingPick(opt)}
                                    className={`min-h-[40px] cursor-pointer border py-2 text-xs font-medium transition-colors ${
                                      rating === opt
                                        ? 'border-[#C81E51] bg-[#C81E51] text-white'
                                        : 'border-[#E4E4E7] bg-[#FBFBFB] text-[#111113] hover:border-[#111113]'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor={`reason-${key}`}
                                className="block text-xs font-medium text-[#111113]"
                              >
                                Return / Issue Reason
                              </label>
                              <select
                                id={`reason-${key}`}
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                className="mt-1.5 h-10 w-full cursor-pointer border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
                              >
                                {RETURN_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                            <input
                              type="text"
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder="Optional note (e.g., shoulder seam sits comfortably)"
                              maxLength={240}
                              className="h-10 flex-1 border border-[#E4E4E7] bg-[#FBFBFB] px-3 text-xs text-[#111113] focus:border-[#111113] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="h-10 cursor-pointer bg-[#111113] px-5 text-xs font-medium text-white hover:bg-[#C81E51] disabled:opacity-50 whitespace-nowrap"
                            >
                              {submitting ? 'Submitting…' : 'Submit Feedback'}
                            </button>
                          </div>

                          {error && <p className="text-xs text-[#C81E51]">{error}</p>}
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
