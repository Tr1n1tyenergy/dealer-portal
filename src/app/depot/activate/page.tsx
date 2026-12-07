import { Suspense } from "react";
import { NavigationBoundary } from "@/components/ui/navigation-boundary";
import { ActivatePasswordForm } from "@/components/auth/activate-password-form";

export default function DepotActivatePage() {
  return (
    <Suspense fallback={<div className="login-page">Loading…<NavigationBoundary /></div>}>
      <ActivatePasswordForm
        portal="depot"
        loginHref="/depot/login"
        title="Activate depot account"
        subtitle="Set your password to access the Trinity Depot & Operations portal."
      />
    </Suspense>
  );
}
