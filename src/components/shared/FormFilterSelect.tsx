import { Controller, Control, FieldPath, FieldValues } from 'react-hook-form';
import SearchSelect, { SearchOption } from './SearchSelect';

/** Searchable filter field bound to the same RHF state and reset behavior as the dynamic form. */
export function FormFilterSelect<T extends FieldValues>({
  control,
  name,
  label,
  options,
}: {
  control: Control<T>;
  name: FieldPath<T>;
  label: string;
  options: SearchOption[];
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <SearchSelect
          compact
          label={label}
          options={options.filter((option) => option.id)}
          value={String(field.value ?? '')}
          onChange={field.onChange}
        />
      )}
    />
  );
}
