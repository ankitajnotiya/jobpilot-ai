import { Suspense } from "react";
import ResetPasswordPage from "../reset-password";

export default function ResetPasswordRoutePage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#F8FAFC]" aria-busy="true" />}>
      <ResetPasswordPage />
    </Suspense>
  );
}
