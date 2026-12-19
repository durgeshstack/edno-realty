# Skill: Form Development

1. Reuse or create Zod schema in `packages/validation` (or feature `schemas/`).
2. Initialize with `useAppForm({ schema, defaultValues })`.
3. Wrap inputs with `FormFieldWrapper` for consistent labels, required indicator, hints, and error messages.
4. Wrap submit handler with `useFormSubmit(form, action)` to map server validation errors onto fields.
5. Use `StaticDropdown` / `AsyncDropdown` for select inputs.
