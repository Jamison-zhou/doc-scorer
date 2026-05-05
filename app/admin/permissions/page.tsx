// /admin/permissions has been removed. Redirect to the read-only role reference page.
import { redirect } from "next/navigation";
export default function OldPermissionsPage() {
  redirect("/admin/role-reference");
}
