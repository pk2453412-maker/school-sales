import { Search } from "lucide-react";
import type { InputHTMLAttributes } from "react";
import { Input } from "@/components/ui/input";

export function SearchInput({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="relative block">
      <Search
        aria-hidden="true"
        className="text-secondary pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
      />
      <Input type="search" className={`pl-9 ${className ?? ""}`} {...props} />
    </label>
  );
}
