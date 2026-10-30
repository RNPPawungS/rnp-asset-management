import { redirect } from "next/navigation";

// Categories and tags moved under the master data menu.
export default function Settings() {
  redirect("/categories");
}
