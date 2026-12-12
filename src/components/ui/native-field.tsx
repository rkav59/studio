"use client";

import { cloneElement, useId, useState, type ReactElement } from "react";

type ControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
};

export function NativeField({ label, children }: { label: string; children: ReactElement<ControlProps> }) {
  const generatedId = useId();
  const id = children.props.id ?? generatedId;
  const [error, setError] = useState("");
  const description = [children.props["aria-describedby"], error && id + "-error"].filter(Boolean).join(" ");

  return (
    <div className="grid min-w-0 gap-2"
      onInvalidCapture={event => {
        const control = event.target;
        if ("validationMessage" in control) setError(String(control.validationMessage));
      }}
      onChangeCapture={event => {
        const control = event.target;
        if (error && "validationMessage" in control) setError(String(control.validationMessage));
      }}>
      <label htmlFor={id} className="type-label">{label}</label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : children.props["aria-invalid"],
        "aria-describedby": description || undefined,
      })}
      {error && <p role="alert" id={id + "-error"} className="break-words text-sm text-destructive">{error}</p>}
    </div>
  );
}
