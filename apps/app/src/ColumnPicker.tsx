import type { StatementLayout } from '@fina/api-client';
import { useState } from 'react';
import { Choices, SettingRow } from './controls';
import { columnName } from './statement';

/** Stands for "none" among the choices, where column numbers start at 0. */
const NONE = -1;

interface ColumnPickerProps {
  label: string;
  hint?: string;
  columns: StatementLayout['columns'];
  value: number | null;
  onChange: (index: number | null) => void;
  /** What to call leaving it out, where that is allowed. */
  none?: string;
}

/** Which column of the file holds something. Shows the choice, and the others when pressed. */
export function ColumnPicker({ label, hint, columns, value, onChange, none }: ColumnPickerProps) {
  const [open, setOpen] = useState(value === null && none === undefined);
  const chosen = columns.find((c) => c.index === value);

  if (open) {
    return (
      <Choices
        label={label}
        {...(hint !== undefined && { hint })}
        options={[
          ...(none === undefined ? [] : [{ value: NONE, label: none }]),
          ...columns.map((c) => ({
            value: c.index,
            label: columnName(c),
            ...(c.examples.length > 0 && { hint: c.examples.join(' · ') }),
          })),
        ]}
        value={value ?? (none === undefined ? null : NONE)}
        onChange={(index) => {
          onChange(index === NONE ? null : index);
          setOpen(false);
        }}
      />
    );
  }
  const name = chosen ? columnName(chosen) : (none ?? 'Not chosen');
  const example = chosen?.examples[0];
  return (
    <SettingRow
      label={label}
      value={name}
      {...(example !== undefined && { note: example })}
      onChange={() => {
        setOpen(true);
      }}
    />
  );
}
