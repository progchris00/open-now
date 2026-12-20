import { redirect } from "next/navigation";

/** UI41: Earnings is now Wallet; old links and bookmarks still work. */
export default function Page() {
  redirect("/rider/wallet");
}
