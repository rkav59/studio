import { Button } from "./button";

type FormActionsProps = {
  onCancel: () => void;
  submitLabel: string;
  loading?: boolean;
  disabled?: boolean;
  cancelDisabled?: boolean;
};

export function FormActions({ onCancel, submitLabel, loading, disabled, cancelDisabled }: FormActionsProps) {
  return (
    <div className="form-actions shrink-0 border-t border-border bg-background p-4 sm:p-6">
      <Button type="button" variant="outline" onClick={onCancel} disabled={cancelDisabled || loading}>Cancel</Button>
      <Button type="submit" disabled={disabled || loading} loading={loading}>{submitLabel}</Button>
    </div>
  );
}
