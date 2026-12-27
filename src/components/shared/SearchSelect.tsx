import { Autocomplete, TextField, createFilterOptions } from '@mui/material';
import { useId } from 'react';

export type SearchOption = { id: string; name: string };
const normalize = (value: string) =>
  value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');
const filter = createFilterOptions<SearchOption>({ stringify: (option) => normalize(option.name + ' ' + option.id) });
export default function SearchSelect({
  options,
  value,
  onChange,
  label,
  disabled,
  required,
  name,
}: {
  options: SearchOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
}) {
  const id = useId();
  return (
    <div className="bom-search-select">
      {name && <input type="hidden" name={name} value={value} />}
      <label htmlFor={id} className="bom-search-label">
        {label}
        {required ? ' *' : ''}
      </label>
      <Autocomplete
        id={id}
        fullWidth
        size="small"
        disabled={disabled}
        options={options}
        value={options.find((o) => o.id === value) || null}
        onChange={(_, option) => onChange(option?.id || '')}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        getOptionLabel={(o) => o.name}
        filterOptions={(rows, state) => filter(rows, { ...state, inputValue: normalize(state.inputValue) })}
        noOptionsText="Eşleşme bulunamadı"
        openText="Seçenekleri aç"
        clearText="Temizle"
        closeText="Kapat"
        renderInput={(params) => <TextField {...params} required={required && !value} placeholder="Ara ve seç…" />}
        sx={{
          background: 'white',
          '& input.MuiAutocomplete-input': {
            fontSize: 16,
            minWidth: '40px !important',
            border: '0 !important',
            boxShadow: 'none !important',
            background: 'transparent !important',
            outline: 'none !important',
            margin: '0 !important',
          },
        }}
      />
    </div>
  );
}
