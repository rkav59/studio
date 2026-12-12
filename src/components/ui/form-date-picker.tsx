"use client";

import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useId } from "react";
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
};

export function FormDatePicker({ selected, onSelect, placeholder, withTime }: FormDatePickerProps) {
  const timeId = useId();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <FormControl>
          <Button type="button" variant="outline" className={cn("w-full justify-between text-left font-normal", !selected && "text-muted-foreground")}>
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
