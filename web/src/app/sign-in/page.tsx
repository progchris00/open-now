import { SignInScreen } from "@/features/auth/SignInScreen";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return <SignInScreen next={next} />;
}
