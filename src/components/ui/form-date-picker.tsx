"use client";

import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useId, useSyncExternalStore, type RefCallback } from "react";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { FormControl } from "./form";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { cn } from "@/lib/utils";

type FormDatePickerProps = {
  selected?: Date;
  onSelect: (date: Date | undefined) => void;
  placeholder: string;
  withTime?: boolean;
  required?: boolean;
  controlRef?: RefCallback<HTMLInputElement | HTMLButtonElement>;
};

const mobileMedia = "(max-width: 639px)";
function subscribeToMobile(onChange: () => void) {
  const media = window.matchMedia(mobileMedia);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
const getMobile = () => window.matchMedia(mobileMedia).matches;
const getServerMobile = () => false;

export function FormDatePicker({ selected, onSelect, placeholder, withTime, required, controlRef }: FormDatePickerProps) {
  const timeId = useId();
  const mobile = useSyncExternalStore(subscribeToMobile, getMobile, getServerMobile);

  if (mobile) {
    return (
      <FormControl>
        <Input
          ref={controlRef}
          aria-required={required}
          type={withTime ? "datetime-local" : "date"}
          min={withTime ? "0001-01-01T00:00" : "0001-01-01"}
          max={withTime ? "9999-12-31T23:59" : "9999-12-31"}
          value={selected ? format(selected, withTime ? "yyyy-MM-dd'T'HH:mm" : "yyyy-MM-dd") : ""}
          onChange={event => {
            const { value, validity } = event.currentTarget;
            if (validity.badInput || validity.rangeUnderflow || validity.rangeOverflow) return;
            if (!value) onSelect(undefined);
            else onSelect(new Date(withTime ? value : value + "T00:00"));
          }}
        />
      </FormControl>
    );
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <FormControl>
          <Button ref={controlRef} type="button" variant="outline" className={cn("w-full justify-between text-left font-normal", !selected && "text-muted-foreground")}>
            {selected ? format(selected, withTime ? "PPP HH:mm" : "PPP") : placeholder}
            <CalendarIcon aria-hidden="true" className="ml-2 size-4 shrink-0" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={selected} onSelect={onSelect} initialFocus />
        {withTime && (
          <div className="border-t border-border p-3">
            <label htmlFor={timeId} className="text-sm">Time</label>
            <Input
              id={timeId}
              type="time"
              className="mt-1"
              value={selected ? format(selected, "HH:mm") : ""}
              onChange={event => {
                if (!event.target.value) return;
                const [hours, minutes] = event.target.value.split(":").map(Number);
                const next = selected ? new Date(selected) : new Date();
                next.setHours(hours, minutes, 0, 0);
                onSelect(next);
              }}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
