"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleLabel, STAFF_ROLES } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PermissionsDialog } from "./permissions-dialog";

type UserRow = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  department: string;
  role: string;
  status: string;
  accountType: string;
  permissions: string;
};

export function UsersAdminClient({ initialUsers, canManage }: { initialUsers: UserRow[]; canManage: boolean }) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    department: "Retail Operations",
    role: "STANDARD_USER",
  });
  const [inviteNotice, setInviteNotice] = useState("");
  const [permissionsFor, setPermissionsFor] = useState<UserRow | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch("/api/users");
    const data = await res.json();
    setUsers(data.users ?? []);
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInviteNotice("");

    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Unable to create user");
      return;
    }

    setInviteNotice(
      data.invitationSent
        ? "User created. An activation email was sent."
        : "User created."
    );
    setForm({
      firstName: "",
      lastName: "",
      email: "",
      department: "Retail Operations",
      role: "STANDARD_USER",
    });
    await refresh();
    router.refresh();
  }

  async function patchUser(id: string, payload: Record<string, unknown>) {
    if (rowBusy) return;
    setRowBusy(id);
    setError("");
    setInviteNotice("");
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Unable to update user");
        return;
      }
      if (payload.resetInvite && data.invitationSent) {
        setInviteNotice("Invitation email re-sent.");
      }
      await refresh();
      router.refresh();
    } finally {
      setRowBusy(null);
    }
  }

  async function deleteUser(id: string) {
    if (rowBusy) return;
    if (!confirm("Delete this user?")) return;
    setRowBusy(id);
    setError("");
    try {
      const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(typeof data.error === "string" ? data.error : "Unable to delete user");
        return;
      }
      await refresh();
      router.refresh();
    } finally {
      setRowBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {canManage ? (
      <Card>
        <CardHeader>
          <CardTitle>Create User</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createUser} className="grid gap-3 md:grid-cols-2">
            <div>
              <Label>First Name</Label>
              <Input
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
            </div>
            <div>
              <Label>Last Name</Label>
              <Input
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </div>
            <div>
              <Label>Email</Label>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Department</Label>
              <Input
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
            </div>
            <div>
              <Label>Role</Label>
              <select
                className="flex h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {STAFF_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            </div>
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 md:col-span-2">
                {error}
              </div>
            ) : null}
            {inviteNotice ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 md:col-span-2">
                {inviteNotice}
              </div>
            ) : null}
            <div className="md:col-span-2">
              <Button type="submit" disabled={loading}>
                {loading ? "Creating..." : "Create User"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      ) : null}

      <div className="card-premium overflow-hidden">
        <div className="border-b border-black/5 px-6 py-4 text-lg font-bold text-trinity-navy">
          Users
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Department</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-black/5">
                  <td className="px-6 py-4 font-semibold text-trinity-navy">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="px-6 py-4">{u.email}</td>
                  <td className="px-6 py-4">{u.department}</td>
                  <td className="px-6 py-4">{roleLabel(u.role)}</td>
                  <td className="px-6 py-4">{u.status}</td>
                  <td className="px-6 py-4">
                    {/* View-only roles see the list; the server refuses their changes anyway (adminUsers.act). */}
                    {canManage ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rowBusy !== null}
                        onClick={() =>
                          void patchUser(u.id, {
                            status: u.status === "DISABLED" ? "ACTIVE" : "DISABLED",
                          })
                        }
                      >
                        {u.status === "DISABLED" ? "Enable" : "Disable"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={rowBusy !== null}
                        onClick={() => void patchUser(u.id, { resetInvite: true })}
                      >
                        Reset Invite
                      </Button>
                      {u.accountType === "INTERNAL" ? (
                        <Button size="sm" variant="outline" onClick={() => setPermissionsFor(u)}>
                          Permissions
                        </Button>
                      ) : null}
                      <Button size="sm" variant="danger" disabled={rowBusy !== null} onClick={() => void deleteUser(u.id)}>
                        Delete
                      </Button>
                    </div>
                    ) : (
                      <span className="text-xs text-slate-400">View only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {permissionsFor ? (
        <PermissionsDialog
          person={permissionsFor}
          onClose={() => setPermissionsFor(null)}
          onSaved={() => {
            setPermissionsFor(null);
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}
