import { appApi } from "@/lib/appauth";
import { ROLES } from "@/lib/util";

export const GET = appApi(({ me, t }) => ({ id: me.id, name: me.name, email: me.email, role: t(ROLES[me.role] ?? me.role) }));
