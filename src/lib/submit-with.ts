import { startTransition, type FormEvent } from "react";

/**
 * Not the form's action, because React resets the form after one, and that would undo the
 * checkboxes and the choices when an error comes back.
 */
export function submitWith(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}
