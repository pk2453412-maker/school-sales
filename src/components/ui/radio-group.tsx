import { cn } from "@/lib/utils";

export type RadioOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

export function RadioGroup({
  name,
  value,
  options,
  onChange,
  className,
}: {
  name: string;
  value?: string;
  options: RadioOption[];
  onChange?: (value: string) => void;
  className?: string;
}) {
  return (
    <fieldset className={cn("space-y-3", className)}>
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "flex min-h-11 cursor-pointer items-start gap-3",
            option.disabled && "cursor-not-allowed opacity-60",
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === undefined ? undefined : value === option.value}
            onChange={() => onChange?.(option.value)}
            disabled={option.disabled}
            className="accent-primary focus-visible:ring-primary mt-1 size-4 focus-visible:ring-2"
          />
          <span>
            <span className="block text-sm font-medium">{option.label}</span>
            {option.description && (
              <span className="text-secondary mt-0.5 block text-xs">
                {option.description}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
