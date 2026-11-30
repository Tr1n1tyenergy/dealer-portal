import { Suspense } from "react";
import { ActivatePasswordForm } from "@/components/auth/activate-password-form";

export default function DepotActivatePage() {
  return (
    <Suspense fallback={<div className="login-page">Loading…</div>}>
      <ActivatePasswordForm
        portal="depot"
        loginHref="/depot/login"
        title="Activate depot account"
        subtitle="Set your password to access the Trinity Depot & Operations portal."
      />
    </Suspense>
  );
}
