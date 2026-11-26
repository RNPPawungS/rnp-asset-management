import { appApi } from "@/lib/appauth";
import { run } from "@/lib/db";

/** Sign-out from the app: this phone's pairing is ended, so its token stops working. */
export const POST = appApi(({ deviceId }) => {
  run("UPDATE app_devices SET revoked_at = datetime('now') WHERE id = ? AND revoked_at IS NULL", deviceId);
  return { ok: true };
});
