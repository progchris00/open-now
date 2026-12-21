import { SignInFrame } from "./SignInFrame";

/** UI38-2: sign-in has its own frame, outside the customer shell (no bottom nav). */
export default function SignInLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <SignInFrame>{children}</SignInFrame>;
}
