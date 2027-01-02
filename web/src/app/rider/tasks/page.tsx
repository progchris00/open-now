import { redirect } from "next/navigation";

/** UI41-2: the delivery is on Ride now; old links and bookmarks still work. */
export default function Page() {
  redirect("/rider");
}
