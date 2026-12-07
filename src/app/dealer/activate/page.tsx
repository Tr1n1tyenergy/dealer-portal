import { Suspense } from "react";
import { NavigationBoundary } from "@/components/ui/navigation-boundary";
import { ActivatePasswordForm } from "@/components/auth/activate-password-form";

export default function DealerActivatePage() {
  return (
    <Suspense fallback={<div className="login-page">Loading…<NavigationBoundary /></div>}>
      <ActivatePasswordForm
        portal="dealer"
        loginHref="/dealer/login"
        title="Activate dealer account"
        subtitle="Set your password to access the Trinity Dealer Portal."
      />
    </Suspense>
  );
}
