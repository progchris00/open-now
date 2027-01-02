import { SignInScreen } from "@/features/auth/SignInScreen";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; join?: string }>;
}) {
  const { next, join } = await searchParams;
  return <SignInScreen next={next} join={join === "1"} />;
}
