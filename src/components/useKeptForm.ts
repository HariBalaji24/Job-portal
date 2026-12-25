import { useState, useTransition, type FormEvent } from "react";

/** Runs a server action and empties the form only when something was added, so an error never costs you what you typed. */
export function useKeptForm(action: (state: string | null, form: FormData) => Promise<string>) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    start(async () => {
      const said = await action(null, new FormData(form));
      setNote(said);
      if (said.startsWith("Added")) form.reset();
    });
  }
  return { note, pending, onSubmit };
}
