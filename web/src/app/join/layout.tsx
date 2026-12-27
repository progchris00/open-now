import { SignInFrame } from "../sign-in/SignInFrame";

/** UI51-1: Join stands on its own like sign-in: the logo and the choice, no app navigation. */
export default function JoinLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <SignInFrame>{children}</SignInFrame>;
}
