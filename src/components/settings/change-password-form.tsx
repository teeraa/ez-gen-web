"use client";

import { useActionState, useEffect, useRef } from "react";
import { CheckCircle, KeyRound } from "lucide-react";

import {
  changePasswordAction,
  type ChangePasswordState,
} from "@/app/(auth)/actions";
import { Button, ErrorNotice, Input } from "@/components/ui";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<
    ChangePasswordState,
    FormData
  >(changePasswordAction, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state.success]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3.5">
      <Input
        label="รหัสผ่านปัจจุบัน"
        name="current"
        type="password"
        autoComplete="current-password"
        required
        placeholder="••••••••"
        error={state.fieldErrors?.current}
      />
      <Input
        label="รหัสผ่านใหม่"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        placeholder="อย่างน้อย 10 ตัวอักษร"
        hint="รหัสผ่านต้องมีขนาด 10–72 ไบต์"
        error={state.fieldErrors?.password}
      />
      <Input
        label="ยืนยันรหัสผ่านใหม่"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        placeholder="••••••••"
        error={state.fieldErrors?.confirm}
      />
      {state.error && <ErrorNotice message={state.error} />}
      {state.success && (
        <div className="flex items-start gap-2.5 rounded-[10px] border border-[rgba(113,216,174,.3)] bg-[rgba(113,216,174,.09)] p-3.5 text-sm text-[var(--green)]">
          <CheckCircle className="mt-px size-4" />
          <span>เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</span>
        </div>
      )}
      <Button
        type="submit"
        variant="primary"
        loading={pending}
        icon={<KeyRound />}
        className="mt-1 self-start"
      >
        เปลี่ยนรหัสผ่าน
      </Button>
    </form>
  );
}
