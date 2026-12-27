import { useId } from 'react';
import { Icon } from '@components';
import { Autocomplete, Box, Select, TextField, Tooltip, alpha, styled } from '@mui/material';
import get from 'lodash/get';
import { Controller } from 'react-hook-form';
import { IInputSelect, SelectOption } from '../types';
import CustomHelperText from './components/CustomHelperText';
import CustomInputLabel from './components/CustomInputLabel';

export const CustomSelect = styled(Select)(({ theme, error, size }) => ({
  'label + &': {
    marginTop: theme.spacing(-0.5),
  },
  '& .MuiInputBase-input': {
    borderRadius: 8,
    position: 'relative',
    border: '1px solid',
    backgroundColor: '#fff',
    borderColor: error ? theme.palette.error[500] : theme.palette.grey.A300,
    fontSize: 14,

    width: '100%',
    padding: size === 'small' ? '6px 8px' : '8.6px 12px',
    transition: theme.transitions.create(['border-color', 'background-color', 'box-shadow']),
    '&:focus, &:hover': {
      boxShadow: `${alpha(theme.palette.primary.main, 0.25)} 0 0 0 0.2rem`,
      borderColor: theme.palette.primary.main,
    },
  },
  '& fieldset': {
    border: 'none !important',
  },
  '& .MuiSelect-select': {
    borderRadius: '8px !important',
  },
}));

export default function InputSelect(props: IInputSelect) {
  const inputId = useId();
  const {
    name,
    form,
    options,
    label,
    entries,
    defaultValue,
    size,
    disabled,
    readonly,
    tooltip,
    maxWidth,
    showSelectOption,
    showSelectOptionText = 'Seçiniz',
  } = props;

  if (!options || !entries) throw Error('please provide options and entiries');

  const valueKey = entries[0];
  const labelKey = entries[1];

  const getValue = (option: SelectOption | null) => {
    const value = get(option, valueKey);
    return value !== undefined && value !== null ? value : '';
  };

  const getLabel = (option: SelectOption | null) => {
    if (!option) return '-';

    if (typeof labelKey == 'string') {
      return get(option, labelKey) || '';
    }

    return labelKey(option) || '';
  };

  return (
    <Controller
      name={name}
      control={form.control}
      defaultValue={defaultValue}
      render={({ field: { onChange, onBlur, value, ref }, fieldState: { error } }) => {
        const hasError = !!error;
        return (
          <Box sx={{ width: '100%', opacity: disabled ? 0.6 : 1 }}>
            <Box sx={{ display: 'flex' }}>
              {tooltip && (
                <Tooltip title={tooltip} sx={{ display: 'inline-flex', mr: 0.5 }}>
                  <Box>
                    <Icon icon="info-circle" size={15} />
                  </Box>
                </Tooltip>
              )}
              <CustomInputLabel htmlFor={inputId} id={inputId + '-label'} label={label} />
            </Box>
            <Autocomplete
              id={inputId}
              options={options}
              value={options.find((option) => String(getValue(option)) === String(value ?? '')) || null}
              isOptionEqualToValue={(a, b) => String(getValue(a)) === String(getValue(b))}
              getOptionLabel={(option) => String(getLabel(option))}
              onChange={(_, option) => onChange(option ? getValue(option) : showSelectOption ? null : '')}
              onBlur={onBlur}
              disabled={disabled || readonly}
              size={size === 'small' ? 'small' : 'medium'}
              noOptionsText="Eşleşme bulunamadı"
              openText="Seçenekleri aç"
              clearText="Temizle"
              closeText="Kapat"
              renderInput={(params) => (
                <TextField
                  {...params}
                  inputRef={ref}
                  error={hasError}
                  placeholder={showSelectOptionText}
                  inputProps={{ ...params.inputProps, 'aria-labelledby': inputId + '-label' }}
                  sx={{
                    '& input.MuiAutocomplete-input': {
                      fontSize: 16,
                      border: '0 !important',
                      boxShadow: 'none !important',
                      background: 'transparent !important',
                      outline: 'none !important',
                    },
                  }}
                />
              )}
              ListboxProps={{ style: { maxWidth, maxHeight: 300 } }}
            />
            <CustomHelperText id={`${name}Error`} error={error} />
          </Box>
        );
      }}
    />
  );
}
