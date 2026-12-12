import type { ReactNode } from "react";
import {
  AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "./alert-dialog";

type DeleteConfirmationProps = {
  title: string;
  children: ReactNode;
  onConfirm: () => void;
  disabled?: boolean;
  confirmLabel?: ReactNode;
};

export function DeleteConfirmation({ title, children, onConfirm, disabled, confirmLabel = "Delete" }: DeleteConfirmationProps) {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{children}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onConfirm} disabled={disabled}>{confirmLabel}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
