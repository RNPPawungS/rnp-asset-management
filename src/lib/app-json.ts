import { ASSET_STATUS, BOOKING_STATUS, bookingDisplayStatus } from "./util";
import type { AppCtx } from "./appauth";

/** JSON shapes the Android app shows, with labels already translated and dates already formatted. */

export function assetStatus(ctx: AppCtx, status: string) {
  return { status, status_label: ctx.t(ASSET_STATUS[status]?.label ?? status) };
}

export function assetRow(ctx: AppCtx, a: any) {
  return {
    id: a.id, title: a.title, code: a.code, rnp_code: a.rnp_code ?? null,
    holder: a.holder ?? null, loc: a.loc ?? null, image: a.image ?? null,
    ...assetStatus(ctx, a.status),
  };
}

export function bookingRow(ctx: AppCtx, b: any) {
  const s = bookingDisplayStatus(b);
  return {
    id: b.id, name: b.name, custodian: b.custodian ?? null, n: b.n ?? 0,
    status: s, status_label: ctx.t(BOOKING_STATUS[s]?.label ?? s),
    start: ctx.fmtDateTime(b.start_at), end: ctx.fmtDateTime(b.end_at),
  };
}

const ICON: Record<string, string> = {
  note: "📝", created: "✨", updated: "✏️", custody: "🙋", release: "↩️", checkout: "📤", checkin: "📥", location: "📍", booking: "📅",
};

export function activityRow(ctx: AppCtx, x: any) {
  return {
    id: x.id, type: x.type, icon: ICON[x.type] ?? "•",
    message: x.type === "note" ? x.message : ctx.t(x.message),
    actor: x.actor ?? ctx.t("ระบบ"), at: ctx.fmtDateTime(x.created_at),
    asset_id: x.aid ?? null, title: x.title ?? null,
  };
}
