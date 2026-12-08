"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/button";

export function NewProjectButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending ? pendingLabel : label}</Button>;
}

