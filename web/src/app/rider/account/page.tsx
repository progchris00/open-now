import { redirect } from "next/navigation";

/** UI41: Account is now Me; old links and bookmarks still work. */
export default function Page() {
  redirect("/rider/me");
}
