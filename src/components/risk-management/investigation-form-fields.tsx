import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { memberName, type Member } from "@/lib/supabase/investigations";

const selectStyle = "h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function Field({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return <div className="min-w-0 space-y-2"><Label htmlFor={name}>{label}</Label>{children}</div>;
}

export function TextField({ name, label, value, maxLength = 240, required = true, type = "text" }: {
  name: string; label: string; value?: string | null; maxLength?: number; required?: boolean; type?: string;
}) {
  return <Field name={name} label={label}><Input id={name} name={name} className="h-11 text-base" type={type} defaultValue={value ?? ""} maxLength={maxLength} required={required} /></Field>;
}

export function NotesField({ name = "details", label, value, required = false, maxLength = 12000 }: {
  name?: string; label: string; value?: string | null; required?: boolean; maxLength?: number;
}) {
  return <Field name={name} label={label}><Textarea id={name} name={name} className="text-base" rows={4} defaultValue={value ?? ""} maxLength={maxLength} required={required} /></Field>;
}

export function Choice({ name, label, value, options, required = true }: {
  name: string; label: string; value?: string | null; options: { value: string; label: string }[]; required?: boolean;
}) {
  return (
    <Field name={name} label={label}>
      <select id={name} name={name} className={selectStyle} defaultValue={value ?? ""} required={required}>
        <option value="">{required ? "Select an option" : "Unassigned"}</option>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </Field>
  );
}

export function MemberChoice({ name, label, members, value, required }: {
  name: string; label: string; members: Member[]; value?: string | null; required?: boolean;
}) {
  return <Choice name={name} label={label} value={value} required={required} options={members.map(member => ({ value: member.id, label: memberName(members, member.id) }))} />;
}

export function formValues(form: HTMLFormElement) {
  return Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, typeof value === "string" ? value.trim() || null : value]));
}
