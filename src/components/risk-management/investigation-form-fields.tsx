import type { Ref } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { NativeField } from "@/components/ui/native-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { memberName, type Member } from "@/lib/supabase/investigations";

export function TextField({ name, label, value, maxLength = 240, required = true, type = "text" }: {
  name: string; label: string; value?: string | null; maxLength?: number; required?: boolean; type?: string;
}) {
  return <NativeField label={label}><Input id={name} name={name} className="h-11 text-base" type={type} defaultValue={value ?? ""} maxLength={maxLength} required={required} /></NativeField>;
}

export function NotesField({ name = "details", label, value, required = false, maxLength = 12000, inputRef }: {
  name?: string; label: string; value?: string | null; required?: boolean; maxLength?: number; inputRef?: Ref<HTMLTextAreaElement>;
}) {
  return <NativeField label={label}><Textarea ref={inputRef} id={name} name={name} className="text-base" rows={4} defaultValue={value ?? ""} maxLength={maxLength} required={required} /></NativeField>;
}

export function Choice({ name, label, value, options, required = true }: {
  name: string; label: string; value?: string | null; options: { value: string; label: string }[]; required?: boolean;
}) {
  return (
    <NativeField label={label}>
      <NativeSelect id={name} name={name} defaultValue={value ?? ""} required={required}>
        <option value="">{required ? "Select an option" : "Unassigned"}</option>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </NativeSelect>
    </NativeField>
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
